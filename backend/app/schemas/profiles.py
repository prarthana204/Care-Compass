"""Profile request/response schemas."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from ..timezones import is_valid_timezone
from .common import Message


def _validate_timezone(value: str) -> str:
    if not is_valid_timezone(value):
        raise ValueError(f"unknown IANA timezone: {value!r} (e.g. Asia/Kolkata)")
    return value


class ElderlyProfileCreate(BaseModel):
    """Creating the caller's own elderly profile."""

    name: str | None = Field(default=None, min_length=1, max_length=120)
    age: int | None = Field(default=None, ge=0, le=130)
    phone: str = Field(default="", max_length=40)
    address: str = Field(default="", max_length=255)
    notes: str = Field(default="", max_length=4000)
    language: str | None = Field(default=None, pattern="^(en|hi|bn)$")
    timezone: str | None = Field(default=None, max_length=40)

    @field_validator("timezone")
    @classmethod
    def timezone_must_be_iana(cls, value: str | None) -> str | None:
        return None if value is None else _validate_timezone(value)


class ElderlyProfileUpdate(BaseModel):
    """Partial update of an elderly profile."""

    name: str | None = Field(default=None, min_length=1, max_length=120)
    age: int | None = Field(default=None, ge=0, le=130)
    phone: str | None = Field(default=None, max_length=40)
    address: str | None = Field(default=None, max_length=255)
    notes: str | None = Field(default=None, max_length=4000)
    language: str | None = Field(default=None, pattern="^(en|hi|bn)$")
    timezone: str | None = Field(default=None, max_length=40)

    @field_validator("timezone")
    @classmethod
    def timezone_must_be_iana(cls, value: str | None) -> str | None:
        return None if value is None else _validate_timezone(value)


class CaregiverSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: EmailStr
    phone: str
    relationship: str = ""


class DoctorContactIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    specialty: str = Field(default="", max_length=120)
    clinic: str = Field(default="", max_length=160)
    email: str = Field(default="", max_length=255)
    phone: str = Field(default="", max_length=40)


class DoctorContactOut(DoctorContactIn):
    model_config = ConfigDict(from_attributes=True)

    id: int


class ElderlyProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: EmailStr
    language: str
    timezone: str
    age: int | None
    phone: str
    address: str
    notes: str
    caregivers: list[CaregiverSummary] = []
    doctors: list[DoctorContactOut] = []
    created_at: datetime


class AddCaregiverRequest(BaseModel):
    caregiver_email: EmailStr
    relationship: str = Field(default="", max_length=80)


__all__ = [
    "AddCaregiverRequest",
    "CaregiverSummary",
    "DoctorContactIn",
    "DoctorContactOut",
    "ElderlyProfileCreate",
    "ElderlyProfileOut",
    "ElderlyProfileUpdate",
    "Message",
]
