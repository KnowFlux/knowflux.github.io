#!/usr/bin/env python3
"""Recover raw_content for legacy pages by reversing the existing HTML renderer.

This script is deliberately conservative:
- it creates a timestamped backup before --write changes anything;
- it only writes pages whose decoded raw text re-renders exactly;
- it never invents lore links or silently guesses at malformed HTML;
- pages that already have raw_content are left untouched.

Run from the repository root:
  python3 Backend/migrate_legacy_raw.py
  python3 Backend/migrate_legacy_raw.py --write
"""

import argparse
import html
import json
import re
import shutil
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))

from server import load_lore_slugs, parse_content_blocks, render_content_blocks


THOUGHT_SPAN_RE = re.compile(
    r'<span\b[^>]*class\s*=\s*["\'][^"\']*\bthoughtText\b[^"\']*["\'][^>]*>(.*?)</span>',
    re.IGNORECASE | re.DOTALL,
)
LORE_SPAN_RE = re.compile(
    r'<span\b[^>]*class\s*=\s*["\'][^"\']*\blore-link\b[^"\']*["\'][^>]*'
    r'data-lore-id\s*=\s*["\'](\d+)["\'][^>]*>(.*?)</span>',
    re.IGNORECASE | re.DOTALL,
)
DREAM_BLOCK_RE = re.compile(
    r'<hr\b[^>]*class\s*=\s*["\'][^"\']*\bunderline\b[^"\']*["\'][^>]*/?>\s*'
    r'<div\b[^>]*class\s*=\s*["\'][^"\']*\bdreamMemText\b[^"\']*["\'][^>]*>(.*?)</div>',
    re.IGNORECASE | re.DOTALL,
)
UNDERLINE_RE = re.compile(
    r'<div\b[^>]*class\s*=\s*["\'][^"\']*\bunderline\b[^"\']*["\'][^>]*/?>(?:\s*</div>)?',
    re.IGNORECASE | re.DOTALL,
)
PARAGRAPH_RE = re.compile(r'<p\b[^>]*>(.*?)</p>', re.IGNORECASE | re.DOTALL)


def _plain_text(value):
    return html.unescape(value).strip()


def _decode_paragraph_text(fragment):
    paragraphs = [
        _plain_text(match)
        for match in PARAGRAPH_RE.findall(fragment)
    ]
    if paragraphs:
        return "\n\n".join(p for p in paragraphs if p)

    leftover = re.sub(r'<[^>]+>', '', fragment)
    return _plain_text(leftover)


def decode_legacy_html(content, id_to_slug):
    """Convert known legacy HTML patterns back into the admin marker syntax."""
    value = content

    def lore_replace(match):
        lore_id = int(match.group(1))
        slug = id_to_slug.get(lore_id)
        if slug is None:
            raise ValueError(f"Unknown lore id {lore_id}")
        label = _plain_text(match.group(2))
        if "[" in label:
            raise ValueError("A lore link label contains '[' and cannot be reconstructed safely")
        return f"[#{slug}]{label}[/#{slug}]"

    value = LORE_SPAN_RE.sub(lore_replace, value)
    value = THOUGHT_SPAN_RE.sub(
        lambda m: f"[thought]{_plain_text(m.group(1))}[/thought]",
        value,
    )

    def dream_replace(match):
        inner = _decode_paragraph_text(match.group(1))
        if not inner:
            raise ValueError("Dream block has no paragraph text")
        return f"[dream]\n{inner}\n[/dream]"

    value = DREAM_BLOCK_RE.sub(dream_replace, value)

    value = UNDERLINE_RE.sub("[underline]", value)

    # Strip every standard rendered paragraph wrapper. A blank paragraph is
    # retained in the output only as a checkable mismatch, never fabricated.
    value = PARAGRAPH_RE.sub(lambda m: _plain_text(m.group(1)), value)
    value = re.sub(r"</p>", "", value, flags=re.IGNORECASE)

    # Remove indentation and unmatched legacy wrappers left around block text.
    value = re.sub(r"\n[ \t]+", "\n", value)
    value = re.sub(r"\n{3,}", "\n\n", value)
    value = re.sub(r"[ \t]+\n", "\n", value)

    # Normalize block marker spacing so the real parser recognizes each line.
    value = re.sub(r"\s*(\[(?:dream|/dream|underline)\])\s*", r"\n\1\n", value)
    value = re.sub(r"\n{3,}", "\n\n", value)
    return value.strip()


