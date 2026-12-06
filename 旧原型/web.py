#!/usr/bin/env python3
# 弑君者 · 本地网页版（给人类玩家用）
# 用法: python web.py  然后打开 http://127.0.0.1:8765
import json
import subprocess
import sys
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs

HERE = Path(__file__).resolve().parent
PY = sys.executable
PORT = 8765
RANK = {11: "J", 12: "Q", 13: "K"}
SUIT = {"S": "♠", "H": "♥", "D": "♦", "C": "♣"}


def run(args):
    env = dict(os.environ, PYTHONIOENCODING="utf-8")
    p = subprocess.run([PY, str(HERE / "regicide.py")] + args, capture_output=True, text=True, encoding="utf-8", env=env, cwd=str(HERE))
    return p.stdout.strip(), p.stderr.strip(), p.returncode


def state(seat="2"):
    out, err, code = run(["statejson", "--seat", seat])
    if code != 0:
        return {"error": err[-400:] or out[-400:]}
    return json.loads(out)


def card_token(c):
    r, s = int(c[0]), str(c[1])
    rank = "T" if r == 10 else (RANK.get(r, str(r)))
    return f"{rank}{s}"


class H(BaseHTTPRequestHandler):
    def _json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        u = urlparse(self.path)
        if u.path in ("/", "/index.html"):
            body = (HERE / "ui.html").read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if u.path == "/api/state":
            q = parse_qs(u.query)
            self._json(state((q.get("seat") or ["2"])[0]))
            return
        self._json({"error": "not found"}, 404)

    def do_POST(self):
        n = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(n) if n else b"{}"
        try:
            data = json.loads(raw.decode("utf-8") or "{}")
        except Exception:
            data = {}
        seat = str(data.get("seat") or "2")
        action = str(data.get("action") or "play")
        cards = data.get("cards") or []
        cmd = {"play": "play", "defend": "defend", "yield": "yield"}.get(action, "play")
        args = [cmd, "--seat", seat] + [card_token(c) for c in cards]
        out, err, code = run(args)
        self._json({"ok": code == 0, "out": out, "error": err[-400:], "state": state(seat)})

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    print(f"http://127.0.0.1:{PORT}")
    ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
