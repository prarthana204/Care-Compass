"""Conversation sessions and stored messages (storage only — no AI)."""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base, utcnow

# Conversation types supported by the existing frontend.
CONVERSATION_COMPANION = "companion"
CONVERSATION_HELP = "help"

# Message senders. The `companion` sender exists so a future AI integration
# can store its replies — this backend never generates any.
SENDER_USER = "user"
SENDER_COMPANION = "companion"


class ConversationSession(Base):
    """A conversation session of a user with the voice companion."""

    __tablename__ = "conversation_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    elderly_profile_id: Mapped[int | None] = mapped_column(
        ForeignKey("elderly_profiles.id", ondelete="SET NULL"), nullable=True
    )
    conversation_type: Mapped[str] = mapped_column(String(20), nullable=False)
    language: Mapped[str] = mapped_column(String(2), nullable=False, default="en")
    started_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow
    )
    ended_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    user = relationship("User", lazy="joined")
    messages = relationship(
        "ConversationMessage",
        back_populates="session",
        cascade="all, delete-orphan",
        order_by="ConversationMessage.created_at",
        lazy="selectin",
    )


class ConversationMessage(Base):
    """A single stored message of a conversation session."""

    __tablename__ = "conversation_messages"

    id: Mapped[int] = mapped_column(primary_key=True)
    session_id: Mapped[int] = mapped_column(
        ForeignKey("conversation_sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    sender: Mapped[str] = mapped_column(String(20), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow
    )

    session = relationship("ConversationSession", back_populates="messages")
