"""Automated unit and API integration tests for the AI College Enquiry Chatbot."""

from __future__ import annotations

import io
import json
import tempfile
import threading
import unittest
import urllib.request
from pathlib import Path
from wsgiref.util import setup_testing_defaults

from app import ChatbotServer, create_wsgi_app
from database import ChatbotDatabase
from nlp_engine import CollegeChatbotNLP


class TestNLPEngine(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.tmp_dir = tempfile.TemporaryDirectory()
        cls.model_path = Path(cls.tmp_dir.name) / "test_model.joblib"
        cls.nlp = CollegeChatbotNLP(model_path=cls.model_path)

    @classmethod
    def tearDownClass(cls) -> None:
        cls.tmp_dir.cleanup()

    def test_model_cv_accuracy_is_high(self) -> None:
        self.assertGreaterEqual(self.nlp.metrics["cv_accuracy"], 75.0)
        self.assertGreaterEqual(self.nlp.metrics["total_intents"], 15)

    def test_core_intents_and_course_context(self) -> None:
        greeting = self.nlp.predict("hello there", session_id="s1")
        self.assertEqual(greeting["intent"], "greeting")
        self.assertFalse(greeting["is_fallback"])

        course_res = self.nlp.predict("Tell me about B.Tech AI & ML", session_id="s1")
        self.assertEqual(course_res["course_context"], "btech_aiml")
        self.assertIn("Artificial Intelligence & Machine Learning", course_res["response"])

        mca_details = self.nlp.predict("MCA Details", session_id="s1b")
        self.assertEqual(mca_details["intent"], "course_specific:courses_overview")
        self.assertIn("Total Intake", mca_details["response"])

        followup = self.nlp.predict("What is its fee?", session_id="s1")
        self.assertEqual(followup["course_context"], "btech_aiml")
        expected_fee = self.nlp.college_info["courses"]["btech_aiml"]["annual_fee"]
        self.assertIn(expected_fee, followup["response"])

        placements = self.nlp.predict("highest package and top recruiters", session_id="s1")
        self.assertEqual(placements["intent"], "placements")

    def test_out_of_domain_fallback(self) -> None:
        res = self.nlp.predict("xyzzy quantum banana spacecraft recipe", session_id="s2")
        self.assertTrue(res["is_fallback"])
        self.assertEqual(res["intent"], "fallback")


class TestDatabaseAndHTTPAPI(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.db = ChatbotDatabase(Path(self.tmp_dir.name) / "test.db")
        self.nlp = CollegeChatbotNLP(model_path=Path(self.tmp_dir.name) / "model.joblib")
        self.server = ChatbotServer(("127.0.0.1", 0), nlp=self.nlp, db=self.db)
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.tmp_dir.cleanup()

    def _request(self, path: str, method: str = "GET", payload: dict | None = None) -> tuple[int, dict]:
        url = f"http://127.0.0.1:{self.port}{path}"
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        headers = {"Content-Type": "application/json"} if payload is not None else {}
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        with urllib.request.urlopen(req, timeout=5) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))

    def test_end_to_end_chat_feedback_enquiry_and_analytics(self) -> None:
        status, health = self._request("/api/health")
        self.assertEqual(status, 200)
        self.assertEqual(health["status"], "ok")

        status, chat_res = self._request(
            "/api/chat",
            method="POST",
            payload={"message": "What is the hostel fee?", "session_id": "api-test"},
        )
        self.assertEqual(status, 200)
        self.assertEqual(chat_res["intent"], "hostel_mess")
        chat_id = chat_res["chat_id"]

        status, fb_res = self._request(
            "/api/feedback",
            method="POST",
            payload={"chat_id": chat_id, "rating": 1},
        )
        self.assertEqual(status, 200)
        self.assertEqual(fb_res["status"], "recorded")

        status, enq_res = self._request(
            "/api/enquiry",
            method="POST",
            payload={
                "full_name": "Priya Verma",
                "email": "priya@example.com",
                "phone": "9876543210",
                "course": "BCA",
                "message": "Interested in campus tour",
            },
        )
        self.assertEqual(status, 201)
        self.assertEqual(enq_res["status"], "submitted")

        status, analytics = self._request("/api/analytics")
        self.assertEqual(status, 200)
        self.assertEqual(analytics["summary"]["total_chats"], 1)
        self.assertEqual(analytics["summary"]["likes"], 1)
        self.assertEqual(analytics["summary"]["total_enquiries"], 1)

    def test_static_pages_and_assets_served(self) -> None:
        for path in ("/", "/admin", "/robots.txt", "/sitemap.xml", "/google8c0b5a88a0efef12.html", "/static/styles.css", "/static/app.js", "/static/admin.js", "/static/campus-banner.jpg"):
            url = f"http://127.0.0.1:{self.port}{path}"
            with urllib.request.urlopen(url, timeout=5) as resp:
                self.assertEqual(resp.status, 200)
                body = resp.read()
                self.assertGreater(len(body), 30)
                if path == "/":
                    text = body.decode("utf-8")
                    self.assertIn('name="description"', text)
                    self.assertIn("application/ld+json", text)
                    self.assertIn('rel="canonical"', text)
                elif path == "/admin":
                    self.assertIn("noindex, nofollow", body.decode("utf-8"))
                elif path == "/robots.txt":
                    self.assertIn("Sitemap:", body.decode("utf-8"))
                elif path == "/sitemap.xml":
                    self.assertIn("<urlset", body.decode("utf-8"))
                elif path == "/google8c0b5a88a0efef12.html":
                    self.assertIn("google-site-verification: google8c0b5a88a0efef12.html", body.decode("utf-8"))

    def test_vercel_wsgi_entrypoint(self) -> None:
        wsgi = create_wsgi_app(nlp=self.nlp, db=self.db)
        captured: dict = {}

        def start_response(status: str, headers: list[tuple[str, str]]) -> None:
            captured["status"] = status
            captured["headers"] = dict(headers)

        environ: dict = {}
        setup_testing_defaults(environ)
        environ["REQUEST_METHOD"] = "GET"
        environ["PATH_INFO"] = "/api/health"
        body = b"".join(wsgi(environ, start_response))
        self.assertTrue(captured["status"].startswith("200"))
        self.assertEqual(json.loads(body.decode("utf-8"))["status"], "ok")

        payload = json.dumps({"message": "Tell me about Excel Polytechnic College", "session_id": "wsgi-test"}).encode("utf-8")
        environ = {}
        setup_testing_defaults(environ)
        environ["REQUEST_METHOD"] = "POST"
        environ["PATH_INFO"] = "/api/chat"
        environ["CONTENT_LENGTH"] = str(len(payload))
        environ["wsgi.input"] = io.BytesIO(payload)
        body = b"".join(wsgi(environ, start_response))
        self.assertTrue(captured["status"].startswith("200"))
        data = json.loads(body.decode("utf-8"))
        self.assertEqual(data["intent"], "polytechnic_diploma")


if __name__ == "__main__":
    unittest.main()
