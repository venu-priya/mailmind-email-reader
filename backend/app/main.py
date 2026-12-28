"""MailMind FastAPI entrypoint with lifespan demo seeding and CORS."""

from __future__ import annotations

from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .db import get_conn, init_db, utc_now_iso
from .demo_ai_fallback import DEMO_ACTIONS
from .demo_data import DEMO_EMAILS
from .gmail_service import OAUTH_REDIRECT_URI
from .routers import actions, ai, auth, chat, emails
from .schemas import HealthResponse
from .security import content_hash, html_to_plain_text, sanitize_email_html

logger = logging.getLogger("mailmind.startup")


def seed_demo_data() -> None:
    """Idempotently seed 25 demo emails and pre-extracted Action Board items."""
    with get_conn() as conn:
        existing_count = conn.execute(
            "SELECT COUNT(*) AS cnt FROM emails WHERE source = 'demo'"
        ).fetchone()["cnt"]
        if existing_count == 0:
            for item in DEMO_EMAILS:
                safe_html = sanitize_email_html(item["body_html"])
                plain_text = html_to_plain_text(safe_html)
                c_hash = content_hash(item["subject"], item["sender_email"], plain_text)
                conn.execute(
                    """
                    INSERT OR IGNORE INTO emails (
                        id, thread_id, source, category, sender_name, sender_email,
                        recipient_email, reply_to, spf_status, subject, received_at,
                        snippet, body_html_safe, body_text, is_read, is_starred,
                        has_attachments, content_hash
                    ) VALUES (?, ?, 'demo', ?, ?, ?, 'you@mailmind.demo', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        item["id"],
                        item["thread_id"],
                        item["category"],
                        item["sender_name"],
                        item["sender_email"],
                        item.get("reply_to"),
                        item.get("spf_status", "pass"),
                        item["subject"],
                        item["received_at"],
                        item["snippet"],
                        safe_html,
                        plain_text,
                        1 if item.get("is_read") else 0,
                        1 if item.get("is_starred") else 0,
                        1 if item.get("has_attachments") else 0,
                        c_hash,
                    ),
                )

        existing_actions = conn.execute("SELECT COUNT(*) AS cnt FROM action_items").fetchone()["cnt"]
        if existing_actions == 0:
            now = utc_now_iso()
            for act in DEMO_ACTIONS:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO action_items (
                        id, email_id, kind, title, due_date, due_label,
                        priority, status, source_quote, notes, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        act["id"],
                        act["email_id"],
                        act["kind"],
                        act["title"],
                        act.get("due_date"),
                        act.get("due_label"),
                        act.get("priority", "medium"),
                        act.get("status", "todo"),
                        act.get("source_quote"),
                        act.get("notes"),
                        now,
                    ),
                )


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    seed_demo_data()
    s = get_settings()
    match_info = s.check_credentials_json_match()
    # Safe boolean-only diagnostics (never logs any secret value)
    print(
        "[MailMind OAuth Check] "
        f"env_oauth_configured={s.google_oauth_configured} | "
        f"credentials_json_exists={match_info['credentials_file_exists']} | "
        f"credentials_type={match_info['credentials_type']} | "
        f"client_id_match={match_info['client_id_match']} | "
        f"client_secret_match={match_info['client_secret_match']} | "
        f"redirect_uri={OAUTH_REDIRECT_URI} | "
        f"redirect_uri_in_credentials={match_info['redirect_uri_in_credentials']} | "
        f"gemini_configured={s.gemini_configured}"
    )
    yield


settings = get_settings()
app = FastAPI(
    title="MailMind API",
    description="Smart, safe, readable email reader backend powered by FastAPI, SQLite & Gemini.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(emails.router)
app.include_router(ai.router)
app.include_router(actions.router)
app.include_router(chat.router)
app.include_router(auth.auth_router)
app.include_router(auth.router)


@app.get("/api/health", response_model=HealthResponse)
def health_check():
    with get_conn() as conn:
        emails_count = conn.execute("SELECT COUNT(*) AS cnt FROM emails").fetchone()["cnt"]
        actions_count = conn.execute("SELECT COUNT(*) AS cnt FROM action_items").fetchone()["cnt"]
    return HealthResponse(
        status="ok",
        emails_count=emails_count,
        actions_count=actions_count,
        gemini_configured=settings.gemini_configured,
        google_oauth_configured=settings.google_oauth_configured,
        fallback_mode=not settings.gemini_configured,
    )

