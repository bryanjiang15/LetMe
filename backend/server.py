"""Serve the practice app and a same-origin, loopback-only audio endpoint."""

import base64
import io
import json
import threading
import traceback
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

import numpy as np
import soundfile as sf
from engine import analyze, decode, load_model, separate
from harmony import load_chords
from rhythm import load_beats
from scipy import signal

HOSTS = {"127.0.0.1:3000", "localhost:3000"}
PUBLIC = {
    "/",
    "/index.html",
    "/style.css",
    "/assets/icon.svg",
    "/assets/dm-sans.ttf",
    "/assets/transcription/midi.js",
} | {"/" + str(p.as_posix()) for p in Path("src").glob("*.js")}
BUSY = threading.Lock()


def encode(samples):
    # 14.7 kHz mono audition copies. Analysis uses the original sample rate.
    y = signal.resample_poly(samples, 1, 3)
    return base64.b64encode((np.clip(y, -1, 1) * 32767).astype("<i2")).decode("ascii")


class Handler(SimpleHTTPRequestHandler):
    def send_head(self):
        if (
            self.headers.get("Host") not in HOSTS
            or urlsplit(self.path).path not in PUBLIC
        ):
            self.send_error(404)
            return None
        if urlsplit(self.path).path in ("/", "/index.html"):
            # Version every module, not just the entry script. An old dependency
            # missing a newly imported export prevents all input handlers loading.
            imports = {
                url: f"{url}?v={Path(url[1:]).stat().st_mtime_ns}"
                for url in PUBLIC if url.startswith("/src/")
            }
            mapping = json.dumps({"imports": imports}).replace("<", r"\u003c")
            html = (
                Path("index.html")
                .read_bytes()
                .replace(b'<html lang="en">', b'<html lang="en" data-local>')
                .replace(
                    b"</head>",
                    f'<script type="importmap">{mapping}</script></head>'.encode(),
                )
                .replace(b'src="src/app.js"', f'src="{imports["/src/app.js"]}"'.encode())
            )
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(html)))
            self.end_headers()
            return io.BytesIO(html)
        return super().send_head()

    def emit(self, **fields):
        self.wfile.write((json.dumps(fields, allow_nan=False) + "\n").encode())

    def do_POST(self):
        host = self.headers.get("Host")
        if (
            self.path not in ("/analyze", "/accompaniment")
            or host not in HOSTS
            or self.headers.get("Origin") != "http://" + host
            or self.headers.get("Content-Type") != "application/octet-stream"
        ):
            return self.send_error(403)
        try:
            size = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return self.send_error(400)
        if not 0 < size <= 128 * 1024 * 1024:
            return self.send_error(413)
        if not BUSY.acquire(False):
            return self.send_error(409)
        try:
            self.connection.settimeout(60)
            data = self.rfile.read(size)
            self.send_response(200)
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Type", "application/x-ndjson")
            self.end_headers()
            try:
                audio = decode(data)
                del data
                if self.path == "/accompaniment":
                    # Keep the lesson chart intact. Never mix drums or vocals back in.
                    _, bass, other, _ = separate(
                        self.server.model, audio, lambda msg: self.emit(status=msg)
                    )
                    layer = bass + other
                    if np.std(layer) < 1e-5:
                        raise ValueError("No audible accompaniment found.")
                    self.emit(stem="chords", pcm=encode(layer))
                    self.emit(result={})
                    return
                result, stems = analyze(
                    self.server.model, audio, lambda msg: self.emit(status=msg)
                )
                for key, samples in stems.items():
                    self.emit(stem=key, pcm=encode(samples))
                self.emit(result=result)
            except (ValueError, sf.LibsndfileError) as error:
                self.emit(error=str(error))
            except OSError:
                raise
            except (RuntimeError, MemoryError, ArithmeticError, TypeError):
                traceback.print_exc()
                self.emit(error="Local analysis failed. See the terminal for details.")
        except OSError:
            pass  # Client closed the page or cancelled analysis.
        finally:
            BUSY.release()


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 3000), Handler) as server:
        print("Loading the local separator (320 MiB on first run)…")
        server.model = load_model()
        print("Loading BTC chord recognition (12 MiB on first run)…")
        load_chords()
        print("Loading Beat This! (78 MiB on first run)…")
        load_beats()
        print("LetMe is ready at http://127.0.0.1:3000")
        server.serve_forever()
