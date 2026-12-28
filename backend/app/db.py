"""SQLite database initialization, connection helper, and cache utilities."""

from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional

from .config import get_settings


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_db_path() -> Path:
    settings = get_settings()
    path = Path(settings.database_path)
    if not path.is_absolute():
        path = Path(__file__).resolve().parent.parent / path
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(str(get_db_path()), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS emails (
    id TEXT PRIMARY KEY,
    thread_id TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'demo',
    category TEXT NOT NULL DEFAULT 'General',
    sender_name TEXT NOT NULL,
    sender_email TEXT NOT NULL,
    recipient_email TEXT NOT NULL DEFAULT 'you@mailmind.demo',
    reply_to TEXT,
    spf_status TEXT,
    subject TEXT NOT NULL,
    received_at TEXT NOT NULL,
    snippet TEXT NOT NULL,
    body_html_safe TEXT NOT NULL,
    body_text TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    is_starred INTEGER NOT NULL DEFAULT 0,
    has_attachments INTEGER NOT NULL DEFAULT 0,
    content_hash TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_emails_source_date ON emails(source, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_emails_thread ON emails(thread_id);

CREATE TABLE IF NOT EXISTS ai_cache (
    cache_key TEXT PRIMARY KEY,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    task_type TEXT NOT NULL,
    variant TEXT NOT NULL DEFAULT '',
    content_hash TEXT NOT NULL,
    prompt_version TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    provider TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS action_items (
    id TEXT PRIMARY KEY,
    email_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    due_date TEXT,
    due_label TEXT,
    priority TEXT NOT NULL DEFAULT 'medium',
    status TEXT NOT NULL DEFAULT 'todo',
    source_quote TEXT,
    notes TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (email_id) REFERENCES emails(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_actions_status ON action_items(status, due_date);
CREATE INDEX IF NOT EXISTS idx_actions_email ON action_items(email_id);

CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL DEFAULT 'demo',
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    citations_json TEXT NOT NULL DEFAULT '[]',
    provider TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS oauth_tokens (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    email_address TEXT,
    token_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
"""


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(SCHEMA_SQL)


def make_cache_key(
    target_type: str,
    target_id: str,
    task_type: str,
    content_hash_val: str,
    prompt_version: str,
    variant: str = "",
) -> str:
    return f"{target_type}:{target_id}:{task_type}:{variant}:{content_hash_val}:{prompt_version}"


def get_cached_ai(cache_key: str) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT payload_json, provider FROM ai_cache WHERE cache_key = ?",
            (cache_key,),
        ).fetchone()
        if not row:
            return None
        try:
            payload = json.loads(row["payload_json"])
            return {"payload": payload, "provider": row["provider"]}
        except json.JSONDecodeError:
            return None


def set_cached_ai(
    *,
    cache_key: str,
    target_type: str,
    target_id: str,
    task_type: str,
    variant: str,
    content_hash_val: str,
    prompt_version: str,
    payload: Dict[str, Any],
    provider: str,
) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO ai_cache (
                cache_key, target_type, target_id, task_type, variant,
                content_hash, prompt_version, payload_json, provider, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(cache_key) DO UPDATE SET
                payload_json = excluded.payload_json,
                provider = excluded.provider,
                created_at = excluded.created_at
            """,
            (
                cache_key,
                target_type,
                target_id,
                task_type,
                variant,
                content_hash_val,
                prompt_version,
                json.dumps(payload, ensure_ascii=False),
                provider,
                utc_now_iso(),
            ),
        )


def list_emails_raw(source: str = "demo") -> List[sqlite3.Row]:
    with get_conn() as conn:
        return conn.execute(
            "SELECT * FROM emails WHERE source = ? ORDER BY received_at DESC",
            (source,),
        ).fetchall()


def get_email_raw(email_id: str) -> Optional[sqlite3.Row]:
    with get_conn() as conn:
        return conn.execute("SELECT * FROM emails WHERE id = ?", (email_id,)).fetchone()


def get_thread_emails_raw(thread_id: str) -> List[sqlite3.Row]:
    with get_conn() as conn:
        return conn.execute(
            "SELECT * FROM emails WHERE thread_id = ? ORDER BY received_at ASC",
            (thread_id,),
        ).fetchall()

