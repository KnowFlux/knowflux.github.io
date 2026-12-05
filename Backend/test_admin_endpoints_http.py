'''HTTP-level tests for the Stage 4.1/4.2 admin endpoints.

Spawns a real server on a free port. Skipped when ADMIN_PASSWORD is absent,
because every route under test needs a session.

GET only: these tests must never be able to reach auto_commit(), which pushes
to production on every admin write.
'''
import json
import os
import socket
import subprocess
import sys
import time
import unittest
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BACKEND = Path(__file__).resolve().parent
sys.path.insert(0, str(BACKEND))
import server  # noqa: E402  (applies .env exactly like the real process)

PASSWORD = server.ADMIN_PASSWORD


def _free_port():
    s = socket.socket()
    s.bind(('127.0.0.1', 0))
    port = s.getsockname()[1]
    s.close()
    return port


@unittest.skipUnless(PASSWORD, 'ADMIN_PASSWORD not set; cannot log in')
class TestAdminPageEndpoints(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.port = _free_port()
        cls.base = 'http://127.0.0.1:' + str(cls.port)
        cls.proc = subprocess.Popen(
            [sys.executable, 'server.py'],
            cwd=str(BACKEND),
            env=dict(os.environ, PORT=str(cls.port)),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        for _ in range(60):
            try:
                with socket.create_connection(('127.0.0.1', cls.port), timeout=0.5):
                    break
            except OSError:
                time.sleep(0.1)
        else:
            cls.proc.kill()
            raise RuntimeError('server never came up on port %d' % cls.port)

        status, body = cls.call('/admin/login', method='POST', body={'password': PASSWORD})
        if status != 200 or 'token' not in body:
            cls.proc.kill()
            raise RuntimeError('login failed with status %s' % status)
        cls.token = body['token']

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate()
        try:
            cls.proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            cls.proc.kill()

    @classmethod
    def call(cls, path, token=None, method='GET', body=None):
        req = urllib.request.Request(cls.base + path, method=method)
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
            raw = e.read().decode('utf-8')
            try:
                return e.code, json.loads(raw)
            except json.JSONDecodeError:
                return e.code, {'_raw': raw[:120]}

    # ---- 4.1 GET /admin/pages ----

    def test_pages_requires_auth(self):
        status, _ = self.call('/admin/pages?book=exploded')
        self.assertEqual(status, 401)

    def test_pages_lists_all_in_order(self):
        status, body = self.call('/admin/pages?book=exploded', self.token)
        self.assertEqual(status, 200)
        pages = body['pages']
        self.assertEqual(len(pages), 17)
        nums = [p['page_number'] for p in pages]
        self.assertEqual(nums, sorted(nums))

    def test_pages_entries_have_editor_fields(self):
        _, body = self.call('/admin/pages?book=exploded', self.token)
        for p in body['pages']:
            self.assertIn('has_raw', p)
            self.assertIn('chapter_title', p)

    def test_pages_unknown_book_is_404(self):
        status, _ = self.call('/admin/pages?book=nope', self.token)
        self.assertEqual(status, 404)

    def test_pages_missing_book_is_400(self):
        status, _ = self.call('/admin/pages', self.token)
        self.assertEqual(status, 400)

    # ---- 4.2 GET /admin/page ----

    def test_page_requires_auth(self):
        status, _ = self.call('/admin/page?book=exploded&page=1')
        self.assertEqual(status, 401)

    def test_page_returns_integer_page_number(self):
        status, body = self.call('/admin/page?book=exploded&page=14', self.token)
        self.assertEqual(status, 200)
        self.assertIsInstance(body['page_number'], int)
        self.assertEqual(body['page_number'], 14)

    def test_legacy_page_never_gets_invented_raw_content(self):
        # Stage 4.0 only stamps raw_content on pages saved after it shipped,
        # so pre-existing pages must report has_raw False and an empty
        # raw_content. HTML -> markers is lossy; fabricating a value here
        # would silently rewrite the author's source on the next save.
        _, body = self.call('/admin/page?book=exploded&page=14', self.token)
        self.assertFalse(body['has_raw'])
        self.assertEqual(body['raw_content'], '')
        self.assertTrue(body['content'], 'rendered content should still be returned')

    def test_page_missing_is_404(self):
        status, _ = self.call('/admin/page?book=exploded&page=999', self.token)
        self.assertEqual(status, 404)

    def test_page_non_numeric_is_400(self):
        status, _ = self.call('/admin/page?book=exploded&page=abc', self.token)
        self.assertEqual(status, 400)

    def test_page_missing_param_is_400(self):
        status, _ = self.call('/admin/page?book=exploded', self.token)
        self.assertEqual(status, 400)


if __name__ == '__main__':
    unittest.main(verbosity=2)
