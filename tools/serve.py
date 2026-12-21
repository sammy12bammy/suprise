"""Local dev server for this site, with caching turned off.

Usage (from anywhere):  python3 tools/serve.py [port]     (default port 8000)

Same as `python3 -m http.server`, except every response says "don't cache",
so edits to content.js / config.js show up on a normal reload.
Not needed in production: GitHub Pages serves the files as-is.
"""
import functools
import http.server
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


handler = functools.partial(NoCacheHandler, directory=ROOT)
with http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler) as server:
    print(f"Serving {ROOT}\n  → http://localhost:{PORT}/   (no caching; Ctrl+C to stop)")
    server.serve_forever()