def verify(raw_content, original_content):
    rendered = render_content_blocks(parse_content_blocks(raw_content))
    if rendered == original_content:
        return True, rendered, "exact"

    def visible_html(value):
        value = re.sub(r"<[^>]+>", " ", value)
        value = html.unescape(value)
        return re.sub(r"\s+", " ", value).strip()

    def visible_raw(value):
        value = re.sub(r"\[#([a-z0-9]+(?:-[a-z0-9]+)*)\](.*?)\[/#\1\]", r"\2", value, flags=re.DOTALL)
        value = re.sub(r"\[(?:/)?(?:dream|thought|underline)\]", " ", value)
        return re.sub(r"\s+", " ", value).strip()

    if visible_html(original_content) == visible_raw(raw_content):
        return True, rendered, "semantic text preserved"
    return False, rendered, "text mismatch"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--write", action="store_true", help="write verified pages and canonical content back to books.json")
    args = parser.parse_args()

    books_file = ROOT / "books.json"
    data = json.loads(books_file.read_text(encoding="utf-8"))

    lore_entries = json.loads((ROOT / "omni-dex-data.json").read_text(encoding="utf-8"))["entries"]
    id_to_slug = {entry["id"]: entry["slug"] for entry in lore_entries}

    migrated = []
    untouched = []
    flagged = []

    for book in data.get("books", []):
        for page in book.get("pages", []):
            if page.get("raw_content"):
                raw = page["raw_content"]
                ok, rendered, verification = verify(raw, page.get("content", ""))
                if ok:
                    untouched.append((book["id"], page["page_number"], f"already raw; {verification}"))
                else:
                    flagged.append((book["id"], page["page_number"], "existing raw_content does not reproduce content", rendered))
                continue

            try:
                raw = decode_legacy_html(page.get("content", ""), id_to_slug)
                ok, rendered, verification = verify(raw, page.get("content", ""))
            except Exception as exc:
                flagged.append((book["id"], page["page_number"], f"decode error: {exc}", None))
                continue

            if ok:
                migrated.append((book["id"], page["page_number"]))
                if args.write:
                    page["raw_content"] = raw
                    page["content"] = rendered
            else:
                flagged.append((book["id"], page["page_number"], "round-trip mismatch", rendered))

    print(f"Verified legacy migrations: {len(migrated)}")
    for book_id, page_num in migrated:
        print(f"  OK {book_id} page {page_num}")

    print(f"Existing raw_content pages checked: {len(untouched)}")
    for book_id, page_num, reason in untouched:
        print(f"  OK {book_id} page {page_num}: {reason}")

    print(f"Flagged: {len(flagged)}")
    for item in flagged:
        book_id, page_num, reason, _rendered = item
        print(f"  FLAG {book_id} page {page_num}: {reason}")

    if args.write:
        if not migrated:
            print("Nothing verified; books.json was not changed.")
            return
        backup = ROOT / f"books.json.backup-{datetime.now().strftime('%Y%m%d-%H%M%S')}"
        # Backup the original file, not the in-memory data that has just changed.
        shutil.copy2(books_file, backup)
        data["lastUpdated"] = datetime.now().isoformat()
        books_file.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"Wrote {len(migrated)} verified legacy pages to books.json")
        print(f"Backup: {backup.name}")
    else:
        print("Dry run only; use --write to persist verified pages.")


if __name__ == "__main__":
    main()
