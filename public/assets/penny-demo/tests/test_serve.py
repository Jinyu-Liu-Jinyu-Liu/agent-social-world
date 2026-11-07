"""Smoke/regression checks against the local prototype server. Never stops it."""
import contextlib
import importlib.util
import io
from pathlib import Path
import unittest
import urllib.request

spec = importlib.util.spec_from_file_location('prototype_server', Path(__file__).resolve().parents[1] / 'serve.py')
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)


class ServerTests(unittest.TestCase):
    def test_health_identifies_this_project(self):
        self.assertEqual(server.health()['identity'], server.IDENTITY)

    def test_repeated_start_reuses_running_server(self):
        before = server.health()['pid']
        with contextlib.redirect_stdout(io.StringIO()):
            server.start()
        self.assertEqual(server.health()['pid'], before)

    def test_other_project_port_is_not_taken_over(self):
        identity = server.IDENTITY
        try:
            server.IDENTITY = 'different-project-test'
            self.assertIsNone(server.health())
            with self.assertRaises(RuntimeError):
                server.start()
        finally:
            server.IDENTITY = identity
        self.assertIsNotNone(server.health())

    def test_page_scripts_and_art_are_available(self):
        for path in ['', 'world.js', 'physics.js', 'destinations.js', 'care.js', 'i18n.js', 'app.js', 'assets/sofa-v3-night.webp']:
            with self.subTest(path=path):
                with urllib.request.urlopen(server.URL + path, timeout=3) as response:
                    self.assertEqual(response.status, 200)
                    self.assertGreater(len(response.read()), 100)


if __name__ == '__main__':
    unittest.main()
