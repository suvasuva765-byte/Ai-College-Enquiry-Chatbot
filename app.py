"""HTTP server, WSGI adapter, and REST API router for the AI College Enquiry Chatbot."""

from __future__ import annotations

from datetime import date
import html
import json
import mimetypes
import os
import re
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable
from urllib.parse import urlparse

from database import ChatbotDatabase
from nlp_engine import CollegeChatbotNLP

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"


def resolve_base_url(headers: Any) -> str:
    """Resolve the public base URL from request headers for SEO sitemaps & canonical tags."""
    host = headers.get("X-Forwarded-Host") or headers.get("Host") or "127.0.0.1:8000"
    proto = headers.get("X-Forwarded-Proto") or ("https" if "vercel" in str(host).lower() else "http")
    return f"{proto}://{host}".rstrip("/")


class ChatbotRouter:
    """Framework-free request router shared by local HTTP server and Vercel WSGI."""

    def __init__(
        self,
        nlp: CollegeChatbotNLP | None = None,
        db: ChatbotDatabase | None = None,
    ) -> None:
        self.nlp = nlp or CollegeChatbotNLP()
        self.db = db or ChatbotDatabase()

    @staticmethod
    def _json_response(
        payload: dict[str, Any], status: int = HTTPStatus.OK
    ) -> tuple[int, list[tuple[str, str]], bytes]:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        headers = [
            ("Content-Type", "application/json; charset=utf-8"),
            ("Content-Length", str(len(body))),
            ("Cache-Control", "no-store"),
        ]
        return int(status), headers, body

    def _serve_static(self, rel_path: str, base_url: str = "") -> tuple[int, list[tuple[str, str]], bytes]:
        target = (STATIC_DIR / rel_path).resolve()
        if not str(target).startswith(str(STATIC_DIR.resolve())) or not target.is_file():
            return self._json_response({"error": "Not found"}, HTTPStatus.NOT_FOUND)
        content_type, _ = mimetypes.guess_type(str(target))
        content = target.read_bytes()

        # Inject dynamic canonical URL and optional Google Search Console token into index.html
        if rel_path == "index.html":
            text = content.decode("utf-8")
            extra_head: list[str] = []
            if base_url:
                safe_url = html.escape(base_url, quote=True)
                extra_head.append(f'  <link rel="canonical" href="{safe_url}/" />')
                extra_head.append(f'  <meta property="og:url" content="{safe_url}/" />')
            gsc_token = os.environ.get("GOOGLE_SITE_VERIFICATION", "").strip()
            if gsc_token:
                extra_head.append(f'  <meta name="google-site-verification" content="{html.escape(gsc_token, quote=True)}" />')
            if extra_head:
                text = text.replace("</head>", "\n".join(extra_head) + "\n</head>", 1)
                content = text.encode("utf-8")

        is_binary = bool(content_type and not content_type.startswith("text/") and "javascript" not in content_type)
        ct_header = content_type if is_binary else f"{content_type or 'application/octet-stream'}; charset=utf-8"
        headers = [
            ("Content-Type", ct_header),
            ("Content-Length", str(len(content))),
            ("Cache-Control", "no-cache" if rel_path.endswith(".html") else "public, max-age=3600"),
        ]
        return int(HTTPStatus.OK), headers, content

    @staticmethod
    def _text_response(
        text: str, content_type: str, status: int = HTTPStatus.OK
    ) -> tuple[int, list[tuple[str, str]], bytes]:
        body = text.encode("utf-8")
        headers = [
            ("Content-Type", f"{content_type}; charset=utf-8"),
            ("Content-Length", str(len(body))),
            ("Cache-Control", "public, max-age=3600"),
        ]
        return int(status), headers, body

    @staticmethod
    def _parse_json_body(raw_body: bytes) -> tuple[dict[str, Any] | None, str | None]:
        if not raw_body or len(raw_body) > 1_000_000:
            return None, "Invalid or missing request body."
        try:
            data = json.loads(raw_body.decode("utf-8"))
            if not isinstance(data, dict):
                raise ValueError("JSON root must be an object")
            return data, None
        except Exception as exc:
            return None, f"Invalid JSON: {exc}"

    def handle(
        self, method: str, raw_path: str, raw_body: bytes = b"", base_url: str = ""
    ) -> tuple[int, list[tuple[str, str]], bytes]:
        path = urlparse(raw_path).path
        site_url = (base_url or "http://127.0.0.1:8000").rstrip("/")

        if method == "GET":
            if path == "/" or path == "/index.html":
                return self._serve_static("index.html", base_url=site_url)
            if path == "/admin" or path == "/admin.html":
                return self._serve_static("admin.html", base_url=site_url)
            if path == "/robots.txt":
                robots = (
                    "User-agent: *\n"
                    "Allow: /\n"
                    "Disallow: /admin\n"
                    "Disallow: /api/\n\n"
                    f"Sitemap: {site_url}/sitemap.xml\n"
                )
                return self._text_response(robots, "text/plain")
            if path == "/sitemap.xml":
                today = date.today().isoformat()
                sitemap = (
                    '<?xml version="1.0" encoding="UTF-8"?>\n'
                    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                    "  <url>\n"
                    f"    <loc>{html.escape(site_url)}/</loc>\n"
                    f"    <lastmod>{today}</lastmod>\n"
                    "    <changefreq>weekly</changefreq>\n"
                    "    <priority>1.0</priority>\n"
                    "  </url>\n"
                    "</urlset>\n"
                )
                return self._text_response(sitemap, "application/xml")
            if re.fullmatch(r"/google[a-f0-9]+\.html", path):
                fname = path.lstrip("/")
                for root in (BASE_DIR, STATIC_DIR):
                    candidate = (root / fname).resolve()
                    if candidate.parent == root.resolve() and candidate.is_file():
                        return self._text_response(candidate.read_text(encoding="utf-8"), "text/html")
            if path.startswith("/static/"):
                return self._serve_static(path[len("/static/"):])
            if path == "/api/health":
                return self._json_response(
                    {
                        "status": "ok",
                        "college": self.nlp.college_info.get("short_name"),
                        "model_metrics": self.nlp.metrics,
                    }
                )
            if path == "/api/college-info":
                return self._json_response(
                    {
                        "college_info": self.nlp.college_info,
                        "model_metrics": self.nlp.metrics,
                    }
                )
            if path == "/api/analytics":
                data = self.db.get_analytics()
                data["model_metrics"] = self.nlp.metrics
                return self._json_response(data)
            return self._json_response({"error": "Endpoint not found"}, HTTPStatus.NOT_FOUND)

        if method == "POST":
            if path == "/api/retrain":
                metrics = self.nlp.train(save=True)
                return self._json_response({"status": "retrained", "model_metrics": metrics})

            data, err = self._parse_json_body(raw_body)
            if err or data is None:
                return self._json_response({"error": err or "Invalid body"}, HTTPStatus.BAD_REQUEST)

            if path == "/api/chat":
                message = str(data.get("message", "")).strip()
                session_id = str(data.get("session_id", "web-default")).strip() or "web-default"
                if not message:
                    return self._json_response({"error": "Message cannot be empty."}, HTTPStatus.BAD_REQUEST)

                result = self.nlp.predict(message, session_id=session_id)
                chat_id = self.db.log_chat(
                    session_id=session_id,
                    user_message=message,
                    predicted_intent=result["intent"],
                    confidence=result["confidence"],
                    bot_response=result["response"],
                    is_fallback=result["is_fallback"],
                )
                result["chat_id"] = chat_id
                return self._json_response(result)

            if path == "/api/feedback":
                try:
                    chat_id = int(data["chat_id"])
                    rating = int(data["rating"])
                    updated = self.db.record_feedback(chat_id, rating)
                except (KeyError, ValueError, TypeError) as exc:
                    return self._json_response({"error": f"Invalid feedback payload: {exc}"}, HTTPStatus.BAD_REQUEST)
                if not updated:
                    return self._json_response({"error": "Chat record not found."}, HTTPStatus.NOT_FOUND)
                return self._json_response({"status": "recorded", "chat_id": chat_id, "rating": rating})

            if path == "/api/enquiry":
                full_name = str(data.get("full_name", "")).strip()
                email = str(data.get("email", "")).strip()
                phone = str(data.get("phone", "")).strip()
                course = str(data.get("course", "")).strip()
                message = str(data.get("message", "")).strip()

                if len(full_name) < 2:
                    return self._json_response({"error": "Please enter your full name."}, HTTPStatus.BAD_REQUEST)
                if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
                    return self._json_response({"error": "Please enter a valid email address."}, HTTPStatus.BAD_REQUEST)
                digits = re.sub(r"\D", "", phone)
                if len(digits) < 10:
                    return self._json_response({"error": "Please enter a valid 10-digit phone number."}, HTTPStatus.BAD_REQUEST)
                if not course:
                    return self._json_response({"error": "Please select a course of interest."}, HTTPStatus.BAD_REQUEST)

                enquiry_id = self.db.create_enquiry(full_name, email, phone, course, message)
                return self._json_response(
                    {
                        "status": "submitted",
                        "enquiry_id": enquiry_id,
                        "message": "Thank you! Your admission enquiry has been saved. Our counselor will contact you within 24 hours.",
                    },
                    HTTPStatus.CREATED,
                )

            if path == "/api/enquiry/status":
                try:
                    enquiry_id = int(data["enquiry_id"])
                    status = str(data["status"])
                    updated = self.db.update_enquiry_status(enquiry_id, status)
                except (KeyError, ValueError, TypeError) as exc:
                    return self._json_response({"error": str(exc)}, HTTPStatus.BAD_REQUEST)
                if not updated:
                    return self._json_response({"error": "Enquiry not found."}, HTTPStatus.NOT_FOUND)
                return self._json_response({"status": "updated", "enquiry_id": enquiry_id})

            return self._json_response({"error": "Endpoint not found"}, HTTPStatus.NOT_FOUND)

        return self._json_response({"error": "Method not allowed"}, HTTPStatus.METHOD_NOT_ALLOWED)


