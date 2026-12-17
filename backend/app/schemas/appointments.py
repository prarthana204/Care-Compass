"""Appointment request/response schemas."""

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator

from ..models.appointment import REQUEST_SENT, STAGE_REQUEST_SENT

TIME_PATTERN = r"^([01]?\d|2[0-3]):[0-5]\d( ?[AaPp][Mm])?$"

# Truthful, frontend-compatible display status for every workflow stage.
# Consent (`consent`), email delivery (`request_status`) and doctor
# confirmation (`stage == confirmed`) are three separate things:
# - `ready_to_send` is labelled "ready to send" because NO email has been
#   dispatched by this backend;
# - "Email sent" appears ONLY if a future provider integration sets
#   `request_status = sent` (impossible through any endpoint in this phase).
_DISPLAY_BY_STAGE: dict[str, tuple[str, str]] = {
    "day1Reminder": ("day1_reminder", "Booking reminder due"),
    "day3Question": ("day3_question", "Confirmation question due"),
    "elderlyNoResponse": ("no_response", "No answer from the elderly person"),
    "requestDeclined": ("request_declined", "Appointment request declined"),
    "awaitingDoctorReply": ("awaiting_doctor_reply", "Awaiting doctor's reply"),
    "confirmed": ("confirmed", "Appointment confirmed by the doctor"),
    "bookedDirectly": ("booked_directly", "Visit booked directly"),
}


def cycle_display(stage: str, request_status: str) -> tuple[str, str]:
    """`(display_status, display_label)` — the user-facing status.

    The label is derived ONLY from persisted state; it never claims an
    email was sent unless a provider confirmed delivery (`sent`).
    """
    if stage == STAGE_REQUEST_SENT:
        if request_status == REQUEST_SENT:
            return "email_sent", "Email sent"  # provider-confirmed only
        if request_status == "ready_to_send":
            return "ready_to_send", "Appointment request ready to send"
        return "not_sent", "Appointment request not sent"
    return _DISPLAY_BY_STAGE.get(stage, (stage, stage))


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

    @computed_field
    @property
    def display_status(self) -> str:
        """Machine-readable status for the UI (`ready_to_send`, `confirmed`, …)."""
        return cycle_display(self.stage, self.request_status)[0]

    @computed_field
    @property
    def display_label(self) -> str:
        """Human-readable status — truthful about email delivery.

        E.g. `ready_to_send` → "Appointment request ready to send";
        "Email sent" only ever appears when `request_status == sent`.
        """
        return cycle_display(self.stage, self.request_status)[1]

    @computed_field
    @property
    def email_sent(self) -> bool:
        """True only when an email provider confirmed delivery (never in
        this phase — no provider is integrated)."""
        return self.request_status == REQUEST_SENT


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
