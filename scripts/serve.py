from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

directory = Path(__file__).resolve().parents[1] / 'dist'

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(directory), **kwargs)

    def do_GET(self):
        path = urlparse(self.path).path
        if '.' not in path.rsplit('/', 1)[-1]:
            self.path = '/index.html'
        super().do_GET()

print('ShiftLedger preview: http://127.0.0.1:8082', flush=True)
ThreadingHTTPServer(('127.0.0.1', 8082), Handler).serve_forever()