def create_wsgi_app(
    nlp: CollegeChatbotNLP | None = None,
    db: ChatbotDatabase | None = None,
) -> Callable[[dict[str, Any], Callable[..., Any]], list[bytes]]:
    """Create a standard WSGI callable for Vercel or any WSGI host."""
    router = ChatbotRouter(nlp=nlp, db=db)

    def wsgi_app(environ: dict[str, Any], start_response: Callable[..., Any]) -> list[bytes]:
        method = environ.get("REQUEST_METHOD", "GET").upper()
        path = environ.get("PATH_INFO", "/")
        try:
            content_length = int(environ.get("CONTENT_LENGTH") or 0)
        except ValueError:
            content_length = 0
        raw_body = environ["wsgi.input"].read(content_length) if content_length > 0 else b""
        host = environ.get("HTTP_X_FORWARDED_HOST") or environ.get("HTTP_HOST") or "127.0.0.1:8000"
        proto = environ.get("HTTP_X_FORWARDED_PROTO") or environ.get("wsgi.url_scheme") or "http"
        base_url = f"{proto}://{host}".rstrip("/")
        status_code, headers, body = router.handle(method, path, raw_body, base_url=base_url)
        phrase = HTTPStatus(status_code).phrase
        start_response(f"{status_code} {phrase}", headers)
        return [body]

    return wsgi_app


