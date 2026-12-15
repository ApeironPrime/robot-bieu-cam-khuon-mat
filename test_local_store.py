import functools
import http.server
import json
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from local_store import LocalStore, StoreError, VECTOR_SIZE
from server_http import Handler, STATIC_FILES


class FakeChat:
    key = ''
    model = 'gemini-3.1-flash-lite'


def valid_vec(val=0.25):
    return [val] * VECTOR_SIZE


class LocalStoreTests(unittest.TestCase):
    def test_profiles_crud_and_validation(self):
        with tempfile.TemporaryDirectory() as tmp:
            store = LocalStore(Path(tmp) / 'data')
            initial = store.get_profiles()
            self.assertEqual(initial['activeProfileId'], 'default')
            self.assertEqual(len(initial['profiles']), 1)

            created = store.handle_profiles_action({'action': 'create', 'name': 'User A'})
            pid = created['profile']['id']
            self.assertEqual(created['activeProfileId'], pid)
            self.assertEqual(len(created['profiles']), 2)

            renamed = store.handle_profiles_action({'action': 'rename', 'id': pid, 'name': 'User A2'})
            self.assertEqual(renamed['profile']['name'], 'User A2')

            saved = store.handle_profiles_action({
                'action': 'save_samples',
                'id': pid,
                'samples': {'sadLike': [valid_vec(0.2)]},
                'settings': {'workMinutes': 30, 'eyeRubSensitivity': 'high'},
            })
            self.assertEqual(len(saved['profile']['samples']['sadLike']), 1)
            self.assertEqual(saved['profile']['settings']['workMinutes'], 30)
            self.assertEqual(saved['profile']['settings']['eyeRubSensitivity'], 'high')

            switched = store.handle_profiles_action({'action': 'switch', 'id': 'default'})
            self.assertEqual(switched['activeProfileId'], 'default')

            imported = store.handle_profiles_action({
                'action': 'import',
                'data': {'name': 'Imported', 'samples': {'smiling': [valid_vec(0.4)]}},
            })
            self.assertEqual(imported['profile']['name'], 'Imported')
            self.assertEqual(len(imported['profiles']), 3)

            deleted = store.handle_profiles_action({'action': 'delete', 'id': pid})
            self.assertEqual(len(deleted['profiles']), 2)

            # Reject malicious or malformed payloads
            for bad in [
                {'action': 'save_samples', 'samples': {'sadLike': [[0.1] * 39]}},
                {'action': 'save_samples', 'samples': {'sadLike': [[1.5] * VECTOR_SIZE]}},
                {'action': 'save_samples', 'samples': {'sadLike': [[True] * VECTOR_SIZE]}},
                {'action': 'save_samples', 'samples': {'badLabel': [valid_vec()]}},
                {'action': 'save_samples', 'samples': {'sadLike': [valid_vec()] * 20}},
                {'action': 'create', 'name': 'x' * 61},
                {'action': 'save_samples', 'settings': {'eyeRubSensitivity': 'extreme'}},
            ]:
                with self.subTest(bad=bad):
                    with self.assertRaises(StoreError):
                        store.handle_profiles_action(bad)

            # Cannot delete last profile
            store.handle_profiles_action({'action': 'delete', 'id': imported['profile']['id']})
            with self.assertRaises(StoreError):
                store.handle_profiles_action({'action': 'delete', 'id': 'default'})

            # Atomic write leaves no .tmp files
            leftover_tmp = list((Path(tmp) / 'data').glob('*.tmp'))
            self.assertEqual(leftover_tmp, [])

    def test_notes_and_reminders_crud(self):
        with tempfile.TemporaryDirectory() as tmp:
            store = LocalStore(Path(tmp) / 'data')
            n1 = store.add_note('Mua sữa', 'shopping')
            self.assertEqual(n1['tag'], 'shopping')
            self.assertEqual(len(store.list_notes()), 1)
            store.delete_note(n1['id'])
            self.assertEqual(store.list_notes(), [])

            with self.assertRaises(StoreError):
                store.add_note('')
            with self.assertRaises(StoreError):
                store.add_note('a' * 501)

            r1 = store.add_reminder('Uống nước', '2026-12-15T12:00:00Z')
            self.assertFalse(r1['done'])
            done_r = store.complete_reminder(r1['id'], True)
            self.assertTrue(done_r['done'])
            store.delete_reminder(r1['id'])
            self.assertEqual(store.list_reminders(), [])


class StoreHTTPTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.directory = tempfile.TemporaryDirectory()
        Path(cls.directory.name, 'robot-camera.html').write_text('ok', encoding='utf-8')
        cls.server = http.server.ThreadingHTTPServer(
            ('127.0.0.1', 0),
            functools.partial(Handler, directory=cls.directory.name),
        )
        cls.server.chat = FakeChat()
        cls.server.store = LocalStore(Path(cls.directory.name) / 'data')
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.base = f'http://127.0.0.1:{cls.server.server_port}'

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()
        cls.directory.cleanup()

    def test_static_files_and_data_isolation(self):
        for asset in ('pip.mjs', 'focus.mjs', 'actions.mjs'):
            self.assertIn(asset, STATIC_FILES)
        self.assertFalse(any(p.startswith('data') for p in STATIC_FILES))

        # Trigger creation of data/profiles.json
        with urlopen(self.base + '/api/profiles') as res:
            data = json.load(res)
            self.assertEqual(data['activeProfileId'], 'default')

        for path in ('/data/profiles.json', '/data/notes.json', '/data/reminders.json'):
            with self.subTest(path=path):
                with self.assertRaises(HTTPError) as err:
                    urlopen(self.base + path)
                self.assertEqual(err.exception.code, 404)

    def test_api_auth_and_size_limits(self):
        # Missing X-Robot-Client rejected
        req = Request(
            self.base + '/api/notes',
            data=json.dumps({'action': 'add', 'content': 'test'}).encode(),
            headers={'Content-Type': 'application/json'},
            method='POST',
        )
        with self.assertRaises(HTTPError) as err:
            urlopen(req)
        self.assertEqual(err.exception.code, 403)

        # Oversized profile payload rejected
        huge = json.dumps({'action': 'create', 'name': 'A' * 140000}).encode()
        req2 = Request(
            self.base + '/api/profiles',
            data=huge,
            headers={'Content-Type': 'application/json', 'X-Robot-Client': '1'},
            method='POST',
        )
        with self.assertRaises(HTTPError) as err2:
            urlopen(req2)
        self.assertEqual(err2.exception.code, 413)

        # Valid notes and reminders HTTP round-trip
        req3 = Request(
            self.base + '/api/notes',
            data=json.dumps({'action': 'add', 'content': 'Ghi chú HTTP', 'tag': 'work'}).encode(),
            headers={'Content-Type': 'application/json', 'X-Robot-Client': '1'},
            method='POST',
        )
        with urlopen(req3) as res:
            body = json.load(res)
            self.assertEqual(len(body['notes']), 1)

        with urlopen(self.base + '/api/notes') as res:
            self.assertEqual(json.load(res)['notes'][0]['content'], 'Ghi chú HTTP')


if __name__ == '__main__':
    unittest.main()
