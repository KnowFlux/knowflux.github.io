# Stage 4 — Edit Existing Pages (plan for a fresh session)

Written at the end of a long session. Everything below was verified against the
repo, but line numbers drift — re-grep before editing.

---

## 0. TL;DR

Stage 4 is "edit an already-published page from the admin UI." It is **not**
just an endpoint. There is a blocker: **the raw authored text is never stored.**
`books.json` keeps only rendered HTML. Fix that first (4.0), then build the
endpoint (4.1–4.3), then the UI (4.4).

Do not skip 4.0. If you do, "edit" means hand-editing HTML and every marker in
the page is lost.

---

## 1. Verified current state (end of previous session)

### Done and merged into working tree (uncommitted at time of writing)

| Stage | What | Files |
|---|---|---|
| 0 | `slug` added to all 25 lore entries, idempotent | `omni-dex-data.json`, `Backend/add_slugs.py` |
| 1 | Server renders `[#slug]text[/#slug]` → `<span class="lore-link" data-lore-id="N" role="button" tabindex="0">text</span>`; unknown slug / malformed marker raises `LoreError` → HTTP 400 | `Backend/server.py` |
| 2 | Scanner narrowed to `.page-content`, marked LEGACY, kept alive for unconverted pages | `js/lore-lens.js`, `js/bundle.js`, `script.js` |
| 3 | Admin: entry dropdown + "Link" button that wraps the selection | `admin.html` |
| — | 19 unit tests | `Backend/test_lore_markers.py` |

**CHECK THIS FIRST:** `git status`. If those files are still uncommitted, commit
them before touching Stage 4, otherwise the first `auto_commit()` from an admin
save will sweep them into a commit labelled "Add Page N", which is a lie.

### Key facts about the existing code

- `add_page_to_books_json(book_id, book_title, page_num, chapter_title, rendered_content)` — ~line 416
  - signature takes **already-rendered HTML**, not raw text
  - builds `new_page = {page_number, chapter_title, content, file: "", url: "reader.html?book=..&page=.."}`
  - rejects duplicate `page_number` with `return False, "Page N already exists..."`
  - writes with `json.dump(..., indent=2, ensure_ascii=False)`
- `parse_content_blocks(raw_content)` — ~line 138. **Single caller**: the book branch of `do_POST`. Poetry does not use it, so markers in poems render literally.
- `_render_lore_markers(text, slug_map)` — ~line 102. Raises `LoreError`.
- `load_lore_slugs()` — ~line 91. Reads `omni-dex-data.json` fresh each call, maps slug → int id.
- `do_POST` book branch — ~line 1000+. Order matters:
  - `segments = parse_content_blocks(raw_content)` then `render_content_blocks(segments)`
  - this happens **before** `add_page_to_books_json`, so a bad marker writes nothing (free atomicity)
  - `except LoreError` clause sits **before** `except Exception` — keep that order or the 400 becomes a 500
  - success path calls `update_sitemap()` then `auto_commit("Add Page N of <title>")`
- `auto_commit(message)` — ~line 863. **Commits AND pushes.** Every successful admin write is a production write. There is no dry run.
- `save_books_json()` — ~line 825. **Scans HTML files on disk and overwrites books.json entries.** There is an explicit comment in `do_POST` warning not to call it after adding a page. Do not call it in Stage 4 either.
- `update_poetry_html(...)` — ~line 648. The only existing "edit" precedent, and it is **string splicing on an HTML file**, located by searching for `\n    </div>\n  </div>`. Fragile. Do not copy this pattern for books.
- `do_GET` already has a JSON endpoint precedent: `/admin/poetry-sections` → `{success, sections}`, guarded by `_is_authenticated()` (checks `X-Auth-Token` against `SESSIONS`). Copy this shape.
- `reader.js` fetches `books.json` and injects `page.content` via `innerHTML`. It does not know about raw text.

---

## 2. The blocker, stated plainly

```
admin textarea  --[markers]-->  parse_content_blocks  -->  HTML  -->  books.json
                                                                    ^
                                              raw markers are destroyed here
```

Editing a page means getting the **markers** back into a textarea. They are gone.
Options:

- **A. Store raw alongside rendered.** Add `raw_content` to the page dict. Edit
  loads `raw_content`, save re-renders. Small change, no lossy conversion, but
  existing pages have no `raw_content`.
- **B. Convert HTML back to markers.** Write an HTML→marker converter. Lossy,
  ambiguous (`<strong>` vs `<span class="lore-link">`), and duplicates Stage 5
  work. **Do not do this as the primary path.**
- **C. Edit rendered HTML directly.** User edits `<p>`, `<span>` tags. Hostile
  to a human, and one typo produces broken pages. **No.**

