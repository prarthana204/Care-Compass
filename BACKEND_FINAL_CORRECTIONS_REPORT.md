# Backend — Final Phase 2 Corrections Report

**Project:** Care Compass — Elderly Care Coordination Agent
**Round:** Final Phase 2 corrections (approved set) — no Phase 3 work
**Report date:** 23 November 2026
**Status:** ✅ Correction #1 (immutable historical daily report snapshots)
fully implemented and verified. Corrections #2–#4 were not received — see
the scope note. **Phase 3 has not been started.**

---

## 1. Scope note

The approval message for this round was truncated in transit: it contained
the full specification of correction **#1 (immutable historical daily report
snapshots)** — ending mid-sentence ("…not simply the current task") — while
sections **2, 3 and 4 were missing entirely**. This report therefore
documents correction #1 as implemented; corrections #2–#4 remain awaited and
were not guessed at. Nothing outside the specified snapshot work was changed.

Restrictions honored: no frontend changes (`git diff HEAD -- src/` empty),
no AI/STT/TTS/LLM, no real emails/notifications/background scheduling, no
plaintext passwords or hardcoded secrets, no fake data, no changes to the
three core features' behavior beyond the specified report semantics, and
Phase 3 not begun.

---

## 2. Correction #1 — Immutable historical daily report snapshots

### Problem
Daily reports were generated dynamically from current task and completion
records, so editing a task rewrote earlier reports, deleting a task removed
it (and its completions) from history, and a missed task could vanish from
an earlier report — unacceptable for historical family care records.

### Implementation

**New tables** (migration `62c5fbe93494`, additive):

`daily_report_snapshots` — `id`, `elderly_profile_id`, `report_date`,
`timezone`, `payload` (JSON), `content_hash` (sha256 of the canonical
payload), `schema_version` (1), `generated_at`, `finalized_at`,
`finalized_by_user_id`, `created_at`, and
**UNIQUE `(elderly_profile_id, report_date)`**.

`daily_report_amendments` — append-only correction history:
`id`, `elderly_profile_id`, `report_date`, `snapshot_id` (FK → snapshot),
`reason` (text), `recorded_by_user_id`, `created_at`.

**Frozen payload contents** (all ten required items):

| # | Required | Where |
| --- | --- | --- |
| 1 | Every task scheduled for that date, incl. not completed | `rows[]` — active tasks that existed on the local date ∪ tasks with a completion that date |
| 2 | Task title | `rows[].title` |
| 3 | Scheduled time and notes | `rows[].time_label`, `rows[].notes` |
| 4 | Completion status | `rows[].status` (`self_reported`/`verified`/`not_reported`) |
| 5 | Completion timestamp | `rows[].reported_at` |
| 6 | Reporting user | `rows[].reported_by` (name) + `rows[].reported_by_user_id` |
| 7 | Verification status | `rows[].status` — only `self_reported` is ever written |
| 8 | Summary counts | `summary.{total, completed, missing, self_reported, verified}` |
| 9 | Elderly person's timezone | payload + snapshot `timezone` column |
| 10 | Generation/finalization timestamps | payload `generated_at`/`finalized_at` + columns |

**Finalization design** (explicit — no scheduler is pretended to exist):

- `POST /api/v1/routines/reports/finalize?elderly_profile_id=&day=` → 201.
  Authenticated **owner or linked caregiver** only (401 unauthenticated,
  403 unauthorized).
- `day` defaults to the **elderly person's local today**, resolved through
  their IANA timezone; the snapshot stores the zone it was read in.
  Future local dates are rejected (422).
- Finalized ⇒ **immutable**: `GET /reports/{day}` serves the frozen payload
  forever; task edits, renames, reschedules, deactivations and deletions can
  never change it (`content_hash` stays byte-identical across reads).
- **Repeated finalization → 409** with an explanatory message — the original
  snapshot is never silently overwritten. A unique-constraint +
  `IntegrityError` guard also covers concurrent finalization races.
- **Amendments:** `POST /api/v1/routines/reports/{day}/amendments` appends a
  correction note (`reason`, author, timestamp) to a separate history row;
  the snapshot itself is untouched. Amendments are only possible for a
  finalized report (409 otherwise) and do not unlock re-finalization.
- **Provisional reports** (not yet finalized) remain generated from current
  records and are marked `finalized: false`.
- Every snapshot write is a **single transaction** — no partial snapshots.

