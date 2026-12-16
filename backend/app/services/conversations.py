"""Conversation session and message storage (storage only — no AI).

The backend never generates replies, never transcribes speech and never
produces simulated assistant output. It only persists what it is given and
returns history in order.
"""

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import ConversationMessage, ConversationSession, User
from ..schemas.conversations import MessageIn, SessionCreate


def create_session(
    db: Session, user: User, data: SessionCreate
) -> ConversationSession:
    if data.elderly_profile_id is not None:
        from ..deps import user_can_access_profile
        from ..models import ElderlyProfile

        profile = db.get(ElderlyProfile, data.elderly_profile_id)
        if profile is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Elderly profile not found",
            )
        if not user_can_access_profile(db, user, profile):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to access this profile",
            )

    session = ConversationSession(
        user_id=user.id,
        elderly_profile_id=data.elderly_profile_id,
        conversation_type=data.conversation_type,
        language=data.language,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


def get_owned_session(
    db: Session, user: User, session_id: int
) -> ConversationSession:
    """Load a session the user owns; other users get 404 (no existence leak)."""
    session = db.get(ConversationSession, session_id)
    if session is None or session.user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Conversation session not found"
        )
    return session


def list_sessions(db: Session, user: User) -> list[ConversationSession]:
    counts = dict(
        db.execute(
            select(
                ConversationMessage.session_id,
                func.count(ConversationMessage.id),
            ).group_by(ConversationMessage.session_id)
        ).all()
    )
    sessions = list(
        db.scalars(
            select(ConversationSession)
            .where(ConversationSession.user_id == user.id)
            .order_by(ConversationSession.started_at.desc())
        )
    )
    for session in sessions:
        session.message_count = counts.get(session.id, 0)
    return sessions


def add_message(
    db: Session, session: ConversationSession, data: MessageIn
) -> ConversationMessage:
    """Append one stored message. Nothing is generated in response."""
    message = ConversationMessage(
        session_id=session.id,
        sender=data.sender,
        content=data.content,
    )
    db.add(message)
    db.commit()
    db.refresh(message)
    return message


def get_messages(
    db: Session, session: ConversationSession
) -> list[ConversationMessage]:
    return list(
        db.scalars(
            select(ConversationMessage)
            .where(ConversationMessage.session_id == session.id)
            .order_by(ConversationMessage.created_at, ConversationMessage.id)
        )
    )