**Decision: A**, with a graceful fallback for old pages (see 4.5).

---

## 3. Design decisions (with reasons, so they can be argued with)

**D1. `raw_content` is the source of truth; `content` is a derived cache.**
Never let the two be written by different code paths. One helper builds both.

**D2. Page identity is `page_number`, not index or URL.** URLs are derived
(`reader.html?book=X&page=N`), so `page_number` is the only stable key. Editing
by array index would break the moment a page is inserted before it.

**D3. Changing a page's number is a separate operation, not part of "edit".**
Allowing it in the same form means renumbering can collide with an existing page
and silently overwrite. Out of scope for Stage 4; listed as future work.

**D4. Reuse the exact validation path.** `_render_lore_markers` → `LoreError` →
400 with a message. Editing must go through `parse_content_blocks`, not a new
renderer. This is what keeps the two paths from drifting.

**D5. Do not call `save_books_json()`.** It scans disk and will fight the
in-memory edit. Follow the existing comment in `do_POST`.

**D6. Fail loudly on unknown page.** `POST /admin/update-page` with a
`page_number` that does not exist returns 404, not 200, and does not create it.
Creating is what `generate-*` is for.

**D7. No optimistic-concurrency control (for now).** Single author, low risk.
But note it in the code: two browser tabs open on the same page = last write
wins. If that ever matters, add a `lastUpdated` per page and a 409.

---

## 4. Implementation stages

Each stage ends with a verification step. Do not proceed on a failed check.

### 4.0 — Persist `raw_content` (the blocker)

In `add_page_to_books_json`, add `"raw_content": raw_content` to `new_page`.

This requires changing the signature — it currently takes `rendered_content`
only. Cleanest:

```python
def add_page_to_books_json(book_id, book_title, page_num, chapter_title,
                           rendered_content, raw_content):
```

and update the one call site in `do_POST` (~line 1040) to pass `raw_content`.

**Consider instead:** a small `build_page(page_num, chapter_title, raw)` helper
that does `parse_content_blocks` + `render_content_blocks` internally and returns
the dict. That makes it impossible to store a `content` that doesn't match its
`raw_content`. Slightly larger diff, much better invariant. **Recommended.**

**Verify:** the 19 existing tests still pass.
`cd Backend && python3 -m unittest discover .`

---

### 4.1 — `GET /admin/pages` — list pages for a book

Add to `do_GET`, copying the `/admin/poetry-sections` shape.

- query: `?book=exploded|pinnacle`
- auth: `_is_authenticated()`, else 401
- response: `{success: true, pages: [{page_number, chapter_title, has_raw}]}` sorted by page_number
- `has_raw` = `"raw_content" in page and page["raw_content"]` — this drives the UI
  warning for legacy pages

**Verify:** `curl -s -H "X-Auth-Token: $T" 'http://localhost:PORT/admin/pages?book=exploded' | python3 -m json.tool`

---

### 4.2 — `GET /admin/page` — load one page for editing

- query: `?book=...&page=...`
- 404 if not found, 401 if unauthenticated
- response: `{success: true, page_number, chapter_title, raw_content, has_raw}`
- if `has_raw` is false, still return `chapter_title` and `content` (rendered),
  and let the UI decide — do **not** invent a raw value

**Verify:** request a known page, confirm `raw_content` contains `[#` if it was
authored after Stage 1, and `has_raw: false` for an old page.

---

### 4.3 — `POST /admin/update-page` — save

Mirror the book branch of `do_POST`, minus the creation logic:

