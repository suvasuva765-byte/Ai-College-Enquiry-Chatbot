"""Vercel serverless Python entrypoint."""

from __future__ import annotations

import sys
from http.server import BaseHTTPRequestHandler
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from app import ChatbotRouter, resolve_base_url  # noqa: E402

_ROUTER: ChatbotRouter | None = None


def get_router() -> ChatbotRouter:
    global _ROUTER
    if _ROUTER is None:
        _ROUTER = ChatbotRouter()
    return _ROUTER


class handler(BaseHTTPRequestHandler):
    """Vercel vanilla Python HTTP handler backed by the shared ChatbotRouter."""

    def log_message(self, format: str, *args: object) -> None:
        return

    def _handle(self, method: str) -> None:
        length = int(self.headers.get("Content-Length", "0") or 0)
        raw_body = self.rfile.read(min(length, 1_000_001)) if length > 0 else b""
        base_url = resolve_base_url(self.headers)
        status, headers, body = get_router().handle(method, self.path, raw_body, base_url=base_url)
        self.send_response(status)
        for key, value in headers:
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        self._handle("GET")

    def do_POST(self) -> None:
        self._handle("POST")