class ChatbotServer(ThreadingHTTPServer):
    """ThreadingHTTPServer holding shared NLP engine and SQLite database."""

    def __init__(
        self,
        server_address: tuple[str, int],
        nlp: CollegeChatbotNLP | None = None,
        db: ChatbotDatabase | None = None,
    ) -> None:
        self.router = ChatbotRouter(nlp=nlp, db=db)
        self.nlp = self.router.nlp
        self.db = self.router.db
        super().__init__(server_address, ChatbotRequestHandler)


class ChatbotRequestHandler(BaseHTTPRequestHandler):
    """Serves static frontend assets and JSON API endpoints."""

    server: ChatbotServer

    def log_message(self, format: str, *args: Any) -> None:
        print(f"[HTTP] {self.address_string()} - {format % args}")

    def _dispatch(self, method: str) -> None:
        length = int(self.headers.get("Content-Length", "0") or 0)
        raw_body = self.rfile.read(min(length, 1_000_001)) if length > 0 else b""
        base_url = resolve_base_url(self.headers)
        status, headers, body = self.server.router.handle(method, self.path, raw_body, base_url=base_url)
        self.send_response(status)
        for k, v in headers:
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        self._dispatch("GET")

    def do_POST(self) -> None:
        self._dispatch("POST")


def run_server(host: str = "127.0.0.1", port: int = 8000) -> None:
    server = ChatbotServer((host, port))
    print("=" * 60)
    print(f" AI College Enquiry Chatbot — {server.nlp.college_info.get('college_name')}")
    print(f" Model: {server.nlp.metrics.get('algorithm')}")
    print(f" CV Accuracy: {server.nlp.metrics.get('cv_accuracy')}% | Intents: {server.nlp.metrics.get('total_intents')}")
    print(f" Chat UI:  http://{host}:{port}/")
    print(f" Admin UI: http://{host}:{port}/admin")
    print("=" * 60)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
        server.server_close()


if __name__ == "__main__":
    host = os.environ.get("CHATBOT_HOST", "127.0.0.1")
    port = int(os.environ.get("CHATBOT_PORT", "8000"))
    run_server(host=host, port=port)