1. auth, else 401
2. `book`, `page_num`, `chapter_title`, `raw_content` from params
3. validate: page_num is a digit, title non-empty, raw non-empty (same messages
   as the create path — reuse them, don't retype them)
4. locate the page in `books.json` by `page_number`; **404 if absent**
5. `parse_content_blocks` + `render_content_blocks` (this is where `LoreError`
   surfaces)
6. overwrite `page["content"]`, `page["raw_content"]`, `page["chapter_title"]`
7. `data["lastUpdated"] = datetime.now().isoformat()`
8. write `books.json` with `indent=2, ensure_ascii=False`
9. **do not** re-sort (page_number unchanged by D3, order is preserved)
10. `update_sitemap()`
11. `auto_commit(f"Update Page {page_num} of {book_title}")`

`except LoreError` before `except Exception`, same as the create path. **This is
the single easiest thing to get wrong** — put `Exception` first and a typo
returns 500 forever.

**Verify:** the HTTP 400 path has never been exercised over a real socket in the
previous session. Do it now with a deliberate typo:
`[#kaelen-vos]x[/#kaelen-vos]` → expect 400 with "Did you mean: kaelen-voss?" and
**nothing written to books.json** (`git diff books.json` is empty).

---

### 4.4 — Admin UI

One decision to make before coding: **tab or toggle?** A third top-level tab
("Edit") would need a book selector plus a page selector, which is two dependent
dropdowns — clunky. A per-form "mode" toggle ("New page / Edit page") keeps the
existing layout and reuses the same textarea.

Recommendation: add an `<option value="edit">` mode to the existing book forms,
plus a page-number dropdown that populates from `GET /admin/pages`. On selecting
a page, fetch `GET /admin/page` and fill `#chapter_title` + the textarea.

UI requirements:
- disable "Link" until the lore dropdown is loaded (already true via `loreSlugsLoaded`)
- if `has_raw` is false, show a visible warning and **do not** populate the
  textarea with rendered HTML — offer "start from blank" or nothing at all
- keep the generate button text honest ("UPDATE PAGE", not "GENERATE PAGE")

**Verify:** `node --check` on the extracted inline script. The previous session
used:

```bash
python3 - <<'PY'
import re, pathlib
text = pathlib.Path('admin.html').read_text()
pathlib.Path('/tmp/_admin.js').write_text(re.findall(r'<script>(.*?)</script>', text, re.S)[-1])
PY
node --check /tmp/_admin.js
```

---

### 4.5 — Legacy pages (pages with no `raw_content`)

Old pages have rendered HTML only. Three honest options:

1. **Show read-only.** Edit form says "this page predates raw storage" and
   refuses. Safe, useless.
2. **Backfill via converter** (Stage 5 work) — parse the stored HTML,
   reconstruct markers where `<span class="lore-link" data-lore-id="N">text</span>`
   appears, map id → slug, and write a plausible `raw_content`. Lossy for
   `<strong>`/`<em>`, but those aren't markers, so they survive as literal HTML
   in raw text... which then breaks rule "link text may not contain `[`" only if
   brackets appear. Risky, needs tests.
3. **Manual re-entry.** Show the page read-only, let the author retype.

Recommendation: ship 4.0–4.4 with option 1, then do option 2 as a separate
migration script with its own tests. Note that the **same converter** retires the
legacy scanner from Stage 2, so it pays for itself twice.

---

### 4.6 — Tests

Add to `Backend/test_lore_markers.py` (or a new `test_edit_page.py`). Unit-test
the pure functions; keep HTTP tests separate if you add them.

Minimum:
- `build_page()` returns `content` consistent with `raw_content`
- round trip: raw → render → store → load → identical raw
- update does not reorder pages
- update with unknown page_number signals 404 (test the helper, not the socket)
- `chapter_title` with `<script>` is escaped or rejected — decide which

---

## 5. Environment / tooling notes from the previous session

These cost real time. Read them.

- **`edit_existing_file` replaces the ENTIRE file** with the string you pass in
  this environment. It once destroyed a script. On `server.py` (1000+ lines) use
  `single_find_and_replace` only, and verify after every call.
- **Argument escaping is inconsistent.** Sometimes `\n` becomes a real newline,
  sometimes it stays literal. Probe with a 5-byte file and `od -c` before doing
  a large write. Two probes in the previous session gave different behavior.
- **Do not wrap tool arguments in quotes.** It produced
  `"# ---...` string-not-found errors three times.
- **`sed`, `grep`, and globs give misleading errors in this shell:**
  - `sed: admin.html: No such file or directory` while `pwd`/`ls` proved it existed
  - `zsh:1: no such file or directory: cd Backend && awk ...` — caused by wrapping
  - `zsh: no matches found` — zsh aborts the whole command if any glob misses
  - Use `find ... -exec` rather than globs for cleanup
- **A check that cannot fail is not a check.** `grep -c '^[-+]{'` counts every
  changed line and proves nothing. Prefer assertions that can fail: strip a field
  and compare to `git show HEAD:file`.
- **When a check disagrees with reality, inspect the data before "fixing" the
  code.** Three checks in the previous session were wrong, not the code.

---

## 6. Open questions for the author

1. Should editing allow changing a page's **number**? (D3 says no; confirm.)
2. Should the edit UI replace the current "generate" tab, or sit beside it?
3. Are old pages worth a converter, or will you re-author them?
4. Should `auto_commit` run on edits? It pushes to production on every save.
   Consider a "no push" mode for editing.

---

## 7. Rollback

Everything is JSON + a couple of endpoints. Rollback is
`git checkout -- books.json Backend/server.py admin.html`.
`books.json` is tracked — **verify with** `git ls-files --error-unmatch books.json`
before the first write, exactly as was done for `omni-dex-data.json`.