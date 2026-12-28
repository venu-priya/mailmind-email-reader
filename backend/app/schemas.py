"""Pydantic schemas for MailMind API contracts."""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

PriorityLabel = Literal["Urgent", "Important", "FYI", "Promotions"]
EmailSource = Literal["demo", "gmail"]
RiskLevel = Literal["Safe", "Low", "Medium", "High", "Critical"]
ActionKind = Literal["deadline", "meeting", "task"]
ActionStatus = Literal["todo", "done"]
AIProvider = Literal["gemini", "fallback", "cache"]
TranslateLang = Literal["te", "hi"]


class PriorityInfo(BaseModel):
    label: PriorityLabel
    reason: str
    confidence: float = Field(default=0.9, ge=0.0, le=1.0)
    provider: AIProvider = "fallback"


class PhishingFlag(BaseModel):
    excerpt: str
    category: str
    explanation: str
    severity: Literal["low", "medium", "high"] = "medium"


class PhishingReport(BaseModel):
    risk_score: int = Field(ge=0, le=100)
    risk_level: RiskLevel
    is_suspicious: bool
    summary: str
    plain_explanation: str
    flags: List[PhishingFlag] = Field(default_factory=list)
    suspicious_urls: List[Dict[str, Any]] = Field(default_factory=list)
    prompt_injection_detected: bool = False
    recommended_action: str
    provider: AIProvider = "fallback"


class EmailSummaryItem(BaseModel):
    id: str
    thread_id: str
    thread_count: int = 1
    source: EmailSource = "demo"
    category: str
    sender_name: str
    sender_email: str
    recipient_email: str = "you@mailmind.demo"
    subject: str
    received_at: str
    snippet: str
    body_text: str = ""
    is_read: bool = False
    is_starred: bool = False
    has_attachments: bool = False
    priority: PriorityInfo
    phishing_score: int = 0
    phishing_level: RiskLevel = "Safe"
    has_action_items: bool = False


class EmailDetail(EmailSummaryItem):
    body_html_safe: str
    body_text: str
    reply_to: Optional[str] = None
    spf_status: Optional[str] = None
    thread_messages: List[Dict[str, Any]] = Field(default_factory=list)


class BulletSummaryResponse(BaseModel):
    scope: Literal["email", "thread"]
    target_id: str
    bullets: List[str] = Field(min_length=1, max_length=5)
    key_takeaway: str
    provider: AIProvider = "fallback"
    cached: bool = False


class ActionItemOut(BaseModel):
    id: str
    email_id: str
    email_subject: str = ""
    sender_name: str = ""
    kind: ActionKind
    title: str
    due_date: Optional[str] = None
    due_label: Optional[str] = None
    priority: Literal["high", "medium", "low"] = "medium"
    status: ActionStatus = "todo"
    source_quote: Optional[str] = None
    notes: Optional[str] = None
    created_at: str


class ActionItemUpdate(BaseModel):
    status: Optional[ActionStatus] = None
    title: Optional[str] = None
    due_date: Optional[str] = None
    notes: Optional[str] = None


class ActionItemCreate(BaseModel):
    email_id: str
    kind: ActionKind = "task"
    title: str
    due_date: Optional[str] = None
    priority: Literal["high", "medium", "low"] = "medium"
    notes: Optional[str] = None


class ExtractActionsResponse(BaseModel):
    email_id: str
    items: List[ActionItemOut]
    provider: AIProvider = "fallback"
    cached: bool = False


class SmartReplyOption(BaseModel):
    tone: Literal["Professional", "Friendly", "Concise"]
    subject: str
    body: str


class SmartRepliesResponse(BaseModel):
    email_id: str
    replies: List[SmartReplyOption]
    safety_note: str = "Draft only — MailMind never sends emails automatically."
    provider: AIProvider = "fallback"
    cached: bool = False


class ExplainSimpleResponse(BaseModel):
    email_id: str
    simple_title: str
    plain_summary: str
    key_points: List[str]
    jargon_explained: List[Dict[str, str]] = Field(default_factory=list)
    provider: AIProvider = "fallback"
    cached: bool = False


class TranslateResponse(BaseModel):
    email_id: str
    target_language: TranslateLang
    language_name: str
    translated_subject: str
    translated_body: str
    translated_bullets: List[str] = Field(default_factory=list)
    provider: AIProvider = "fallback"
    cached: bool = False


class BriefMeSection(BaseModel):
    heading: str
    text: str
    email_ids: List[str] = Field(default_factory=list)


class BriefMeResponse(BaseModel):
    title: str
    estimated_seconds: int = 60
    generated_at: str
    spoken_script: str
    sections: List[BriefMeSection]
    stats: Dict[str, int]
    provider: AIProvider = "fallback"
    cached: bool = False


class CitationRef(BaseModel):
    email_id: str
    subject: str
    sender_name: str
    received_at: str
    priority: PriorityLabel = "FYI"
    snippet: str = ""


class ChatAskRequest(BaseModel):
    question: str = Field(min_length=2, max_length=500)
    source: EmailSource = "demo"


class ChatMessageOut(BaseModel):
    id: str
    role: Literal["user", "assistant"]
    content: str
    citations: List[CitationRef] = Field(default_factory=list)
    provider: Optional[AIProvider] = None
    created_at: str


class ChatAskResponse(BaseModel):
    answer: ChatMessageOut
    suggested_questions: List[str] = Field(default_factory=list)


class AuthStatusResponse(BaseModel):
    logged_in: bool = False
    google_oauth_configured: bool
    gmail_connected: bool
    email: Optional[str] = None
    connected_email: Optional[str] = None
    scope: str = "https://www.googleapis.com/auth/gmail.readonly"
    gemini_configured: bool
    gemini_model: str
    force_demo_fallback: bool
    setup_hint: Optional[str] = None


class HealthResponse(BaseModel):
    status: str = "ok"
    emails_count: int
    actions_count: int
    gemini_configured: bool
    google_oauth_configured: bool
    fallback_mode: bool

