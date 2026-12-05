#!/usr/bin/env python3
"""
Stage 0 - idempotent.

Ensures every entry in omni-dex-data.json has a stable, human-authorable `slug`.
The slug is what you type in the admin marker:

    [#kaelen-voss]Kaelen Voss[/#kaelen-voss]

Rules:
  - derived from `title`: lowercased, run of non-alphanumerics -> "-"
  - must match ^[a-z0-9]+(-[a-z0-9]+)*$  (always safe inside a marker)
  - must be unique across all entries
  - an existing slug is never overwritten
  - file is always rewritten in one canonical style, so a no-op run is
    byte-identical and git shows no diff

Run:  python3 Backend/add_slugs.py
"""

import json
import re
import sys
from pathlib import Path

DATA_FILE = Path(__file__).resolve().parent.parent / "omni-dex-data.json"

SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


def slugify(title):
    s = title.lower().replace("'", "").replace("\u2019", "")
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-")


def main():
    data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    entries = data["entries"]

    used = {}
    added = 0
    rebuilt = []

    for entry in entries:
        slug = entry.get("slug") or slugify(entry["title"])

        if not SLUG_RE.match(slug):
            print("ERROR id=%s: slug %r is not marker-safe" % (entry["id"], slug),
                  file=sys.stderr)
            return 1

        if slug in used:
            print("ERROR slug collision: %r on id %s and id %s"
                  % (slug, used[slug], entry["id"]), file=sys.stderr)
            return 1

        used[slug] = entry["id"]

        if "slug" not in entry:
            added += 1

        ordered = {}
        for key, value in entry.items():
            ordered[key] = value
            if key == "title":
                ordered["slug"] = slug
        rebuilt.append(ordered)

    lines = [json.dumps(e, ensure_ascii=False, separators=(",", ":")) for e in rebuilt]
    DATA_FILE.write_text('{"entries":[\n' + ",\n\n".join(lines) + "\n]}\n",
                         encoding="utf-8")

    if added == 0:
        print("No new slugs - file already up to date (normalized).")
        return 0

    print("Added %d slug(s). Total entries: %d\n" % (added, len(rebuilt)))
    width = max(len(e["slug"]) for e in rebuilt)
    for e in rebuilt:
        print("  %2d  %-*s  %s" % (e["id"], width, e["slug"], e["title"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())