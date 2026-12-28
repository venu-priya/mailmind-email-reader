"""Action Board endpoints: strictly scoped by email source (demo vs gmail)."""

from __future__ import annotations

import uuid
from typing import List, Optional

from fastapi import APIRouter, HTTPException, Query

from ..db import get_conn, get_email_raw, list_emails_raw, utc_now_iso
from ..gemini_service import extract_actions_from_email
from ..schemas import (
    ActionItemCreate,
    ActionItemOut,
    ActionItemUpdate,
    EmailSource,
    ExtractActionsResponse,
)

router = APIRouter(prefix="/api/actions", tags=["actions"])


def _fetch_action_rows(
    *,
    source: Optional[str] = None,
    kind: Optional[str] = None,
    status: Optional[str] = None,
    email_id: Optional[str] = None,
) -> List[ActionItemOut]:
    sql = """
        SELECT a.*, COALESCE(e.subject, '') AS email_subject, COALESCE(e.sender_name, '') AS sender_name
        FROM action_items a
        INNER JOIN emails e ON e.id = a.email_id
        WHERE 1=1
    """
    params: List = []
    if source:
        sql += " AND e.source = ?"
        params.append(source)
    if kind and kind != "all":
        sql += " AND a.kind = ?"
        params.append(kind)
    if status and status != "all":
        sql += " AND a.status = ?"
        params.append(status)
    if email_id:
        sql += " AND a.email_id = ?"
        params.append(email_id)
    sql += " ORDER BY CASE a.status WHEN 'todo' THEN 0 ELSE 1 END, COALESCE(a.due_date, '9999-12-31') ASC"

    with get_conn() as conn:
        rows = conn.execute(sql, params).fetchall()

    return [
        ActionItemOut(
            id=r["id"],
            email_id=r["email_id"],
            email_subject=r["email_subject"],
            sender_name=r["sender_name"],
            kind=r["kind"],
            title=r["title"],
            due_date=r["due_date"],
            due_label=r["due_label"],
            priority=r["priority"],
            status=r["status"],
            source_quote=r["source_quote"],
            notes=r["notes"],
            created_at=r["created_at"],
        )
        for r in rows
    ]


@router.get("", response_model=List[ActionItemOut])
def list_actions(
    source: Optional[EmailSource] = Query(None),
    kind: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    email_id: Optional[str] = Query(None),
):
    return _fetch_action_rows(source=source, kind=kind, status=status, email_id=email_id)


@router.post("/extract-all", response_model=List[ActionItemOut])
def extract_all_for_source(source: EmailSource = Query("gmail")):
    """Extract actions from currentEmails of the given source (never mixes demo & gmail)."""
    emails = [dict(r) for r in list_emails_raw(source)]
    if not emails:
        return []

    existing = _fetch_action_rows(source=source)
    existing_email_ids = {item.email_id for item in existing}

    # Run AI/rule extraction outside the SQLite write transaction to avoid locks
    to_insert = []
    for e in emails[:30]:
        if e["id"] in existing_email_ids:
            continue
        extracted, _cached, _provider = extract_actions_from_email(e)
        for item in extracted:
            to_insert.append((e["id"], item))

    if to_insert:
        now = utc_now_iso()
        with get_conn() as conn:
            for eid, item in to_insert:
                conn.execute(
                    """
                    INSERT INTO action_items (
                        id, email_id, kind, title, due_date, due_label,
                        priority, status, source_quote, notes, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'todo', ?, ?, ?)
                    """,
                    (
                        f"act-{uuid.uuid4().hex[:8]}",
                        eid,
                        item["kind"],
                        item["title"],
                        item.get("due_date"),
                        item.get("due_label"),
                        item.get("priority", "medium"),
                        item.get("source_quote"),
                        item.get("notes"),
                        now,
                    ),
                )

    return _fetch_action_rows(source=source)


@router.post("/extract/{email_id}", response_model=ExtractActionsResponse)
def extract_for_email(email_id: str):
    row = get_email_raw(email_id)
    if not row:
        raise HTTPException(status_code=404, detail="Email not found.")

    existing = _fetch_action_rows(email_id=email_id)
    if existing:
        return ExtractActionsResponse(
            email_id=email_id,
            items=existing,
            provider="cache",
            cached=True,
        )

    extracted, cached, provider = extract_actions_from_email(dict(row))
    if extracted:
        with get_conn() as conn:
            for item in extracted:
                conn.execute(
                    """
                    INSERT INTO action_items (
                        id, email_id, kind, title, due_date, due_label,
                        priority, status, source_quote, notes, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'todo', ?, ?, ?)
                    """,
                    (
                        f"act-{uuid.uuid4().hex[:8]}",
                        email_id,
                        item["kind"],
                        item["title"],
                        item.get("due_date"),
                        item.get("due_label"),
                        item.get("priority", "medium"),
                        item.get("source_quote"),
                        item.get("notes"),
                        utc_now_iso(),
                    ),
                )

    return ExtractActionsResponse(
        email_id=email_id,
        items=_fetch_action_rows(email_id=email_id),
        provider=provider,  # type: ignore
        cached=cached,
    )


@router.post("", response_model=ActionItemOut)
def create_action(body: ActionItemCreate):
    row = get_email_raw(body.email_id)
    if not row:
        raise HTTPException(status_code=404, detail="Source email not found.")

    new_id = f"act-{uuid.uuid4().hex[:8]}"
    now = utc_now_iso()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO action_items (
                id, email_id, kind, title, due_date, due_label,
                priority, status, source_quote, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'todo', NULL, ?, ?)
            """,
            (new_id, body.email_id, body.kind, body.title.strip(), body.due_date, body.due_date, body.priority, body.notes, now),
        )
    items = _fetch_action_rows(email_id=body.email_id)
    for item in items:
        if item.id == new_id:
            return item
    raise HTTPException(status_code=500, detail="Failed to create action item.")


@router.patch("/{action_id}", response_model=ActionItemOut)
def update_action(action_id: str, body: ActionItemUpdate):
    updates = []
    params = []
    if body.status is not None:
        updates.append("status = ?")
        params.append(body.status)
    if body.title is not None:
        updates.append("title = ?")
        params.append(body.title.strip())
    if body.due_date is not None:
        updates.append("due_date = ?")
        params.append(body.due_date)
    if body.notes is not None:
        updates.append("notes = ?")
        params.append(body.notes)

    if not updates:
        raise HTTPException(status_code=400, detail="No fields supplied to update.")

    params.append(action_id)
    with get_conn() as conn:
        cur = conn.execute(f"UPDATE action_items SET {', '.join(updates)} WHERE id = ?", params)
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Action item not found.")

    for item in _fetch_action_rows():
        if item.id == action_id:
            return item
    raise HTTPException(status_code=404, detail="Action item not found.")


@router.delete("/{action_id}")
def delete_action(action_id: str):
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM action_items WHERE id = ?", (action_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Action item not found.")
    return {"deleted": True, "id": action_id}
