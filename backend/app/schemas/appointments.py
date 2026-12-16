"""Appointment request/response schemas."""

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

TIME_PATTERN = r"^([01]?\d|2[0-3]):[0-5]\d( ?[AaPp][Mm])?$"


class ScheduleIn(BaseModel):
    frequency: str = Field(pattern="^(monthly|weekly)$")
    day_of_month: int = Field(default=5, ge=1, le=28)
    time: str = Field(default="10:30", pattern=TIME_PATTERN, max_length=20)
    reason: str = Field(default="", max_length=255)

    @field_validator("day_of_month")
    @classmethod
    def day_of_month_not_above_28(cls, v: int) -> int:
        # Same safety clamp as the frontend: 1-28 works for every month.
        if v > 28:
            raise ValueError("day_of_month must be between 1 and 28")
        return v


class ScheduleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    elderly_profile_id: int
    frequency: str
    day_of_month: int
    time: str
    reason: str
    created_at: datetime


class ScheduleUpdate(BaseModel):
    frequency: str | None = Field(default=None, pattern="^(monthly|weekly)$")
    day_of_month: int | None = Field(default=None, ge=1, le=28)
    time: str | None = Field(default=None, pattern=TIME_PATTERN, max_length=20)
    reason: str | None = Field(default=None, max_length=255)


class CycleCreate(BaseModel):
    schedule_id: int | None = None
    target_date: date | None = None
    day1_due_date: date | None = None
    day3_due_date: date | None = None


class CycleDatesUpdate(BaseModel):
    target_date: date | None = None
    day1_due_date: date | None = None
    day3_due_date: date | None = None


class AppointmentEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    event_type: str
    detail: str
    created_at: datetime


class CycleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    elderly_profile_id: int
    schedule_id: int | None
    stage: str
    consent: str
    request_status: str
    target_date: date | None
    day1_due_date: date | None
    day3_due_date: date | None
    doctor_reply_text: str | None
    doctor_responded_at: datetime | None
    elderly_answered_at: datetime | None
    created_at: datetime
    updated_at: datetime
    events: list[AppointmentEventOut] = []


class AnswerRequest(BaseModel):
    answer: str = Field(pattern="^(yes|no|no_response)$")


class DoctorReplyRequest(BaseModel):
    reply_text: str = Field(min_length=1, max_length=4000)


class ActionResponse(BaseModel):
    """Result of a cycle action.

    `notification` is an application-layer message for the caller to relay —
    this backend never sends emails or pushes anything itself.
    """

    cycle: CycleOut
    notification: str | None = None
