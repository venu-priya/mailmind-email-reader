"""Ask my inbox chat endpoint with grounded email citations."""

from __future__ import annotations

import json
import uuid
from typing import List

from fastapi import APIRouter, Query

from ..db import get_conn, list_emails_raw, utc_now_iso
from ..gemini_service import analyze_priority, answer_inbox_question
from ..schemas import ChatAskRequest, ChatAskResponse, ChatMessageOut, CitationRef, EmailSource

router = APIRouter(prefix="/api/chat", tags=["chat"])

SUGGESTED_QUESTIONS = [
    "What deadlines do I have this week?",
    "Are there any phishing or scam emails?",
    "Summarize my internship updates and interviews",
    "What are my bank bills and scholarship updates?",
]


@router.get("/history", response_model=List[ChatMessageOut])
def get_history(source: EmailSource = Query("demo")):
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM chat_messages WHERE source = ? ORDER BY created_at ASC LIMIT 40",
            (source,),
        ).fetchall()

    result: List[ChatMessageOut] = []
    for r in rows:
        try:
            cits = json.loads(r["citations_json"] or "[]")
        except json.JSONDecodeError:
            cits = []
        result.append(
            ChatMessageOut(
                id=r["id"],
                role=r["role"],
                content=r["content"],
                citations=[CitationRef(**c) for c in cits],
                provider=r["provider"],
                created_at=r["created_at"],
            )
        )
    return result


@router.delete("/history")
def clear_history(source: EmailSource = Query("demo")):
    with get_conn() as conn:
        conn.execute("DELETE FROM chat_messages WHERE source = ?", (source,))
    return {"cleared": True}


@router.post("/ask", response_model=ChatAskResponse)
def ask_inbox(req: ChatAskRequest):
    emails = [dict(r) for r in list_emails_raw(req.source)]
    answer_text, cited_emails, provider = answer_inbox_question(
        question=req.question.strip(),
        emails=emails,
    )

    citations = [
        CitationRef(
            email_id=e["id"],
            subject=e["subject"],
            sender_name=e["sender_name"],
            received_at=e["received_at"],
            priority=analyze_priority(e)["label"],
            snippet=e["snippet"][:120],
        )
        for e in cited_emails
    ]

    user_id = f"msg-{uuid.uuid4().hex[:8]}"
    asst_id = f"msg-{uuid.uuid4().hex[:8]}"
    now = utc_now_iso()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO chat_messages (id, source, role, content, citations_json, provider, created_at)
            VALUES (?, ?, 'user', ?, '[]', NULL, ?)
            """,
            (user_id, req.source, req.question.strip(), now),
        )
        conn.execute(
            """
            INSERT INTO chat_messages (id, source, role, content, citations_json, provider, created_at)
            VALUES (?, ?, 'assistant', ?, ?, ?, ?)
            """,
            (asst_id, req.source, answer_text, json.dumps([c.model_dump() for c in citations]), provider, now),
        )

    return ChatAskResponse(
        answer=ChatMessageOut(
            id=asst_id,
            role="assistant",
            content=answer_text,
            citations=citations,
            provider=provider,  # type: ignore
            created_at=now,
        ),
        suggested_questions=SUGGESTED_QUESTIONS,
    )

