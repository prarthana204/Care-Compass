"""SQLAlchemy model classes.

Importing every model module registers its tables on `Base.metadata`,
which Alembic uses for autogeneration.
"""

from .appointment import AppointmentCycle, AppointmentEvent, RecurringSchedule
from .base import Base
from .conversation import ConversationMessage, ConversationSession
from .profile import CaregiverLink, DoctorContact, ElderlyProfile
from .report import DailyReportAmendment, DailyReportSnapshot
from .routine import DailyTask, TaskCompletion
from .user import User

__all__ = [
    "AppointmentCycle",
    "AppointmentEvent",
    "Base",
    "CaregiverLink",
    "ConversationMessage",
    "ConversationSession",
    "DailyReportAmendment",
    "DailyReportSnapshot",
    "DailyTask",
    "DoctorContact",
    "ElderlyProfile",
    "RecurringSchedule",
    "TaskCompletion",
    "User",
]
