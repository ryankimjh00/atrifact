import hashlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse


ROOT = Path(__file__).resolve().parent
PORT = 8000
WATCHED_EXTENSIONS = {".html", ".css", ".js", ".py"}


def file_signature():
    signature = []
    for path in ROOT.rglob("*"):
        if path.is_file() and path.suffix in WATCHED_EXTENSIONS:
            signature.append((str(path.relative_to(ROOT)), path.stat().st_mtime_ns))
    return tuple(sorted(signature))


def version_value():
    digest = hashlib.sha256()
    for name, modified_at in file_signature():
        digest.update(f"{name}:{modified_at}".encode())
    return digest.hexdigest()


class GameHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        request_path = urlparse(self.path).path

        if request_path == "/version":
            body = version_value().encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            return

        if request_path == "/version.js":
            body = f'window.__orbitLiveReload("{version_value()}");'.encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/javascript; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            return

        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, format, *args):
        if urlparse(self.path).path in {"/version", "/version.js"}:
            return
        super().log_message(format, *args)


def main():
    server = ThreadingHTTPServer(("127.0.0.1", PORT), GameHandler)
    print(f"Arcade game running at http://127.0.0.1:{PORT}")
    server.serve_forever()


if __name__ == "__main__":
    main()
