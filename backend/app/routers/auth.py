"""Google Web OAuth 2.0 routes (gmail.readonly only).

Required routes:
  GET  /auth/google    -> start login (302 redirect to Google consent screen)
  GET  /auth/callback  -> handle OAuth callback ONCE per code, redirect to FRONTEND_URL
  GET  /auth/me        -> check login status (never returns tokens or secrets)
  POST /auth/logout    -> disconnect Gmail and delete local tokens
"""

from __future__ import annotations

import logging
from typing import Optional
from urllib.parse import quote

from fastapi import APIRouter, Cookie, HTTPException, Query
from fastapi.responses import RedirectResponse

from ..config import get_settings
from ..db import utc_now_iso
from ..gmail_service import (
    GMAIL_READONLY_SCOPE,
    HAS_GOOGLE_LIBS,
    OAUTH_REDIRECT_URI,
    OAuthTokenExchangeError,
    build_authorization_url,
    claim_authorization_code,
    clear_oauth_tokens,
    create_signed_state,
    exchange_code_and_store,
    get_saved_oauth_state,
    is_gmail_logged_in,
    sync_gmail_messages,
    verify_signed_state,
)
from ..schemas import AuthStatusResponse

logger = logging.getLogger("uvicorn.error")

STATE_COOKIE_NAME = "mailmind_oauth_state"

auth_router = APIRouter(prefix="/auth", tags=["auth"])
router = APIRouter(prefix="/api/auth", tags=["auth-legacy"])


def _build_me_payload() -> dict:
    settings = get_settings()
    saved = get_saved_oauth_state()
    hint = None
    if not settings.google_oauth_configured:
        hint = (
            "Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to backend/.env to enable "
            "Gmail read-only login. Demo Mode works fully without login."
        )
    elif not HAS_GOOGLE_LIBS:
        hint = "Install google-auth-oauthlib and google-api-python-client from backend/requirements.txt."

    connected = bool(saved["connected"])
    return {
        "logged_in": connected,
        "gmail_connected": connected,
        "email": saved.get("email_address"),
        "connected_email": saved.get("email_address"),
        "google_oauth_configured": settings.google_oauth_configured and HAS_GOOGLE_LIBS,
        "scope": GMAIL_READONLY_SCOPE[0],
        "gemini_configured": settings.gemini_configured,
        "gemini_model": settings.gemini_model,
        "force_demo_fallback": settings.force_demo_fallback,
        "setup_hint": hint,
    }


@auth_router.get("/google")
def start_google_login():
    """Start Google Web OAuth flow (exact redirect URI, forced consent, no PKCE)."""
    state = create_signed_state()
    url = build_authorization_url(state=state)
    if not url:
        raise HTTPException(
            status_code=503,
            detail=(
                "Google OAuth is not configured yet or required Google libraries are missing. "
                "Check GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env."
            ),
        )
    logger.info(
        "[OAuth Start] timestamp=%s | auth_redirect_uri=%s",
        utc_now_iso(),
        OAUTH_REDIRECT_URI,
    )
    response = RedirectResponse(url=url, status_code=302)
    response.set_cookie(
        key=STATE_COOKIE_NAME,
        value=state,
        httponly=True,
        samesite="lax",
        secure=False,
        path="/",
        max_age=600,
    )
    return response


