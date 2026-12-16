"""Conversation storage schemas (storage only — no AI generation)."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class SessionCreate(BaseModel):
    conversation_type: str = Field(pattern="^(companion|help)$")
    language: str = Field(pattern="^(en|hi|bn)$")
    elderly_profile_id: int | None = None


class MessageIn(BaseModel):
    sender: str = Field(pattern="^(user|companion)$")
    content: str = Field(min_length=1, max_length=8000)


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    session_id: int
    sender: str
    content: str
    created_at: datetime


class SessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    conversation_type: str
    language: str
    elderly_profile_id: int | None
    started_at: datetime
    ended_at: datetime | None
    message_count: int = 0


class SessionDetailOut(SessionOut):
    messages: list[MessageOut] = []
