"""Google Web OAuth 2.0 (gmail.readonly only), single-use code guard, and Gmail fetch.

Security & Reliability notes:
- Confidential Web client using GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET from backend/.env.
- PKCE intentionally removed so backend reloads cannot drop code_verifier and cause invalid_grant.
- Exact redirect_uri: http://localhost:8000/auth/callback (no trailing slash, no https, no 127.0.0.1).
- In-memory lock + hashed used-code set prevents duplicate token exchange on refresh/retries.
- Never prints or logs secrets, raw authorization codes, or tokens.
"""

from __future__ import annotations

import base64
import email.utils
import hashlib
import hmac
import json
import logging
import os
import secrets
import threading
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from urllib.parse import urlencode

import httpx

from .config import get_settings
from .db import get_conn, utc_now_iso
from .security import content_hash, html_to_plain_text, sanitize_email_html

logger = logging.getLogger("uvicorn.error")

# Strictly read-only Gmail scope. No send, delete, or modify permissions.
GMAIL_READONLY_SCOPE = ["https://www.googleapis.com/auth/gmail.readonly"]
# Single exact redirect URI shared by auth URL AND token exchange.
OAUTH_REDIRECT_URI = "http://localhost:8000/auth/callback"
GOOGLE_AUTH_URI = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URI = "https://oauth2.googleapis.com/token"

# Thread-safe single-use guard storing ONLY SHA-256 hashes of authorization codes (TTL 15 min).
_used_codes_lock = threading.Lock()
_used_code_hashes: Dict[str, float] = {}
_USED_CODE_TTL_SECONDS = 900.0

# Track last redirect_uri used when generating auth URL (safe to log, no secrets).
_last_auth_redirect_uri: str = OAUTH_REDIRECT_URI

# In-memory timestamp so consecutive UI filter requests don't re-hit Gmail constantly
_last_gmail_sync_ts: float = 0.0
_GMAIL_SYNC_TTL_SECONDS = 45.0

try:
    from google.auth.transport.requests import Request as GoogleAuthRequest  # type: ignore
    from google.oauth2.credentials import Credentials  # type: ignore
    from googleapiclient.discovery import build  # type: ignore

    HAS_GOOGLE_LIBS = True
except ImportError:
    GoogleAuthRequest = None  # type: ignore
    Credentials = None  # type: ignore
    build = None  # type: ignore
    HAS_GOOGLE_LIBS = False


class OAuthTokenExchangeError(RuntimeError):
    """Structured, secret-free OAuth token exchange failure."""

    def __init__(
        self,
        *,
        status_code: Optional[int],
        error: str,
        error_description: str,
        auth_redirect_uri: str,
        token_redirect_uri: str,
    ) -> None:
        self.status_code = status_code
        self.error = error
        self.error_description = error_description
        self.auth_redirect_uri = auth_redirect_uri
        self.token_redirect_uri = token_redirect_uri
        super().__init__(f"{error}: {error_description}")


def _effective_redirect_uri() -> str:
    raw = (
        os.getenv("GOOGLE_REDIRECT_URI")
        or get_settings().google_redirect_uri
        or OAUTH_REDIRECT_URI
    )
    cleaned = raw.strip()
    if len(cleaned) >= 2 and cleaned[0] == cleaned[-1] and cleaned[0] in ('"', "'"):
        cleaned = cleaned[1:-1].strip()
    return cleaned.rstrip("/") or OAUTH_REDIRECT_URI


def _hash_code(code: str) -> str:
    return hashlib.sha256(code.encode("utf-8")).hexdigest()


def claim_authorization_code(code: str) -> bool:
    """Atomically claim an authorization code hash for exactly ONE exchange attempt.

    Returns True on first claim, False if this code was already attempted.
    """
    code_digest = _hash_code(code)
    now = time.monotonic()
    with _used_codes_lock:
        expired = [k for k, exp in _used_code_hashes.items() if exp < now]
        for k in expired:
            _used_code_hashes.pop(k, None)
        if code_digest in _used_code_hashes:
            return False
        _used_code_hashes[code_digest] = now + _USED_CODE_TTL_SECONDS
        return True