@auth_router.get("/callback")
def handle_google_callback(
    code: Optional[str] = Query(None),
    state: Optional[str] = Query(None),
    error: Optional[str] = Query(None),
    error_description: Optional[str] = Query(None),
    oauth_state_cookie: Optional[str] = Cookie(None, alias=STATE_COOKIE_NAME),
):
    """Handle Google OAuth callback EXACTLY ONCE per code; safe logging only."""
    settings = get_settings()
    frontend_base = settings.frontend_url.rstrip("/")

    if error:
        logger.error(
            "[OAuth Callback Error] timestamp=%s | error=%s | error_description=%s | auth_redirect_uri=%s | token_redirect_uri=%s",
            utc_now_iso(),
            error,
            error_description or "(none)",
            OAUTH_REDIRECT_URI,
            OAUTH_REDIRECT_URI,
        )
        resp = RedirectResponse(
            url=f"{frontend_base}/?gmail=error&reason={quote(error[:80])}",
            status_code=302,
        )
        resp.delete_cookie(STATE_COOKIE_NAME, path="/")
        return resp

    if not code:
        logger.error(
            "[OAuth Callback Error] timestamp=%s | error=missing_code | error_description=No authorization code returned | auth_redirect_uri=%s | token_redirect_uri=%s",
            utc_now_iso(),
            OAUTH_REDIRECT_URI,
            OAUTH_REDIRECT_URI,
        )
        resp = RedirectResponse(
            url=f"{frontend_base}/?gmail=error&reason=missing_code",
            status_code=302,
        )
        resp.delete_cookie(STATE_COOKIE_NAME, path="/")
        return resp

    # Guard against duplicate exchange (browser refresh, double click, React retry, etc.)
    if not claim_authorization_code(code):
        logger.warning(
            "[OAuth Duplicate Ignored] timestamp=%s | error=duplicate_code | error_description=Ignored repeat callback for already-used code | auth_redirect_uri=%s | token_redirect_uri=%s",
            utc_now_iso(),
            OAUTH_REDIRECT_URI,
            OAUTH_REDIRECT_URI,
        )
        target = f"{frontend_base}/?gmail=connected" if is_gmail_logged_in() else f"{frontend_base}/"
        resp = RedirectResponse(url=target, status_code=302)
        resp.delete_cookie(STATE_COOKIE_NAME, path="/")
        return resp

    if not verify_signed_state(state or "", oauth_state_cookie):
        logger.error(
            "[OAuth Callback Error] timestamp=%s | error=invalid_state | error_description=OAuth state cookie mismatch — start fresh at http://localhost:8000/auth/google | auth_redirect_uri=%s | token_redirect_uri=%s",
            utc_now_iso(),
            OAUTH_REDIRECT_URI,
            OAUTH_REDIRECT_URI,
        )
        resp = RedirectResponse(
            url=f"{frontend_base}/?gmail=error&reason=invalid_state",
            status_code=302,
        )
        resp.delete_cookie(STATE_COOKIE_NAME, path="/")
        return resp

    try:
        exchange_code_and_store(code)
        try:
            sync_gmail_messages(max_results=30, force=True)
        except Exception as sync_exc:
            logger.warning(
                "[OAuth Post-Login Sync Warning] timestamp=%s | error=%s",
                utc_now_iso(),
                type(sync_exc).__name__,
            )
        resp = RedirectResponse(url=f"{frontend_base}/?gmail=connected", status_code=302)
    except OAuthTokenExchangeError as exc:
        # STRICTLY safe log: error, error_description, auth & token redirect_uri, timestamp ONLY.
        logger.error(
            "[OAuth Token Exchange Failed] timestamp=%s | error=%s | error_description=%s | auth_redirect_uri=%s | token_redirect_uri=%s",
            utc_now_iso(),
            exc.error,
            exc.error_description,
            exc.auth_redirect_uri,
            exc.token_redirect_uri,
        )
        resp = RedirectResponse(
            url=f"{frontend_base}/?gmail=error&reason={quote(exc.error[:80])}",
            status_code=302,
        )
    except Exception as exc:
        logger.error(
            "[OAuth Callback Unexpected] timestamp=%s | error=%s | error_description=Unexpected server error (no secrets logged) | auth_redirect_uri=%s | token_redirect_uri=%s",
            utc_now_iso(),
            type(exc).__name__,
            OAUTH_REDIRECT_URI,
            OAUTH_REDIRECT_URI,
        )
        resp = RedirectResponse(
            url=f"{frontend_base}/?gmail=error&reason=token_exchange_failed",
            status_code=302,
        )

    resp.delete_cookie(STATE_COOKIE_NAME, path="/")
    return resp


@auth_router.get("/me")
def get_current_user():
    """Return current login status without ever exposing tokens or client secrets."""
    return _build_me_payload()


@auth_router.post("/logout")
def logout_user():
    """Disconnect Gmail, remove backend token file, and clear OAuth cookie."""
    clear_oauth_tokens()
    from fastapi.responses import JSONResponse

    resp = JSONResponse({"logged_in": False, "connected": False})
    resp.delete_cookie(STATE_COOKIE_NAME, path="/")
    return resp


# Legacy /api/auth/* aliases
@router.get("/status", response_model=AuthStatusResponse)
def auth_status():
    return AuthStatusResponse(
        **{k: v for k, v in _build_me_payload().items() if k in AuthStatusResponse.model_fields}
    )


@router.get("/google/login")
def google_login_url():
    state = create_signed_state()
    url = build_authorization_url(state=state)
    if not url:
        raise HTTPException(
            status_code=503,
            detail="Google OAuth is not configured yet in backend/.env.",
        )
    return {"auth_url": url}


@router.post("/google/sync")
def google_sync():
    try:
        count = sync_gmail_messages(max_results=30, force=True)
        return {"synced": count}
    except PermissionError as exc:
        raise HTTPException(status_code=401, detail=str(exc))
    except Exception:
        raise HTTPException(status_code=400, detail="Failed to sync Gmail messages.")


@router.post("/logout")
def google_logout():
    clear_oauth_tokens()
    from fastapi.responses import JSONResponse

    resp = JSONResponse({"logged_in": False, "connected": False})
    resp.delete_cookie(STATE_COOKIE_NAME, path="/")
    return resp
