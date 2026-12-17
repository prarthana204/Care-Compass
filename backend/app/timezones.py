"""Timezone strategy helpers.

Consistent rules (documented in BACKEND_PHASE2_REVIEW_REPORT.md §2):

1. **Instants are stored as naive UTC** — `created_at`, `reported_at`,
   `doctor_responded_at`, etc. are always UTC timestamps.
2. **Stored dates are local-date labels and are never converted** —
   `completed_date`, `target_date`, `day1_due_date`, `day3_due_date` keep
   whatever value was recorded; existing rows are not rewritten when
   timezone settings change.
3. **"Today" is resolved through a zone** — when a request omits a date, the
   local day is computed from the elderly profile owner's IANA timezone
   (`users.timezone`), falling back to the `TIMEZONE` app setting
   (default `Asia/Kolkata`), then UTC.
4. IANA names via `zoneinfo` (standard library) — `Asia/Kolkata` works with
   no hardcoded offsets, so DST or offset changes are handled by tzdata.
"""

from datetime import date, datetime, time, timedelta, timezone, tzinfo
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from .config import get_settings

UTC = "UTC"


def is_valid_timezone(name: str) -> bool:
    """True when `name` is a known IANA timezone (e.g. Asia/Kolkata)."""
    if not name:
        return False
    try:
        ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError, KeyError):
        return False
    return True


def resolve_timezone(name: str | None) -> tzinfo:
    """Resolve an IANA name to a zone; invalid/empty values fall back to the
    app setting, then UTC (defensive — writes are validated up front).

    The ultimate fallback is `datetime.timezone.utc`, which is always
    available even when no tz database is present, so date resolution can
    never crash a request.
    """
    for candidate in (name, get_settings().timezone, UTC):
        if candidate and is_valid_timezone(candidate):
            try:
                return ZoneInfo(candidate)
            except (ZoneInfoNotFoundError, ValueError, KeyError):  # pragma: no cover
                continue
    return timezone.utc  # pragma: no cover - always resolves


def local_today(tz_name: str | None) -> date:
    """Current calendar date in the given IANA timezone."""
    return datetime.now(resolve_timezone(tz_name)).date()


def local_day_end_utc(day: date, tz_name: str | None) -> datetime:
    """The last UTC instant of the local calendar day `day` (naive UTC).

    Used as a creation cutoff: a task created after the local end of a
    report's date did not exist on that date and must not appear in that
    report. Example for Asia/Kolkata (UTC+05:30): local day 2026-11-17 ends
    at 2026-11-17 18:30 UTC (local midnight of the next day).
    """
    zone = resolve_timezone(tz_name)
    local_end = datetime.combine(day + timedelta(days=1), time.min, tzinfo=zone)
    return local_end.astimezone(timezone.utc).replace(tzinfo=None)


def utc_today() -> date:
    """Current UTC calendar date (reference only; prefer local_today)."""
    return datetime.now(timezone.utc).date()


def today_for_profile_owner(profile) -> date:
    """Today as the elderly profile's owner experiences it.

    Uses `profile.user.timezone` (the elderly person's local zone) so a
    caregiver in another zone still sees the elder's local day.
    """
    tz_name = getattr(getattr(profile, "user", None), "timezone", None)
    return local_today(tz_name)
