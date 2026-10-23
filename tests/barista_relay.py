"""Exercise the built Vercel chat route against an authenticated local bridge fixture.
Does not contact Gemini, Dolibarr or Mercado Pago.
"""
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
KEY = 'fixture-only-barista-relay-key'


class Upstream(BaseHTTPRequestHandler):
    available = True
    calls = 0

    def log_message(self, *_):
        pass

    def do_POST(self):
        type(self).calls += 1
        if self.path != '/starbucks/barista' or self.headers.get('X-Starbucks-Key') != KEY:
            self.send_error(403)
            return
        self.rfile.read(int(self.headers.get('Content-Length', 0)))
        if not type(self).available:
            self.send_error(503)
            return
        data = b'data: {"type":"start"}\n\ndata: {"type":"text-delta","id":"t","delta":"relay fixture"}\n\ndata: [DONE]\n\n'
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)


class RelayTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.upstream = ThreadingHTTPServer(('127.0.0.1', 0), Upstream)
        cls.thread = threading.Thread(target=cls.upstream.serve_forever, daemon=True)
        cls.thread.start()
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            port = sock.getsockname()[1]
        cls.base = f'http://127.0.0.1:{port}'
        env = {k: v for k, v in os.environ.items() if not k.startswith(('GEMINI_', 'LOVABLE_'))}
        env.update(HOST='127.0.0.1', PORT=str(port), NITRO_HOST='127.0.0.1', NITRO_PORT=str(port),
                   DOLIBARR_BRIDGE_KEY=KEY,
                   DOLIBARR_BRIDGE_URL=f'http://127.0.0.1:{cls.upstream.server_port}/dolibarr/custom/demomercadopago/storefront.php')
        node = os.environ.get('STARBUCKS_TEST_NODE') or shutil.which('node')
        cls.proc = subprocess.Popen([node, '.output/server/index.mjs'], cwd=ROOT, env=env,
                                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            try:
                with urlopen(cls.base + '/', timeout=1):
                    break
            except (URLError, TimeoutError):
                time.sleep(0.1)
        else:
            cls.proc.terminate()
            raise RuntimeError('Test server did not start')

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate()
        cls.proc.wait(timeout=8)
        cls.upstream.shutdown()
        cls.upstream.server_close()
        cls.thread.join(timeout=2)

    def request_chat(self, extra=None):
        body = json.dumps({'messages': [{'id': 'test', 'role': 'user', 'parts': [{'type': 'text', 'text': 'Hola'}]}]}).encode()
        return urlopen(Request(self.base + '/api/chat', data=body, headers={
            'Content-Type': 'application/json', **(extra or {}),
        }), timeout=8)

    def test_stream_is_relayed_without_a_hosted_gemini_key(self):
        with self.request_chat() as response:
            self.assertEqual(response.status, 200)
            self.assertEqual(response.headers.get('x-vercel-ai-ui-message-stream'), 'v1')
            self.assertIn(b'relay fixture', response.read())

    def test_forged_private_relay_is_rejected(self):
        with self.assertRaises(HTTPError) as raised:
            self.request_chat({'X-Starbucks-Barista-Relay': '1', 'X-Starbucks-Key': 'wrong'})
        self.assertEqual(raised.exception.code, 403)

    def test_private_request_without_local_gemini_does_not_loop(self):
        before = Upstream.calls
        with self.assertRaises(HTTPError) as raised:
            self.request_chat({'X-Starbucks-Barista-Relay': '1', 'X-Starbucks-Key': KEY})
        self.assertEqual(raised.exception.code, 503)
        self.assertEqual(Upstream.calls, before)

    def test_offline_bridge_has_a_clear_error(self):
        Upstream.available = False
        try:
            with self.assertRaises(HTTPError) as raised:
                self.request_chat()
            self.assertEqual(raised.exception.code, 503)
            self.assertIn('desconectado', raised.exception.read().decode())
        finally:
            Upstream.available = True


if __name__ == '__main__':
    unittest.main()
