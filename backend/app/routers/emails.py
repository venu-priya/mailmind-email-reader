"""Email listing, search, thread fetching, and read/star toggle routes."""

from __future__ import annotations

import logging
from collections import Counter
from typing import Dict, List, Optional

from fastapi import APIRouter, HTTPException, Query

from ..db import get_conn, get_email_raw, get_thread_emails_raw, list_emails_raw
from ..gemini_service import analyze_phishing, analyze_priority
from ..gmail_service import is_gmail_logged_in, sync_gmail_messages
from ..schemas import EmailDetail, EmailSource, EmailSummaryItem, PriorityInfo

logger = logging.getLogger("mailmind.emails")

router = APIRouter(prefix="/api/emails", tags=["emails"])


def _row_to_dict(row) -> Dict:
    return dict(row)


def _get_action_email_ids() -> set[str]:
    with get_conn() as conn:
        rows = conn.execute("SELECT DISTINCT email_id FROM action_items").fetchall()
    return {r["email_id"] for r in rows}


def _enrich_summary(row_dict: Dict, thread_counts: Counter, action_ids: set[str]) -> EmailSummaryItem:
    prio = analyze_priority(row_dict)
    phish, _, _ = analyze_phishing(row_dict)
    return EmailSummaryItem(
        id=row_dict["id"],
        thread_id=row_dict["thread_id"],
        thread_count=thread_counts.get(row_dict["thread_id"], 1),
        source=row_dict["source"],
        category=row_dict["category"],
        sender_name=row_dict["sender_name"],
        sender_email=row_dict["sender_email"],
        recipient_email=row_dict["recipient_email"],
        subject=row_dict["subject"],
        received_at=row_dict["received_at"],
        snippet=row_dict["snippet"],
        body_text=row_dict["body_text"],
        is_read=bool(row_dict["is_read"]),
        is_starred=bool(row_dict["is_starred"]),
        has_attachments=bool(row_dict["has_attachments"]),
        priority=PriorityInfo(
            label=prio["label"],
            reason=prio["reason"],
            confidence=prio.get("confidence", 0.85),
            provider=prio.get("provider", "fallback"),
        ),
        phishing_score=int(phish.get("risk_score", 0)),
        phishing_level=phish.get("risk_level", "Safe"),
        has_action_items=row_dict["id"] in action_ids,
    )


@router.get("", response_model=List[EmailSummaryItem])
def list_emails(
    source: Optional[EmailSource] = Query(None),
    priority: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    q: Optional[str] = Query(None),
    suspicious_only: bool = Query(False),
    unread_only: bool = Query(False),
    refresh: bool = Query(False),
):
    """Fetch inbox emails.

    - `?source=demo` returns the 25 Demo Mode emails without login.
    - `?source=gmail` or no `source` parameter requires Gmail login (returns 401 if logged out)
      and returns the latest 30 real inbox emails including sender, subject, date, snippet & body_text.
    """
    effective_source: EmailSource = source or "gmail"

    if effective_source == "gmail":
        if not is_gmail_logged_in():
            raise HTTPException(
                status_code=401,
                detail="Not logged in to Gmail. Please connect your account via GET /auth/google.",
            )
        try:
            sync_gmail_messages(max_results=30, force=refresh)
        except PermissionError:
            raise HTTPException(
                status_code=401,
                detail="Gmail session expired. Please reconnect via GET /auth/google.",
            )
        except Exception:
            logger.warning("Gmail refresh failed; serving cached Gmail messages if available.")

    rows = [_row_to_dict(r) for r in list_emails_raw(effective_source)]
    if effective_source == "gmail":
        rows = rows[:30]

    thread_counts = Counter(r["thread_id"] for r in rows)
    action_ids = _get_action_email_ids()

    items: List[EmailSummaryItem] = []
    q_l = (q or "").strip().lower()

    for r in rows:
        item = _enrich_summary(r, thread_counts, action_ids)
        if priority and priority != "All" and item.priority.label.lower() != priority.lower():
            continue
        if category and category != "All" and item.category.lower() != category.lower():
            continue
        if suspicious_only and item.phishing_score < 40:
            continue
        if unread_only and item.is_read:
            continue
        if q_l:
            haystack = (
                f"{r['subject']} {r['sender_name']} {r['sender_email']} "
                f"{r['snippet']} {r['body_text']} {item.priority.reason}"
            ).lower()
            if q_l not in haystack:
                continue
        items.append(item)

    return items


@router.get("/{email_id}", response_model=EmailDetail)
def get_email_detail(email_id: str):
    row = get_email_raw(email_id)
    if not row:
        raise HTTPException(status_code=404, detail="Email not found.")

    row_dict = _row_to_dict(row)
    if row_dict["source"] == "gmail" and not is_gmail_logged_in():
        raise HTTPException(status_code=401, detail="Not logged in to Gmail.")

    thread_rows = [_row_to_dict(tr) for tr in get_thread_emails_raw(row_dict["thread_id"])]
    thread_counts = Counter({row_dict["thread_id"]: len(thread_rows)})
    action_ids = _get_action_email_ids()
    base = _enrich_summary(row_dict, thread_counts, action_ids)

    thread_messages = [
        {
            "id": tr["id"],
            "sender_name": tr["sender_name"],
            "sender_email": tr["sender_email"],
            "subject": tr["subject"],
            "received_at": tr["received_at"],
            "snippet": tr["snippet"],
            "body_html_safe": tr["body_html_safe"],
            "body_text": tr["body_text"],
            "is_current": tr["id"] == email_id,
        }
        for tr in thread_rows
    ]

    return EmailDetail(
        **base.model_dump(exclude={"body_text"}),
        body_html_safe=row_dict["body_html_safe"],
        body_text=row_dict["body_text"],
        reply_to=row_dict.get("reply_to"),
        spf_status=row_dict.get("spf_status"),
        thread_messages=thread_messages,
    )


@router.patch("/{email_id}/read")
def mark_email_read(email_id: str, is_read: bool = True):
    with get_conn() as conn:
        cur = conn.execute(
            "UPDATE emails SET is_read = ? WHERE id = ?",
            (1 if is_read else 0, email_id),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Email not found.")
    return {"id": email_id, "is_read": is_read}


@router.patch("/{email_id}/star")
def toggle_email_star(email_id: str, is_starred: bool):
    with get_conn() as conn:
        cur = conn.execute(
            "UPDATE emails SET is_starred = ? WHERE id = ?",
            (1 if is_starred else 0, email_id),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Email not found.")
    return {"id": email_id, "is_starred": is_starred}