def create_signed_state() -> str:
    """Create an HMAC-signed CSRF state token using SESSION_SECRET."""
    settings = get_settings()
    nonce = secrets.token_urlsafe(24)
    sig = hmac.new(
        settings.session_secret.encode("utf-8"),
        nonce.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return f"{nonce}.{sig}"


def verify_signed_state(state: str, expected_cookie_state: Optional[str]) -> bool:
    """Verify OAuth callback state matches the signed cookie and HMAC signature."""
    if not state:
        return False
    if expected_cookie_state and not hmac.compare_digest(state, expected_cookie_state):
        return False
    if "." not in state:
        return False
    nonce, sig = state.rsplit(".", 1)
    settings = get_settings()
    expected_sig = hmac.new(
        settings.session_secret.encode("utf-8"),
        nonce.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(sig, expected_sig)


def _write_token_file(data: Dict[str, Any]) -> None:
    """Persist OAuth tokens exclusively on the backend filesystem (gitignored)."""
    token_path = get_settings().token_file_path
    token_path.parent.mkdir(parents=True, exist_ok=True)
    with open(token_path, "w", encoding="utf-8") as fh:
        json.dump(data, fh)
    try:
        os.chmod(token_path, 0o600)
    except OSError:
        pass


def _read_token_file() -> Optional[Dict[str, Any]]:
    token_path = get_settings().token_file_path
    if not token_path.exists():
        return None
    try:
        with open(token_path, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, dict) and data.get("token"):
            return data
        return None
    except (OSError, json.JSONDecodeError):
        return None


def _delete_token_file() -> None:
    token_path = get_settings().token_file_path
    try:
        if token_path.exists():
            token_path.unlink()
    except OSError:
        logger.warning("Failed to remove local token file.")


def get_saved_oauth_state() -> Dict[str, Any]:
    """Return backend-only login state (never send token_data to frontend)."""
    token_data = _read_token_file()
    if token_data:
        return {
            "connected": True,
            "email_address": token_data.get("email_address"),
            "token_data": token_data,
        }

    with get_conn() as conn:
        row = conn.execute(
            "SELECT email_address, token_json FROM oauth_tokens WHERE id = 1"
        ).fetchone()
    if not row:
        return {"connected": False, "email_address": None, "token_data": None}
    try:
        parsed = json.loads(row["token_json"])
        if isinstance(parsed, dict):
            parsed.setdefault("email_address", row["email_address"])
            _write_token_file(parsed)
            return {
                "connected": True,
                "email_address": row["email_address"],
                "token_data": parsed,
            }
    except json.JSONDecodeError:
        pass
    return {"connected": False, "email_address": None, "token_data": None}


def is_gmail_logged_in() -> bool:
    return bool(get_saved_oauth_state()["connected"])


def clear_oauth_tokens() -> None:
    """Remove local token file, SQLite token record, and cached Gmail emails."""
    global _last_gmail_sync_ts
    _last_gmail_sync_ts = 0.0
    _delete_token_file()
    with get_conn() as conn:
        conn.execute("DELETE FROM oauth_tokens WHERE id = 1")
        conn.execute("DELETE FROM emails WHERE source = 'gmail'")


def build_authorization_url(state: str) -> Optional[str]:
    """Build Google OAuth 2.0 Web consent URL (no PKCE, exact redirect URI, forced consent)."""
    global _last_auth_redirect_uri
    settings = get_settings()
    if not settings.google_oauth_configured or not HAS_GOOGLE_LIBS:
        return None

    redirect_uri = _effective_redirect_uri()
    _last_auth_redirect_uri = redirect_uri

    params = {
        "client_id": settings.google_client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": " ".join(GMAIL_READONLY_SCOPE),
        "access_type": "offline",
        "prompt": "consent",
        "state": state,
    }
    return f"{GOOGLE_AUTH_URI}?{urlencode(params)}"


def _load_valid_credentials() -> Any:
    """Load credentials from backend/token.json and silently refresh if expired."""
    if not HAS_GOOGLE_LIBS:
        raise RuntimeError("Google API client libraries are not installed.")

    saved = get_saved_oauth_state()
    token_data = saved.get("token_data")
    if not saved["connected"] or not token_data:
        raise PermissionError("Not logged in to Gmail.")

    settings = get_settings()
    info = {
        "token": token_data.get("token"),
        "refresh_token": token_data.get("refresh_token"),
        "token_uri": token_data.get("token_uri") or GOOGLE_TOKEN_URI,
        "client_id": settings.google_client_id or token_data.get("client_id"),
        "client_secret": settings.google_client_secret or token_data.get("client_secret"),
        "scopes": GMAIL_READONLY_SCOPE,
    }
    creds = Credentials.from_authorized_user_info(info, GMAIL_READONLY_SCOPE)

    if creds.expired and creds.refresh_token:
        try:
            creds.refresh(GoogleAuthRequest())
        except Exception:
            # Clear stale/revoked token so user gets a clean fresh login.
            clear_oauth_tokens()
            raise PermissionError("Gmail refresh token expired or revoked. Please reconnect.")
        updated = {
            "token": creds.token,
            "refresh_token": creds.refresh_token,
            "token_uri": creds.token_uri or GOOGLE_TOKEN_URI,
            "scopes": GMAIL_READONLY_SCOPE,
            "email_address": saved.get("email_address"),
            "updated_at": utc_now_iso(),
        }
        _write_token_file(updated)
        with get_conn() as conn:
            conn.execute(
                """
                INSERT INTO oauth_tokens (id, email_address, token_json, updated_at)
                VALUES (1, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    email_address = excluded.email_address,
                    token_json = excluded.token_json,
                    updated_at = excluded.updated_at
                """,
                (saved.get("email_address"), json.dumps(updated), utc_now_iso()),
            )
    return creds


def exchange_code_and_store(code: str) -> str:
    """Exchange authorization code once with Google's token endpoint (no PKCE, exact redirect URI).

    Raises OAuthTokenExchangeError with ONLY safe diagnostic fields.
    """
    settings = get_settings()
    token_redirect_uri = _effective_redirect_uri()
    auth_redirect_uri = _last_auth_redirect_uri

    if not settings.google_oauth_configured or not HAS_GOOGLE_LIBS:
        raise OAuthTokenExchangeError(
            status_code=503,
            error="oauth_not_configured",
            error_description="Missing GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET or google-auth libraries.",
            auth_redirect_uri=auth_redirect_uri,
            token_redirect_uri=token_redirect_uri,
        )

    form_data: Dict[str, str] = {
        "code": code,
        "client_id": settings.google_client_id,
        "client_secret": settings.google_client_secret,
        "redirect_uri": token_redirect_uri,
        "grant_type": "authorization_code",
    }

    try:
        resp = httpx.post(GOOGLE_TOKEN_URI, data=form_data, timeout=20.0)
    except httpx.HTTPError as exc:
        raise OAuthTokenExchangeError(
            status_code=None,
            error="network_error",
            error_description=f"{type(exc).__name__} while contacting Google token endpoint.",
            auth_redirect_uri=auth_redirect_uri,
            token_redirect_uri=token_redirect_uri,
        ) from exc

    if resp.status_code != 200:
        err_name = "token_exchange_error"
        err_desc = "Google rejected the token exchange request."
        try:
            body = resp.json()
            if isinstance(body, dict):
                err_name = str(body.get("error") or err_name)
                err_desc = str(body.get("error_description") or err_desc)
        except ValueError:
            err_desc = f"Non-JSON response (HTTP {resp.status_code})."

        if err_name == "invalid_grant":
            clear_oauth_tokens()

        raise OAuthTokenExchangeError(
            status_code=resp.status_code,
            error=err_name,
            error_description=err_desc,
            auth_redirect_uri=auth_redirect_uri,
            token_redirect_uri=token_redirect_uri,
        )

    token_payload = resp.json()
    access_token = token_payload.get("access_token")
    refresh_token = token_payload.get("refresh_token")
    granted_scope = str(token_payload.get("scope") or "")
    if not access_token:
        raise OAuthTokenExchangeError(
            status_code=resp.status_code,
            error="missing_access_token",
            error_description="Google response did not include an access_token.",
            auth_redirect_uri=auth_redirect_uri,
            token_redirect_uri=token_redirect_uri,
        )

    creds = Credentials(
        token=access_token,
        refresh_token=refresh_token,
        token_uri=GOOGLE_TOKEN_URI,
        client_id=settings.google_client_id,
        client_secret=settings.google_client_secret,
        scopes=GMAIL_READONLY_SCOPE,
    )

    service = build("gmail", "v1", credentials=creds)
    profile = service.users().getProfile(userId="me").execute()
    email_address = profile.get("emailAddress") or "connected-gmail-user"

    # Store only tokens + user email locally in backend/token.json (never client_secret).
    token_data = {
        "token": access_token,
        "refresh_token": refresh_token,
        "token_uri": GOOGLE_TOKEN_URI,
        "scopes": granted_scope.split() if granted_scope else list(GMAIL_READONLY_SCOPE),
        "email_address": email_address,
        "updated_at": utc_now_iso(),
    }
    _write_token_file(token_data)

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO oauth_tokens (id, email_address, token_json, updated_at)
            VALUES (1, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                email_address = excluded.email_address,
                token_json = excluded.token_json,
                updated_at = excluded.updated_at
            """,
            (email_address, json.dumps(token_data), utc_now_iso()),
        )
    return email_address


def _decode_b64url(data: str) -> str:
    if not data:
        return ""
    padded = data + "=" * ((4 - len(data) % 4) % 4)
    return base64.urlsafe_b64decode(padded.encode("utf-8")).decode("utf-8", errors="replace")


def _extract_body_parts(payload: Dict[str, Any]) -> tuple[str, str, bool]:
    html_body = ""
    text_body = ""
    has_attachments = False

    def walk(part: Dict[str, Any]) -> None:
        nonlocal html_body, text_body, has_attachments
        filename = part.get("filename") or ""
        mime = (part.get("mimeType") or "").lower()
        if filename:
            has_attachments = True
        body_data = (part.get("body") or {}).get("data")
        if mime == "text/html" and body_data and not html_body:
            html_body = _decode_b64url(body_data)
        elif mime == "text/plain" and body_data and not text_body:
            text_body = _decode_b64url(body_data)
        for sub in part.get("parts") or []:
            walk(sub)

    walk(payload)
    return html_body, text_body, has_attachments


def sync_gmail_messages(max_results: int = 30, force: bool = False) -> int:
    """Fetch latest inbox messages using read-only Gmail access and sanitize into SQLite."""
    global _last_gmail_sync_ts

    if not force and _last_gmail_sync_ts > 0:
        if (time.monotonic() - _last_gmail_sync_ts) < _GMAIL_SYNC_TTL_SECONDS:
            with get_conn() as conn:
                cached_cnt = conn.execute(
                    "SELECT COUNT(*) AS cnt FROM emails WHERE source = 'gmail'"
                ).fetchone()["cnt"]
            if cached_cnt > 0:
                return int(cached_cnt)

    creds = _load_valid_credentials()
    saved = get_saved_oauth_state()
    service = build("gmail", "v1", credentials=creds)

    res = (
        service.users()
        .messages()
        .list(userId="me", maxResults=max_results, labelIds=["INBOX"])
        .execute()
    )
    msg_refs: List[Dict[str, str]] = res.get("messages") or []
    synced = 0

    with get_conn() as conn:
        for ref in msg_refs:
            raw_msg = (
                service.users().messages().get(userId="me", id=ref["id"], format="full").execute()
            )
            payload = raw_msg.get("payload") or {}
            headers = {
                h["name"].lower(): h["value"]
                for h in (payload.get("headers") or [])
                if "name" in h
            }

            from_header = headers.get("from", "Unknown Sender")
            sender_name, sender_email = email.utils.parseaddr(from_header)
            sender_name = sender_name or sender_email or "Unknown Sender"
            sender_email = sender_email or "unknown@example.com"
            subject = headers.get("subject", "(No Subject)")
            reply_to = headers.get("reply-to")
            auth_results = headers.get("authentication-results", "").lower()
            spf_status = (
                "pass"
                if "spf=pass" in auth_results
                else ("fail" if "spf=fail" in auth_results else "unknown")
            )

            raw_date = headers.get("date")
            try:
                dt = (
                    email.utils.parsedate_to_datetime(raw_date)
                    if raw_date
                    else datetime.now(timezone.utc)
                )
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=timezone.utc)
                received_at = dt.isoformat()
            except Exception:
                received_at = utc_now_iso()

            raw_html, raw_text, has_attachments = _extract_body_parts(payload)
            if raw_html:
                body_html_safe = sanitize_email_html(raw_html)
                body_text = raw_text.strip() or html_to_plain_text(body_html_safe)
            else:
                safe_text = raw_text or raw_msg.get("snippet", "")
                body_html_safe = sanitize_email_html(
                    "".join(f"<p>{line}</p>" for line in safe_text.splitlines() if line.strip())
                )
                body_text = safe_text

            msg_id = f"gmail-{raw_msg['id']}"
            thread_id = f"gmail-th-{raw_msg.get('threadId', raw_msg['id'])}"
            label_ids = set(raw_msg.get("labelIds") or [])
            is_read = 0 if "UNREAD" in label_ids else 1
            is_starred = 1 if "STARRED" in label_ids else 0
            snippet = raw_msg.get("snippet") or body_text[:160]
            c_hash = content_hash(subject, sender_email, body_text)

            conn.execute(
                """
                INSERT INTO emails (
                    id, thread_id, source, category, sender_name, sender_email,
                    recipient_email, reply_to, spf_status, subject, received_at,
                    snippet, body_html_safe, body_text, is_read, is_starred,
                    has_attachments, content_hash
                ) VALUES (?, ?, 'gmail', 'Inbox', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    is_read = excluded.is_read,
                    is_starred = excluded.is_starred,
                    snippet = excluded.snippet,
                    body_html_safe = excluded.body_html_safe,
                    body_text = excluded.body_text,
                    content_hash = excluded.content_hash
                """,
                (
                    msg_id,
                    thread_id,
                    sender_name,
                    sender_email,
                    saved.get("email_address") or "me",
                    reply_to,
                    spf_status,
                    subject,
                    received_at,
                    snippet,
                    body_html_safe,
                    body_text,
                    is_read,
                    is_starred,
                    1 if has_attachments else 0,
                    c_hash,
                ),
            )
            synced += 1

    _last_gmail_sync_ts = time.monotonic()
    return synced
