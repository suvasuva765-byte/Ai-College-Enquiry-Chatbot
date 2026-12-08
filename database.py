"""SQLite database helper for chat logs, feedback, unanswered queries, and admission enquiries."""

from __future__ import annotations

from contextlib import contextmanager
import os
import sqlite3
import tempfile
from pathlib import Path
from typing import Any, Iterator

BASE_DIR = Path(__file__).resolve().parent


def resolve_default_db_path() -> Path:
    """Use DATABASE_PATH if set, else /tmp on read-only/Vercel hosts, else local project file."""
    if os.environ.get("DATABASE_PATH"):
        return Path(os.environ["DATABASE_PATH"])
    if os.environ.get("VERCEL") or os.environ.get("VERCEL_ENV") or not os.access(BASE_DIR, os.W_OK):
        return Path(tempfile.gettempdir()) / "college_chatbot.db"
    return BASE_DIR / "college_chatbot.db"


DEFAULT_DB_PATH = resolve_default_db_path()


class ChatbotDatabase:
    """Thread-safe lightweight SQLite wrapper for the college enquiry chatbot."""

    def __init__(self, db_path: Path | str | None = None) -> None:
        self.db_path = Path(db_path) if db_path else resolve_default_db_path()
        self._init_schema()

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS chat_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    session_id TEXT NOT NULL,
                    user_message TEXT NOT NULL,
                    predicted_intent TEXT NOT NULL,
                    confidence REAL NOT NULL,
                    bot_response TEXT NOT NULL,
                    is_fallback INTEGER NOT NULL DEFAULT 0,
                    feedback INTEGER DEFAULT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );

                CREATE TABLE IF NOT EXISTS enquiries (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    full_name TEXT NOT NULL,
                    email TEXT NOT NULL,
                    phone TEXT NOT NULL,
                    course TEXT NOT NULL,
                    message TEXT DEFAULT '',
                    status TEXT NOT NULL DEFAULT 'New',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
                """
            )

    def log_chat(
        self,
        session_id: str,
        user_message: str,
        predicted_intent: str,
        confidence: float,
        bot_response: str,
        is_fallback: bool = False,
    ) -> int:
        with self._connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO chat_logs (session_id, user_message, predicted_intent, confidence, bot_response, is_fallback)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (session_id, user_message, predicted_intent, confidence, bot_response, int(is_fallback)),
            )
            return int(cur.lastrowid)

    def record_feedback(self, chat_id: int, rating: int) -> bool:
        """Record thumbs up (1) or thumbs down (-1) for a logged bot message."""
        if rating not in (-1, 1):
            raise ValueError("rating must be 1 or -1")
        with self._connect() as conn:
            cur = conn.execute(
                "UPDATE chat_logs SET feedback = ? WHERE id = ?",
                (rating, chat_id),
            )
            return cur.rowcount > 0

    def create_enquiry(
        self,
        full_name: str,
        email: str,
        phone: str,
        course: str,
        message: str = "",
    ) -> int:
        with self._connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO enquiries (full_name, email, phone, course, message)
                VALUES (?, ?, ?, ?, ?)
                """,
                (full_name.strip(), email.strip(), phone.strip(), course.strip(), message.strip()),
            )
            return int(cur.lastrowid)

    def update_enquiry_status(self, enquiry_id: int, status: str) -> bool:
        allowed = {"New", "Contacted", "Admitted", "Closed"}
        if status not in allowed:
            raise ValueError(f"status must be one of {sorted(allowed)}")
        with self._connect() as conn:
            cur = conn.execute(
                "UPDATE enquiries SET status = ? WHERE id = ?",
                (status, enquiry_id),
            )
            return cur.rowcount > 0

    def get_analytics(self) -> dict[str, Any]:
        with self._connect() as conn:
            total_chats = conn.execute("SELECT COUNT(*) FROM chat_logs").fetchone()[0]
            fallback_count = conn.execute(
                "SELECT COUNT(*) FROM chat_logs WHERE is_fallback = 1"
            ).fetchone()[0]
            avg_conf_row = conn.execute(
                "SELECT COALESCE(AVG(confidence), 0.0) FROM chat_logs"
            ).fetchone()[0]
            likes = conn.execute(
                "SELECT COUNT(*) FROM chat_logs WHERE feedback = 1"
            ).fetchone()[0]
            dislikes = conn.execute(
                "SELECT COUNT(*) FROM chat_logs WHERE feedback = -1"
            ).fetchone()[0]
            total_enquiries = conn.execute("SELECT COUNT(*) FROM enquiries").fetchone()[0]

            intent_rows = conn.execute(
                """
                SELECT predicted_intent, COUNT(*) AS count
                FROM chat_logs
                GROUP BY predicted_intent
                ORDER BY count DESC
                LIMIT 10
                """
            ).fetchall()

            unanswered_rows = conn.execute(
                """
                SELECT id, user_message, confidence, created_at
                FROM chat_logs
                WHERE is_fallback = 1
                ORDER BY id DESC
                LIMIT 15
                """
            ).fetchall()

            recent_chats = conn.execute(
                """
                SELECT id, user_message, predicted_intent, confidence, feedback, created_at
                FROM chat_logs
                ORDER BY id DESC
                LIMIT 20
                """
            ).fetchall()

            enquiries = conn.execute(
                """
                SELECT id, full_name, email, phone, course, message, status, created_at
                FROM enquiries
                ORDER BY id DESC
                LIMIT 30
                """
            ).fetchall()

        total_rated = likes + dislikes
        satisfaction = round((likes / total_rated) * 100, 1) if total_rated > 0 else None

        return {
            "summary": {
                "total_chats": total_chats,
                "fallback_count": fallback_count,
                "avg_confidence": round(float(avg_conf_row) * 100, 1),
                "likes": likes,
                "dislikes": dislikes,
                "satisfaction_rate": satisfaction,
                "total_enquiries": total_enquiries,
            },
            "intent_distribution": [dict(row) for row in intent_rows],
            "unanswered_queries": [dict(row) for row in unanswered_rows],
            "recent_chats": [dict(row) for row in recent_chats],
            "enquiries": [dict(row) for row in enquiries],
        }
