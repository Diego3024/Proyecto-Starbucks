"""Expose only the authenticated store bridge and signed webhook, never Dolibarr admin."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

ALLOWED = {
    '/dolibarr/custom/demomercadopago/storefront.php',
    '/dolibarr/custom/demomercadopago/webhook.php',
}

class Bridge(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # Capabilities and signatures must never be written to access logs.

    def handle_bridge(self):
        if urlsplit(self.path).path not in ALLOWED:
            self.send_error(404)
            return
        try:
            length = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            self.send_error(400)
            return
        if length < 0 or length > 65536 or self.headers.get('Transfer-Encoding'):
            self.send_error(413)
            return
        headers = {name: self.headers[name] for name in (
            'Content-Type', 'X-Starbucks-Key', 'X-Signature', 'X-Request-Id'
        ) if name in self.headers}
        body = self.rfile.read(length) if self.command == 'POST' else None
        request = Request('http://127.0.0.1' + self.path, data=body,
                          headers=headers, method=self.command)
        try:
            response = urlopen(request, timeout=85)
        except HTTPError as error:
            response = error
        except (URLError, TimeoutError):
            self.send_error(503)
            return
        with response:
            data = response.read(1048576)
            self.send_response(response.code)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    do_GET = handle_bridge
    do_POST = handle_bridge

if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', 8092), Bridge).serve_forever()
