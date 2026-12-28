"""AI analysis endpoints: summary, phishing, smart replies, explain, translate, brief-me."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, HTTPException, Query

from ..db import get_email_raw, get_thread_emails_raw, list_emails_raw
from ..gemini_service import (
    analyze_phishing,
    analyze_priority,
    explain_simply,
    generate_brief_me,
    generate_smart_replies,
    summarize_email_or_thread,
    translate_email,
)
from ..schemas import (
    BriefMeResponse,
    BulletSummaryResponse,
    EmailSource,
    ExplainSimpleResponse,
    PhishingReport,
    SmartRepliesResponse,
    TranslateLang,
    TranslateResponse,
)

router = APIRouter(prefix="/api/ai", tags=["ai"])


def _require_email(email_id: str) -> dict:
    row = get_email_raw(email_id)
    if not row:
        raise HTTPException(status_code=404, detail="Email not found.")
    return dict(row)


@router.get("/summary/{email_id}", response_model=BulletSummaryResponse)
def get_summary(
    email_id: str,
    scope: Literal["email", "thread"] = Query("email"),
):
    email_dict = _require_email(email_id)
    if scope == "thread":
        thread_rows = [dict(r) for r in get_thread_emails_raw(email_dict["thread_id"])]
        target_id = email_dict["thread_id"]
        emails = thread_rows or [email_dict]
    else:
        target_id = email_id
        emails = [email_dict]

    payload, cached, provider = summarize_email_or_thread(
        scope=scope,
        target_id=target_id,
        emails=emails,
    )
    return BulletSummaryResponse(
        scope=scope,
        target_id=target_id,
        bullets=payload["bullets"],
        key_takeaway=payload["key_takeaway"],
        provider=provider,  # type: ignore
        cached=cached,
    )


@router.get("/phishing/{email_id}", response_model=PhishingReport)
def get_phishing_report(email_id: str):
    email_dict = _require_email(email_id)
    payload, cached, provider = analyze_phishing(email_dict)
    return PhishingReport(
        risk_score=int(payload["risk_score"]),
        risk_level=payload["risk_level"],
        is_suspicious=bool(payload["is_suspicious"]),
        summary=payload["summary"],
        plain_explanation=payload["plain_explanation"],
        flags=payload.get("flags", []),
        suspicious_urls=payload.get("suspicious_urls", []),
        prompt_injection_detected=bool(payload.get("prompt_injection_detected", False)),
        recommended_action=payload["recommended_action"],
        provider="cache" if cached and provider == "gemini" else provider,  # type: ignore
    )


@router.get("/replies/{email_id}", response_model=SmartRepliesResponse)
def get_smart_replies(email_id: str):
    email_dict = _require_email(email_id)
    replies, cached, provider = generate_smart_replies(email_dict)
    return SmartRepliesResponse(
        email_id=email_id,
        replies=replies,  # type: ignore
        provider=provider,  # type: ignore
        cached=cached,
    )


@router.get("/explain/{email_id}", response_model=ExplainSimpleResponse)
def get_explain_simple(email_id: str):
    email_dict = _require_email(email_id)
    payload, cached, provider = explain_simply(email_dict)
    return ExplainSimpleResponse(
        email_id=email_id,
        simple_title=payload["simple_title"],
        plain_summary=payload["plain_summary"],
        key_points=payload.get("key_points", []),
        jargon_explained=payload.get("jargon_explained", []),
        provider=provider,  # type: ignore
        cached=cached,
    )


@router.get("/translate/{email_id}", response_model=TranslateResponse)
def get_translation(
    email_id: str,
    lang: TranslateLang = Query("te"),
):
    email_dict = _require_email(email_id)
    payload, cached, provider = translate_email(email_dict, lang)
    return TranslateResponse(
        email_id=email_id,
        target_language=lang,
        language_name=payload["language_name"],
        translated_subject=payload["translated_subject"],
        translated_body=payload["translated_body"],
        translated_bullets=payload.get("translated_bullets", []),
        provider=provider,  # type: ignore
        cached=cached,
    )


@router.get("/brief-me", response_model=BriefMeResponse)
def get_brief_me(source: EmailSource = Query("demo")):
    rows = [dict(r) for r in list_emails_raw(source)]
    if not rows:
        raise HTTPException(status_code=404, detail="No emails available to brief.")

    counts = {"total": len(rows), "urgent": 0, "important": 0, "fyi": 0, "promotions": 0, "suspicious": 0}
    for r in rows:
        p = analyze_priority(r)
        lbl = p["label"].lower()
        if lbl in counts:
            counts[lbl] += 1
        ph, _, _ = analyze_phishing(r)
        if ph.get("risk_score", 0) >= 40:
            counts["suspicious"] += 1

    payload, cached, provider = generate_brief_me(rows, counts, source=source)
    return BriefMeResponse(
        title=payload["title"],
        estimated_seconds=int(payload.get("estimated_seconds", 60)),
        generated_at=payload["generated_at"],
        spoken_script=payload["spoken_script"],
        sections=payload["sections"],
        stats=counts,
        provider=provider,  # type: ignore
        cached=cached,
    )

