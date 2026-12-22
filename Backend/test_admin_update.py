'''Tests for POST /admin/update-page (Stage 4.3).

Runs the real handler in-process against a TEMP copy of books.json, with
auto_commit and update_sitemap replaced by recorders. A test therefore
cannot push to production, which is the whole risk of this endpoint.
'''
import http.server
import json
import shutil
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BACKEND = Path(__file__).resolve().parent
REAL_BOOKS = BACKEND.parent / 'books.json'  # books.json lives at the repo root
# load_lore_slugs() reads this from BASE_DIR, so the temp BASE_DIR needs it
REAL_LORE = BACKEND.parent / 'omni-dex-data.json'


def seed(dest):
    '''Copy every file server.py reads via BASE_DIR into dest.'''
    shutil.copy(REAL_BOOKS, dest / 'books.json')
    shutil.copy(REAL_LORE, dest / 'omni-dex-data.json')
sys.path.insert(0, str(BACKEND))
import server  # noqa: E402


class TestUpdatePage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        seed(cls.tmp)

        cls.real_base_dir = server.BASE_DIR
        cls.real_update_sitemap = server.update_sitemap
        cls.real_auto_commit = server.auto_commit

        server.BASE_DIR = cls.tmp
        cls.commits = []
        cls.sitemap_calls = []
        server.update_sitemap = lambda: cls.sitemap_calls.append(1)
        server.auto_commit = lambda msg: cls.commits.append(msg)

        server.ADMIN_PASSWORD = 'test-password'
        cls.httpd = http.server.ThreadingHTTPServer(('127.0.0.1', 0), server.AdminHTTPRequestHandler)
        cls.port = cls.httpd.server_address[1]
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()

        status, body = cls.call('/admin/login', method='POST', body={'password': 'test-password'})
        assert status == 200, status
        cls.token = body['token']

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        cls.thread.join(timeout=5)
        server.BASE_DIR = cls.real_base_dir
        server.update_sitemap = cls.real_update_sitemap
        server.auto_commit = cls.real_auto_commit
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def setUp(self):
        # Fresh copy of the real books.json before each test.
        seed(self.tmp)
        self.commits.clear()
        self.sitemap_calls.clear()

    @classmethod
    def call(cls, path, token=None, method='GET', body=None):
        url = 'http://127.0.0.1:%d%s' % (cls.port, path)
        req = urllib.request.Request(url, method=method)
        if token:
            req.add_header('X-Auth-Token', token)
        data = None
        if body is not None:
            data = urllib.parse.urlencode(body).encode()
            req.add_header('Content-Type', 'application/x-www-form-urlencoded')
        try:
            with urllib.request.urlopen(req, data, timeout=5) as r:
                return r.status, json.loads(r.read().decode('utf-8'))
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read().decode('utf-8'))

    def stored(self, book_id='exploded', page_num=14):
        data = json.loads((self.tmp / 'books.json').read_text(encoding='utf-8'))
        book = next(b for b in data['books'] if b['id'] == book_id)
        return next(p for p in book['pages'] if p['page_number'] == page_num)

    def payload(self, **over):
        base = {
            'book_id': 'exploded',
            'page_num': '14',
            'chapter_title': 'New Title',
            'main_content': 'Plain paragraph.',
        }
        base.update(over)
        return base

    def test_requires_auth(self):
        status, _ = self.call('/admin/update-page', method='POST', body=self.payload())
        self.assertEqual(status, 401)

    def test_unknown_book_is_404(self):
        status, _ = self.call('/admin/update-page', self.token, 'POST',
                              body=self.payload(book_id='nope'))
        self.assertEqual(status, 404)

    def test_missing_page_is_404_and_never_creates(self):
        before = (self.tmp / 'books.json').read_text(encoding='utf-8')
        status, _ = self.call('/admin/update-page', self.token, 'POST',
                              body=self.payload(page_num='999'))
        self.assertEqual(status, 404)
        after = (self.tmp / 'books.json').read_text(encoding='utf-8')
        self.assertEqual(before, after, 'a 404 must not touch books.json')
        self.assertEqual(self.commits, [])

    def test_bad_slug_is_400_and_writes_nothing(self):
        before = (self.tmp / 'books.json').read_text(encoding='utf-8')
        status, body = self.call('/admin/update-page', self.token, 'POST',
                                 body=self.payload(main_content='[#not-a-real-slug]x[/#not-a-real-slug]'))
        self.assertEqual(status, 400)
        self.assertIn('error', body)
        after = (self.tmp / 'books.json').read_text(encoding='utf-8')
        self.assertEqual(before, after, 'a LoreError must not write anything')
        self.assertEqual(self.commits, [], 'a failed edit must not commit')

    def test_empty_content_is_400(self):
        status, _ = self.call('/admin/update-page', self.token, 'POST',
                              body=self.payload(main_content='   '))
        self.assertEqual(status, 400)

    def test_missing_book_id_is_400(self):
        status, _ = self.call('/admin/update-page', self.token, 'POST',
                              body=self.payload(book_id=''))
        self.assertEqual(status, 400)

    def test_happy_path_stores_both_forms(self):
        raw = 'First para.\n\nSecond para with [#kaelen-voss]Kaelen[/#kaelen-voss].'
        status, body = self.call('/admin/update-page', self.token, 'POST',
                                 body=self.payload(chapter_title='Edited', main_content=raw))
        self.assertEqual(status, 200)
        self.assertTrue(body['success'])

        page = self.stored()
        self.assertEqual(page['raw_content'], raw, 'raw must round-trip byte-identically')
        self.assertEqual(page['chapter_title'], 'Edited')
        self.assertNotIn('[#', page['content'], 'markers must be rendered')
        self.assertIn('Kaelen', page['content'])
        self.assertIn('<p>', page['content'])

    def test_content_is_not_double_rendered(self):
        raw = 'One.\n\nTwo.'
        self.call('/admin/update-page', self.token, 'POST', body=self.payload(main_content=raw))
        page = self.stored()
        self.assertNotIn('<p><p>', page['content'])
        self.assertEqual(page['content'].count('<p>'), 2)

    def test_commits_once_with_page_label(self):
        self.call('/admin/update-page', self.token, 'POST', body=self.payload())
        self.assertEqual(len(self.commits), 1)
        self.assertIn('14', self.commits[0])
        self.assertTrue(self.commits[0].startswith('Update Page'))
        self.assertEqual(len(self.sitemap_calls), 1)

    def test_page_number_unchanged_and_order_preserved(self):
        def page_numbers():
            data = json.loads((self.tmp / 'books.json').read_text(encoding='utf-8'))
            book = next(b for b in data['books'] if b['id'] == 'exploded')
            return [p['page_number'] for p in book['pages']]

        before = page_numbers()
        status, _ = self.call('/admin/update-page', self.token, 'POST', body=self.payload())
        self.assertEqual(status, 200)
        nums = page_numbers()
        self.assertEqual(nums, sorted(nums))
        self.assertEqual(nums, before, 'an edit must not add or remove pages')


if __name__ == '__main__':
    unittest.main(verbosity=2)
