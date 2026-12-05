#!/usr/bin/env python3
"""
Tests for lore-link marker rendering.

Run:  python3 -m unittest discover Backend -v

Every failure here is a page that would have shipped broken.
"""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import server
from server import (
    LoreError,
    _render_lore_markers,
    build_page,
    load_lore_slugs,
    parse_content_blocks,
    render_content_blocks,
)

SLUGS = {"kaelen-voss": 4, "nethara": 12, "emberfang-dagger": 5}


class TestRenderLoreMarkers(unittest.TestCase):
    def test_replaces_with_span_and_id(self):
        out = _render_lore_markers("[#kaelen-voss]Kaelen Voss[/#kaelen-voss]", SLUGS)
        self.assertEqual(
            out,
            '<span class="lore-link" data-lore-id="4" role="button" tabindex="0">'
            'Kaelen Voss</span>',
        )

    def test_link_is_keyboard_reachable(self):
        # The scanner marks its links role=button/tabindex=0. Server-rendered
        # links must match or the Enter/Space handler never fires for them.
        out = _render_lore_markers("[#kaelen-voss]Voss[/#kaelen-voss]", SLUGS)
        self.assertIn('role="button"', out)
        self.assertIn('tabindex="0"', out)

    def test_label_may_differ_from_title(self):
        out = _render_lore_markers("[#kaelen-voss]Voss[/#kaelen-voss]", SLUGS)
        self.assertIn(">Voss</span>", out)

    def test_multiple_markers_in_one_line(self):
        out = _render_lore_markers(
            "[#nethara]Nethara[/#nethara] and [#kaelen-voss]Voss[/#kaelen-voss]", SLUGS
        )
        self.assertIn('data-lore-id="12"', out)
        self.assertIn('data-lore-id="4"', out)

    def test_label_is_html_escaped(self):
        out = _render_lore_markers("[#nethara]A & B <c>[/#nethara]", SLUGS)
        self.assertIn("A &amp; B &lt;c&gt;", out)
        self.assertNotIn("<c>", out)

    def test_unknown_slug_raises_with_suggestion(self):
        with self.assertRaises(LoreError) as ctx:
            _render_lore_markers("[#kaelen-vos]x[/#kaelen-vos]", SLUGS)
        self.assertIn("Unknown lore entry", str(ctx.exception))
        self.assertIn("kaelen-voss", str(ctx.exception))

    def test_mismatched_closing_slug_raises(self):
        with self.assertRaises(LoreError):
            _render_lore_markers("[#nethara]x[/#kaelen-voss]", SLUGS)

    def test_unclosed_marker_raises(self):
        with self.assertRaises(LoreError):
            _render_lore_markers("[#nethara]never closed", SLUGS)

    def test_nested_marker_raises(self):
        with self.assertRaises(LoreError):
            _render_lore_markers(
                "[#nethara]a [#kaelen-voss]b[/#kaelen-voss][/#nethara]", SLUGS
            )

    def test_bracket_in_label_raises(self):
        with self.assertRaises(LoreError):
            _render_lore_markers("[#nethara]a [thought]b[/#nethara]", SLUGS)

    def test_plain_text_untouched(self):
        text = "Nothing to see here. [dream] is not on this line."
        self.assertEqual(_render_lore_markers(text, SLUGS), text)

    def test_dream_closing_tag_is_not_flagged(self):
        out = _render_lore_markers("line one\n[/dream]", SLUGS)
        self.assertIn("[/dream]", out)


class TestParseContentBlocks(unittest.TestCase):
    def test_lore_link_survives_through_pipeline(self):
        segments = parse_content_blocks("The [#kaelen-voss]rogue[/#kaelen-voss] fled.")
        html_out = render_content_blocks(segments)
        self.assertIn('class="lore-link"', html_out)
        self.assertIn('data-lore-id="4"', html_out)
        self.assertIn(">rogue</span>", html_out)

    def test_thought_marker_still_works(self):
        segments = parse_content_blocks("He paused. [thought]Why?[/thought]")
        html_out = render_content_blocks(segments)
        self.assertIn('class="thoughtText"', html_out)

    def test_link_and_thought_on_same_line(self):
        segments = parse_content_blocks(
            "[#kaelen-voss]Voss[/#kaelen-voss] [thought]run[/thought]"
        )
        html_out = render_content_blocks(segments)
        self.assertIn('class="lore-link"', html_out)
        self.assertIn('class="thoughtText"', html_out)

    def test_dream_block_with_link_inside(self):
        raw = "[dream]\n[#nethara]Nethara[/#nethara] drifts.\n[/dream]"
        html_out = render_content_blocks(parse_content_blocks(raw))
        self.assertIn("dreamMemText", html_out)
        self.assertIn('class="lore-link"', html_out)

    def test_unknown_slug_fails_whole_page(self):
        with self.assertRaises(LoreError):
            parse_content_blocks("ok\n[#nope]nope[/#nope]")


class TestBuildPage(unittest.TestCase):
    """build_page is what a save actually calls. Nothing tested it until now."""

    RAW = (
        "The [#kaelen-voss]rogue[/#kaelen-voss] fled.\n"
        "[thought]Not fast enough.[/thought]"
    )

    def test_raw_content_is_byte_identical(self):
        # Exact equality, not a spot-check: a looser assertion would miss
        # silent normalisation or whitespace stripping, i.e. the author's
        # markers quietly drifting away from what they typed.
        page = build_page("exploded", 7, "Ch", self.RAW)
        self.assertEqual(page["raw_content"], self.RAW)

    def test_content_is_rendered(self):
        page = build_page("exploded", 7, "Ch", self.RAW)
        self.assertNotIn("[#", page["content"])
        self.assertNotIn("[thought]", page["content"])
        self.assertIn('class="thoughtText"', page["content"])
        self.assertIn('class="lore-link"', page["content"])

    def test_bad_slug_raises_before_anything_is_stored(self):
        with self.assertRaises(LoreError):
            build_page("exploded", 7, "Ch", "[#not-a-slug]x[/#not-a-slug]")

    def test_url_carries_book_id(self):
        # book_id exists only to build this value; if it is wrong, every
        # prev/next link points at the wrong book.
        page = build_page("pinnacle", 3, "Ch", "plain")
        self.assertEqual(page["url"], "reader.html?book=pinnacle&page=3")

    def test_shape_matches_pages_already_in_books_json(self):
        page = build_page("exploded", 1, "T", "plain")
        self.assertEqual(
            set(page),
            {
                "page_number",
                "chapter_title",
                "content",
                "raw_content",
                "file",
                "url",
            },
        )
        self.assertEqual(page["file"], "")
        self.assertEqual(page["page_number"], 1)
        self.assertEqual(page["chapter_title"], "T")

    def test_raw_and_content_do_not_drift(self):
        # The invariant that makes a saved page editable at all:
        # rendering raw_content again must reproduce content exactly.
        page = build_page("exploded", 2, "T", self.RAW)
        again = render_content_blocks(parse_content_blocks(page["raw_content"]))
        self.assertEqual(again, page["content"])


class TestRealData(unittest.TestCase):
    def test_slug_map_loads_and_is_unique(self):
        m = load_lore_slugs()
        self.assertEqual(len(m), len(set(m)))
        self.assertGreater(len(m), 0)

    def test_known_slug_round_trips(self):
        m = load_lore_slugs()
        self.assertIn("kaelen-voss", m)
        out = _render_lore_markers("[#kaelen-voss]x[/#kaelen-voss]", m)
        self.assertIn(f'data-lore-id="{m["kaelen-voss"]}"', out)


if __name__ == "__main__":
    unittest.main(verbosity=2)