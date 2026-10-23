"""Regression tests for the deliberately narrow Dolibarr tunnel proxy."""
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from threading import Thread
from http.server import ThreadingHTTPServer
from unittest import TestCase, main
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import Request, urlopen as http_urlopen


SPEC = spec_from_file_location("bridge_proxy", Path(__file__).with_name("bridge-proxy.py"))
bridge = module_from_spec(SPEC)
SPEC.loader.exec_module(bridge)


class FakeResponse:
    code = 200

    def __init__(self, content_type, body=b"ok"):
        self.headers = {"Content-Type": content_type}
        self.body = body

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def read(self, _limit):
        return self.body

    def read1(self, limit):
        chunk, self.body = self.body[:limit], self.body[limit:]
        return chunk


class BridgeProxyTests(TestCase):
    def setUp(self):
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), bridge.Bridge)
        self.server.daemon_threads = True
        self.thread = Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)

    def test_public_checkout_forwards_origin_and_keeps_html_content_type(self):
        forwarded = []

        def upstream(request, timeout):
            forwarded.append(request)
            return FakeResponse("text/html; charset=utf-8", b"checkout page")

        url = f"http://127.0.0.1:{self.server.server_port}{bridge.PUBLIC_CHECKOUT}?checkout=invalid"
        with patch.object(bridge, "urlopen", upstream):
            with http_urlopen(Request(url, headers={"Origin": "https://store.example"})) as response:
                self.assertEqual(response.status, 200)
                self.assertEqual(response.headers.get_content_type(), "text/html")
                self.assertEqual(response.read(), b"checkout page")

        self.assertEqual(forwarded[0].headers.get("Origin"), "https://store.example")

    def test_store_bridge_does_not_forward_browser_origin(self):
        forwarded = []

        def upstream(request, timeout):
            forwarded.append(request)
            return FakeResponse("application/json", b"{}")

        url = f"http://127.0.0.1:{self.server.server_port}/dolibarr/custom/demomercadopago/storefront.php?resource=catalog"
        with patch.object(bridge, "urlopen", upstream):
            with http_urlopen(Request(url, headers={"Origin": "https://attacker.example"})) as response:
                self.assertEqual(response.status, 200)

        self.assertNotIn("Origin", forwarded[0].headers)

    def test_dolibarr_admin_remains_blocked(self):
        called = []
        url = f"http://127.0.0.1:{self.server.server_port}/dolibarr/admin/modules.php"
        with patch.object(bridge, "urlopen", lambda *_args, **_kwargs: called.append(True)):
            with self.assertRaises(HTTPError) as raised:
                http_urlopen(url)

        self.assertEqual(raised.exception.code, 404)
        self.assertEqual(called, [])

    def test_barista_stream_targets_local_node_with_private_auth(self):
        forwarded = []
        stream = b'data: {"type":"text-delta","delta":"Hola"}\n\ndata: [DONE]\n\n'

        def upstream(request, timeout):
            forwarded.append(request)
            return FakeResponse("text/event-stream", stream)

        url = f"http://127.0.0.1:{self.server.server_port}{bridge.BARISTA}"
        with patch.object(bridge, "urlopen", upstream):
            with http_urlopen(Request(url, data=b'{"messages":[]}', headers={
                "Content-Type": "application/json", "X-Starbucks-Key": "test-only",
            })) as response:
                self.assertEqual(response.read(), stream)
                self.assertEqual(response.headers.get('x-vercel-ai-ui-message-stream'), 'v1')
        self.assertEqual(forwarded[0].full_url, 'http://127.0.0.1:3000/api/chat')
        headers = {name.lower(): value for name, value in forwarded[0].header_items()}
        self.assertEqual(headers['x-starbucks-key'], 'test-only')
        self.assertEqual(headers['x-starbucks-barista-relay'], '1')

    def test_barista_get_is_rejected(self):
        url = f"http://127.0.0.1:{self.server.server_port}{bridge.BARISTA}"
        with self.assertRaises(HTTPError) as raised:
            http_urlopen(url)
        self.assertEqual(raised.exception.code, 405)


if __name__ == "__main__":
    main()
