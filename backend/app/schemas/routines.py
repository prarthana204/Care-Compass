"""Daily routine task and report schemas."""

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field


class TaskIn(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    time_label: str = Field(default="", max_length=40)
    notes: str = Field(default="", max_length=4000)
    minutes: int | None = Field(default=None, ge=0, le=1440)
    active: bool = True


class TaskUpdate(BaseModel):
    """Partial update — only provided fields change."""

    title: str | None = Field(default=None, min_length=1, max_length=160)
    time_label: str | None = Field(default=None, max_length=40)
    notes: str | None = Field(default=None, max_length=4000)
    minutes: int | None = Field(default=None, ge=0, le=1440)
    active: bool | None = None


class CompletionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    task_id: int
    completed_date: date
    reported_at: datetime
    verification_status: str


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    elderly_profile_id: int
    title: str
    time_label: str
    notes: str
    minutes: int
    active: bool
    completed: bool = False
    completion: CompletionOut | None = None


class ChecklistOut(BaseModel):
    date: date
    tasks: list[TaskOut]
    completed_count: int
    active_count: int


class CompletionActionOut(BaseModel):
    task_id: int
    date: date
    completed: bool
    completion: CompletionOut | None = None
    created: bool = False
    undone: bool = False


class ReportRowOut(BaseModel):
    task_id: int
    title: str
    time_label: str
    notes: str = ""
    # self_reported | verified | not_reported — this phase only ever
    # produces self_reported; verified requires a future verification flow.
    status: str
    reported_at: datetime | None = None
    reported_by: str | None = None
    reported_by_user_id: int | None = None


class ReportAmendmentIn(BaseModel):
    """A human-recorded correction note for a finalized report."""

    reason: str = Field(min_length=1, max_length=2000)


class ReportAmendmentOut(BaseModel):
    id: int
    report_date: date
    reason: str
    recorded_by: str | None = None
    created_at: datetime


class ReportOut(BaseModel):
    date: date
    # IANA timezone the report date was interpreted in.
    timezone: str
    generated_at: datetime
    summary: dict[str, int]
    rows: list[ReportRowOut]
    # Finalization metadata — provisional reports carry finalized=False and
    # null fields; finalized reports are served frozen from their snapshot.
    finalized: bool = False
    finalized_at: datetime | None = None
    finalized_by: str | None = None
    schema_version: int | None = None
    content_hash: str | None = None
    amendments: list[ReportAmendmentOut] = []


class ReportSummaryOut(BaseModel):
    date: date
    completed: int
    total: int
    finalized: bool = False