**Architectural requirement — task list as of the date:**
`generate_report` now applies a **creation cutoff**: a task appears in a
report for date *D* only if it was created before the local end of *D*
(computed with `local_day_end_utc` in the elderly's zone). A task created
after a report date can never appear in that earlier report — in either
provisional or finalized form.

**Historical preservation rules → how each is met:**

| Rule | Mechanism |
| --- | --- |
| Finalized report never changes on edit/rename/reschedule/deactivate/delete | Frozen JSON payload; reads bypass task records entirely; verified by `content_hash` equality in tests |
| Deleting a task must not delete historical report entries | Payload is standalone (only FK to the profile); task cascade never touches snapshots |
| Scheduled but not completed stays as `not_reported` | Rows built from the task list, not from completions; `missing` counted in the summary |
| Task created after the report date must not appear | `created_at <= local end of report_date` cutoff |
| Current title must not replace historical title | Title frozen in payload at finalization |
| Original reporter and completion timestamp preserved | `reported_by`, `reported_by_user_id`, `reported_at` frozen in payload |
| Snapshots never partially written | One `commit()` per snapshot; `IntegrityError` → rollback + 409 |

**Files changed:** `app/models/report.py` (new), `app/models/__init__.py`,
`app/timezones.py` (`local_day_end_utc`), `app/services/reports.py` (new),
`app/services/routines.py` (row fields + cutoff + finalized-aware list),
`app/schemas/routines.py`, `app/routes/routines.py`, Alembic revision
`62c5fbe93494`, `tests/test_reports.py` (new), `tests/test_tasks.py`
(2 updated expectations), `backend/README.md`, and annotation updates to
`BACKEND_PHASE2_REPORT.md` / `BACKEND_PHASE2_REVIEW_REPORT.md`.

### Interpretation decisions taken (flagged for confirmation)
1. **Recorded completions win over the creation cutoff:** a task with a
   completion recorded for date *D* appears in *D*'s report even if the task
   row was created later (possible only via explicit backdating) — real
   recorded history must never vanish. The cutoff excludes only
   never-completed late-created tasks.
2. **Amendments are free-text** (`reason` + author + timestamp), not a
   structured diff — appropriate for a prototype; a structured correction
   format can be added later without touching snapshots.
3. **Future local dates cannot be finalized** (422) — a report for a day
   that has not happened yet makes no sense.
4. **Immutability is enforced at the service/API layer** (insert-only; no
   update or delete path exists anywhere in the API). No database triggers
   were added.

---

## 3. Tests performed and actual results

### Automated tests (pytest, temp DB per run)
```
83 passed, 1 warning in 84.55s
```
| File | Tests | Focus |
| --- | --- | --- |
| `test_reports.py` **(new)** | 11 | immutability vs edit/deactivate/delete, missed-task rows, creation cutoff, elder-local finalization, repeat-finalize 409, auth matrix (401/403/201), future-date 422, amendment history, frozen list summaries, payload structure |
| `test_appointments.py` | 14 | state machine + "never sent" distinctions |
| `test_profiles.py` | 16 | profiles, owner-only linking matrix, doctors |
| `test_tasks.py` | 11 | tasks, completion/undo, provisional reports (2 expectations updated for the creation cutoff) |
| `test_timezones.py` | 9 | IANA validation, owner-zone defaults, stored dates unchanged |
| `test_conversations.py` | 9 | storage only, no generated replies |
| `test_auth.py` | 8 | register/login/tokens/hash |
| `test_health.py` | 5 | health/CORS/docs (Phase 1) |

The single warning is the upstream Starlette/httpx deprecation (pre-existing,
no functional impact).

Key immutability assertions proven by the suite: after finalization, renaming
+ rescheduling + deactivating + deleting tasks (and creating a new one) all
leave the report's rows, summary and `content_hash` unchanged; a never-
completed task stays `not_reported`; a backdated completion arriving after
finalization does not alter the frozen report; `verified` is always 0.

### Live server smoke (uvicorn `127.0.0.1:8000`)
```
=== 30/30 checks passed ===
```
Covered: provisional → finalize (by the linked caregiver) with correct
summary/notes/reporter; edits + deletion leave the frozen payload
byte-identical; re-finalize 409 ("immutable"); amendment 201 with
`recorded_by`, snapshot hash untouched, history listed, still 409 after
amendment; finalize auth 401/403; past date finalizes with empty rows;
future date 422; list marks finalized dates with frozen counts; default day
equals the elder's `Asia/Kolkata` date on a fresh profile. Server log
confirmed every status code; server stopped afterwards.

### Migration verification
`alembic upgrade head` → `alembic current` = `62c5fbe93494 (head)`;
both tables present in the dev database with `uq_daily_report_snapshot_date`;
existing users/data untouched.

### Frontend
`git diff HEAD -- src/ package.json index.html` → **empty**.

---

## 4. Database migration requirements

| Migration | Status | Change | Safety |
| --- | --- | --- | --- |
| `16330c61daaf` initial schema | applied earlier | 11 tables | — |
| `687b74f0ee52` users.timezone | applied in review round | additive column, `server_default 'UTC'` | non-destructive |
| **`62c5fbe93494` report snapshots + amendments** | **applied in this round** | two brand-new tables, indexes, unique constraint, FKs (`CASCADE` from profile/snapshot, `SET NULL` from user) | **Non-destructive:** no existing table, column or row is touched. Downgrade drops only the two new tables (historical snapshots would be lost if reverted after use — note before any production downgrade). |

No further migrations are required for correction #1. Corrections #2–#4,
when received, will be assessed for schema impact separately.

---

## 5. Remaining risks

1. **No automatic finalization** — there is no scheduler, so a day stays
   *provisional* (mutable) until someone calls the finalize endpoint. A
   future scheduler/notification layer must do this at day end.
2. **Immutability is application-level** — direct database writes could
   still alter a snapshot (no DB triggers); acceptable for the prototype.
3. **Checklist vs frozen report can diverge by design** — completions
   recorded or undone after finalization change the live records but never
   the snapshot; the API documents this, and the frontend must display the
   `finalized` badge so users know which is authoritative.
4. **Amendments are free-text** — no structured correction payload, no
   verification that the stated reason is accurate.
5. **Backdated-completion rule** (interpretation #1 above) means a task can
   appear in a report from before its creation if someone records a
   completion for that earlier date.
6. Carried: no frontend API wiring; SQLite only; tests use `create_all`
   (migrations verified manually); ~80 s suite from bcrypt cost 12; upstream
   Starlette httpx warning; no refresh tokens/rate limiting; no pagination.

---

## 6. Decisions that still need human approval

1. **Corrections #2–#4** — the approval message arrived truncated; please
   resend those sections so they can be implemented.
2. **The four interpretation decisions in §2** (completion-over-cutoff rule,
   free-text amendments, future-date rejection, application-level
   immutability) — implemented as documented; speak up if any should change.
3. Carried from the review round and still open: owner-only caregiver
   granting confirmation, production `TIMEZONE` default, and where a future
   email provider flips `ready_to_send → sent`.

---

**Correction #1 is complete and verified. Phase 3 has not been started.**
