"""Expose the store bridge, signed webhook, and capability-protected checkout page only."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

ALLOWED = {
    '/dolibarr/custom/demomercadopago/storefront.php',
    '/dolibarr/custom/demomercadopago/webhook.php',
    '/dolibarr/custom/demomercadopago/public.php',
}
PUBLIC_CHECKOUT = '/dolibarr/custom/demomercadopago/public.php'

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
        path = urlsplit(self.path).path
        allowed_headers = ['Content-Type', 'X-Starbucks-Key', 'X-Signature', 'X-Request-Id']
        # The public Yape checkout verifies the browser origin against the configured
        # public base URL. Forward Origin only on this one capability-protected route.
        if path == PUBLIC_CHECKOUT:
            allowed_headers.append('Origin')
        headers = {name: self.headers[name] for name in allowed_headers if name in self.headers}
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
            content_type = response.headers.get('Content-Type', 'application/octet-stream')
            self.send_header('Content-Type', content_type)
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    do_GET = handle_bridge
    do_POST = handle_bridge

if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', 8092), Bridge).serve_forever()
