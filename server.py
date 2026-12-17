"""Serve the Personal AI web app and local gateway on loopback; use private Tailscale Serve."""
from pathlib import Path
from urllib.parse import urlsplit
from local_gateway import Handler, ThreadingHTTPServer, get_token, HOST, PORT

SITE = Path(__file__).resolve().parent.parent / "site"
FILES = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/index.html": ("index.html", "text/html; charset=utf-8"),
    "/app.js": ("app.js", "text/javascript; charset=utf-8"),
    "/styles.css": ("styles.css", "text/css; charset=utf-8"),
    "/sw.js": ("sw.js", "text/javascript; charset=utf-8"),
    "/manifest.webmanifest": ("manifest.webmanifest", "application/manifest+json"),
}
for name in ("apple-touch-icon.png", "icon-192.png", "icon-512.png", "icon-maskable.png"):
    FILES["/icons/" + name] = ("icons/" + name, "image/png")

class WebHandler(Handler):
    def do_GET(self):
        path = urlsplit(self.path).path
        if path not in FILES:
            return super().do_GET()
        filename, content_type = FILES[path]
        try:
            data = (SITE / filename).read_bytes()
        except OSError:
            return self.reply(404, {"error": "Web app file not found."})
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://geocoding-api.open-meteo.com https://api.open-meteo.com https://api.gdeltproject.org; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'")
        self.end_headers()
        try:
            self.wfile.write(data)
        except OSError:
            pass

def main():
    token = get_token()
    with ThreadingHTTPServer((HOST, PORT), WebHandler) as server:
        server.access_token = token
        print("Personal AI Web ready: http://127.0.0.1:8765/", flush=True)
        print("PRIVATE MAC ACCESS TOKEN (never share):", token, flush=True)
        print("Keep Terminal open. Use private Tailscale Serve only (never Funnel).", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nServer stopped.")

if __name__ == "__main__":
    main()
