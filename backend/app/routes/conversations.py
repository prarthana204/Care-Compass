"""Conversation session and message endpoints (storage only — no AI)."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import User
from ..schemas.conversations import (
    MessageIn,
    MessageOut,
    SessionCreate,
    SessionDetailOut,
    SessionOut,
)
from ..services import conversations as service

router = APIRouter(prefix="/api/v1/conversations", tags=["conversations"])


def _session_out(session, message_count: int | None = None) -> dict:
    return {
        "id": session.id,
        "conversation_type": session.conversation_type,
        "language": session.language,
        "elderly_profile_id": session.elderly_profile_id,
        "started_at": session.started_at,
        "ended_at": session.ended_at,
        "message_count": message_count
        if message_count is not None
        else len(session.messages),
    }


@router.post(
    "/sessions",
    response_model=SessionOut,
    status_code=status.HTTP_201_CREATED,
)
def create_session(
    data: SessionCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a conversation session (companion or help) in a language."""
    session = service.create_session(db, user, data)
    return _session_out(session, 0)


@router.get("/sessions", response_model=list[SessionOut])
def list_sessions(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List the caller's sessions with message counts."""
    sessions = service.list_sessions(db, user)
    return [_session_out(s) for s in sessions]


@router.get("/sessions/{session_id}", response_model=SessionDetailOut)
def get_session(
    session_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve one session with its full message history."""
    session = service.get_owned_session(db, user, session_id)
    messages = service.get_messages(db, session)
    return {**_session_out(session, len(messages)), "messages": messages}


@router.post(
    "/sessions/{session_id}/messages",
    response_model=MessageOut,
    status_code=status.HTTP_201_CREATED,
)
def add_message(
    session_id: int,
    data: MessageIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Store one message. The backend never generates a reply itself."""
    session = service.get_owned_session(db, user, session_id)
    return service.add_message(db, session, data)


@router.get("/sessions/{session_id}/messages", response_model=list[MessageOut])
def get_messages(
    session_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve the stored message history in order."""
    session = service.get_owned_session(db, user, session_id)
    return service.get_messages(db, session)
