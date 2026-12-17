# Backend — Final Phase 2 Corrections Report

**Project:** Care Compass — Elderly Care Coordination Agent
**Round:** Final Phase 2 corrections (approved set of 4) — no Phase 3 work
**Report date:** 17 December 2026
**Status:** ✅ All four corrections implemented and verified. **Phase 3 has
not been started.**

**Verification headline:** automated suite **96 passed** (1 upstream
warning), live API smoke **43/43 checks passed**, migrations at head
`6fde28833ae0`, frontend untouched.

---

## 1. Scope

Corrections #1 (immutable historical report snapshots) and #2–#4
(appointment status truthfulness, Asia/Kolkata default timezone,
owner-only caregiver access) are all implemented in this round.

Restrictions honored throughout: **no frontend changes** (`git diff HEAD
-- src/ package.json index.html` empty — `src/` was only *read*, to keep
the API frontend-compatible), no AI/STT/TTS/LLM, no real emails,
notifications or background scheduling, no plaintext passwords or
hardcoded secrets, no fake data, no changes to the three core features'
workflow/transition behavior beyond the specified semantics, and Phase 3
not begun.

---

## 2. Correction #1 — Immutable historical daily report snapshots (retained)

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
`generate_report` applies a **creation cutoff**: a task appears in a report
for date *D* only if it was created before the local end of *D* (computed
with `local_day_end_utc` in the elderly's zone). A task created after a
report date can never appear in that earlier report — in either provisional
or finalized form.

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

**Interpretation decisions taken (flagged for confirmation):**
1. **Recorded completions win over the creation cutoff** — a task with a
   completion recorded for date *D* appears in *D*'s report even if the task
   row was created later (only possible via explicit backdating); the cutoff
   excludes only never-completed late-created tasks.
2. **Amendments are free-text** (`reason` + author + timestamp), not a
   structured diff.
3. **Future local dates cannot be finalized** (422).
4. **Immutability is enforced at the service/API layer** (insert-only; no
   update or delete path exists anywhere in the API). No DB triggers.

**Tests:** 11 in `backend/tests/test_reports.py` (immutability vs
edit/deactivate/delete, missed-task rows, creation cutoff, elder-local
finalization, repeat-finalize 409, auth matrix, future-date 422, amendment
history, frozen list summaries, payload structure).

---

## 3. Correction #2 — Truthful appointment status labels

### Problem
The workflow moves to the internal stage `requestSent` when the elderly
person says Yes, and a user-facing label could imply an email had been
dispatched — although **no email exists in this backend at all**.

### What changed

`app/schemas/appointments.py` now derives a **truthful, frontend-compatible
display status** from persisted state on every cycle response:

| Field | Meaning |
| --- | --- |
| `display_status` | Machine key: `day1_reminder`, `day3_question`, `no_response`, `request_declined`, **`ready_to_send`**, `not_sent`, `email_sent`, `awaiting_doctor_reply`, `confirmed`, `booked_directly` |
| `display_label` | Human label; for a consented request exactly **"Appointment request ready to send"** |
| `email_sent` | `true` **only** when `request_status == sent` (provider-confirmed) — always `false` in this phase |

Rules enforced and tested:

- **Consent and email delivery are separate states** — `consent` (`yes`/`no`/
  `no_response`/`pending`) vs `request_status` (`none` → `ready_to_send`;
  `sent` reserved for a future provider that confirms delivery). Saying Yes
  sets `request_status = ready_to_send`, **never** `sent`.
- **"Email sent" appears only when `request_status == sent`** — no endpoint
  in this phase can produce `sent` (the former `/send-request` route stays
  removed and 404s), so no response, event or notification ever claims a
  dispatched email. Guarded by a dedicated test that walks the whole
  workflow and asserts the implication `label == "Email sent" ⇒
  request_status == sent`.
- **Doctor confirmation is separate from email delivery** — `stage =
  confirmed` is reachable only via a recorded doctor reply, while
  `request_status` remains `ready_to_send` and `email_sent` stays `false`.
- **Existing workflow preserved** — stage names, `VALID_TRANSITIONS` and all
  action endpoints are untouched (the frontend's `cycleTransitions.ts`
  table still matches exactly); only *derived* display fields were added.
- No backend-generated text (notifications, event details) says an email was
  sent.

**Frontend note (locked constraint):** `src/i18n/translations.ts` still
contains the demo string `'ap.stageYesTitle': 'Request email sent
(simulated)'`. The frontend may not be modified in this round, so the fix is
delivered as API fields (`display_status`/`display_label`/`email_sent`) ready
for the frontend to render; wiring them requires a frontend change in a
later phase. The backend itself never emits that label.

**Tests:** 3 new in `test_appointments.py` — consent-yes label wording, the
display mapping across every stage, and the "no Email sent without provider
confirmation" sweep (responses + history list + event log).

---

## 4. Correction #3 — Asia/Kolkata default timezone

| Requirement | Implementation |
| --- | --- |
| New accounts default to `Asia/Kolkata` | `config.TIMEZONE` default → `Asia/Kolkata`; `users.timezone` Python default + column `server_default` → `Asia/Kolkata`; `.env`/`.env.example` updated; registration writes `settings.timezone` |
| Users can select another valid IANA zone | `PUT /profiles/elderly/{id} {"timezone": ...}` — validated by `zoneinfo` (any valid IANA name accepted) |
| Timestamps stored in UTC | unchanged — all instants are naive UTC |
| Daily tasks/reports use the elderly person's local zone | unchanged mechanism (`today_for_profile_owner`, `local_day_end_utc`, snapshot `timezone`) |
| Caregivers see the elderly person's local calendar day | unchanged — default dates resolve through the **profile owner's** zone regardless of caller |
| Existing accounts retain their zone | no data migration; only the *column default* changed (see §5) — verified: all 15 dev-DB rows byte-identical after the migration, and a test pins that a UTC-era account stays `UTC` when a new account registers as `Asia/Kolkata` |
| Stored dates never rewritten | unchanged — zone changes affect only future "today" resolution; tested live and in pytest |
| Invalid zone names rejected | `is_valid_timezone` validator on profile create **and** update → 422 with an `Asia/Kolkata` hint; unit-tested |
| Timezone controlled by the profile owner | new 403 for non-owners in `PUT /profiles/elderly/{id}` (see §4/§5) — a caregiver changing `timezone` is rejected, mixed payloads are rejected as a whole |

Test-fixture note: shared fixtures pin their elder to `UTC` explicitly (one
owner `PUT`) so date-sensitive tests stay deterministic regardless of the
new default; `tests/conftest.py` pins `TIMEZONE=Asia/Kolkata` so the suite
never depends on a developer's `.env`.

**Tests:** `test_timezones.py` now 11 — including new
`test_registration_defaults_timezone_to_asia_kolkata` (asserts the *code
default* via `Settings.model_fields` too), `test_new_accounts_default_zone_drives_local_day`,
`test_existing_accounts_keep_their_timezone`, invalid-zone-on-create, plus
the updated fallback-chain test (app default → ultimate UTC fallback via
monkeypatch).

---

## 5. Correction #4 — Owner-only caregiver access granting

| # | Rule | Mechanism | Test |
| --- | --- | --- | --- |
| 1 | Only the owner grants caregiver access | `POST /profiles/elderly/{id}/caregivers` checks `profile.user_id == user.id` → 403 otherwise | `test_only_profile_owner_can_grant_caregiver_access` |
| 2 | Caregivers access only authorized profiles | every route resolves access through `user_can_access_profile` | `test_linked_caregiver_is_scoped_to_authorized_profiles` |
| 3 | Caregivers cannot invite/grant more caregivers | same owner check → 403 (detail: "own account") | rule-1 test (caregiver attempt) |
| 4 | Unauthorized users cannot reach another family's records | 403 on profile/tasks/reports/appointments for stranger families; 401 unauthenticated | `test_unauthorized_users_cannot_access_other_family_records` |
| 5 | Unauthorized linking attempts rejected | stranger/401 paths hit the access check before any write | rule-1 test |
| 6 | Existing legitimate links stay intact | after failed grant attempts the original link still reads 200 and can create tasks; the rogue account gains nothing | `test_existing_link_survives_failed_unauthorized_attempts` |
| 7 | Caregivers cannot change ownership/security settings | `ElderlyProfileUpdate` exposes no `user_id`/`email`/`password` (Pydantic ignores extras) — ownership row and credentials verified untouched after smuggling attempts; original login still works | `test_caregiver_cannot_change_ownership_or_security` |
| 8 | Timezone owner-controlled | **new**: `PUT /profiles/elderly/{id}` returns 403 when a non-owner sends `timezone` (whole request rejected, nothing applied) | `test_caregiver_cannot_change_timezone` |
| 9 | Caregiver task-management permissions kept | caregiver can still create/edit/complete/undo/delete tasks, edit ordinary profile details, read and finalize reports | `test_caregiver_keeps_task_management_permissions` |

Plus `test_owner_can_change_timezone_to_any_valid_iana` (four valid zones
accepted, local day follows, stored dates untouched).

**Tests:** new `tests/test_permissions.py` with 8 tests covering the matrix.

---

## 6. Database migration details

| Migration | Round | Change | Safety |
| --- | --- | --- | --- |
| `16330c61daaf` initial schema | Phase 1 | 11 tables | — |
| `687b74f0ee52` users.timezone | review round | additive column, `server_default 'UTC'` | non-destructive |
| `62c5fbe93494` report snapshots + amendments | correction #1 | two brand-new tables, indexes, unique constraint, FKs | **Non-destructive** — no existing table/column/row touched |
| **`6fde28833ae0` default zone → Asia/Kolkata** | **correction #3** | changes **only** the `users.timezone` column default `'UTC'` → `'Asia/Kolkata'` | **Non-destructive** — explained *before* applying (see below) |

**Pre-application explanation of `6fde28833ae0` (as required):** SQLite has
no `ALTER COLUMN SET DEFAULT`, so Alembic's batch mode rebuilds the `users`
table, copying every row verbatim. No row is inserted, deleted or edited,
**existing accounts keep their current timezone values**, no stored date or
timestamp is converted; the new default applies only to future rows inserted
without an explicit zone. Downgrade restores `'UTC'` the same way.

**Proof actually executed:**
- Before/after snapshots of all 15 dev-DB users: `id`, `email`, `timezone`,
  `created_at` **byte-identical** (existing `UTC`/`Asia/Kolkata` values all
  retained).
- Column DDL after: `timezone VARCHAR(40) DEFAULT 'Asia/Kolkata' NOT NULL`.
- The rebuilt table kept its unique email index (`ix_users_email`,
  `unique=1`) and all 14 tables remain.
- `alembic current` = `6fde28833ae0 (head)`.
- Tests use `create_all` (carried limitation) — the model carries the same
  `server_default`, so both paths agree.

---

## 7. Files changed

**Correction #1 (retained):** `app/models/report.py` (new),
`app/models/__init__.py`, `app/timezones.py` (`local_day_end_utc`),
`app/services/reports.py` (new), `app/services/routines.py`,
`app/schemas/routines.py`, `app/routes/routines.py`,
`alembic/versions/62c5fbe93494_*.py`, `tests/test_reports.py` (new),
`tests/test_tasks.py` (2 updated expectations).

**Corrections #2–#4 (this report's round):**

| File | Change |
| --- | --- |
| `app/schemas/appointments.py` | `cycle_display()` mapping + `display_status` / `display_label` / `email_sent` computed fields |
| `app/routes/profiles.py` | owner-only `timezone` change (403 for non-owners) |
| `app/config.py` | `TIMEZONE` default `UTC` → `Asia/Kolkata` |
| `app/models/user.py` | `users.timezone` default + `server_default` → `Asia/Kolkata` |
| `app/timezones.py` | docstring: fallback default is `Asia/Kolkata` |
| `alembic/versions/6fde28833ae0_*.py` | **new** — column-default migration (hand-written; autogenerate doesn't compare `server_default` on SQLite) |
| `backend/.env`, `backend/.env.example` | `TIMEZONE=Asia/Kolkata` |
| `tests/conftest.py` | pin `TIMEZONE=Asia/Kolkata` (hermetic suite) |
| `tests/helpers.py` | fixture elders pinned to `UTC` (deterministic dates) |
| `tests/test_timezones.py` | updated 2, added 2 (+ invalid-on-create) |
| `tests/test_appointments.py` | +3 status-distinction tests |
| `tests/test_permissions.py` | **new** — 8 permission-matrix tests |
| `backend/README.md` | env default, timezone strategy, display-status table, owner-only PUT, migration list, test list |

`src/`, `package.json`, `index.html`: **not modified** (verified by
`git diff HEAD`).

---

## 8. Automated test results

Executed with `.\.venv\Scripts\python.exe -m pytest -q` from `backend/`:

```
96 passed, 1 warning in 108.60s (0:01:48)
```

| File | Tests | Focus |
| --- | --- | --- |
| `test_appointments.py` | 17 (+3) | state machine, **truthful display statuses, no-`sent`-ever sweep** |
| `test_permissions.py` **(new)** | 8 | owner-only grants, scopes, delegation, ownership/security, timezone 403, kept permissions |
| `test_profiles.py` | 16 | profiles, owner-only linking matrix, doctors |
| `test_timezones.py` | 11 (+2) | IANA validation, **Asia/Kolkata default**, local-day resolution, existing accounts keep zone, stored dates |
| `test_tasks.py` | 11 | tasks, completion/undo, provisional reports |
| `test_reports.py` | 11 | immutable snapshots, finalization, amendments |
| `test_conversations.py` | 9 | storage only, no generated replies |
| `test_auth.py` | 8 | register/login/tokens/hash |
| `test_health.py` | 5 | health/CORS/docs (Phase 1) |

The single warning is the pre-existing upstream Starlette/httpx deprecation
(no functional impact). No test was claimed without execution.

---

## 9. Live API verification results

Executed against a real uvicorn server (`127.0.0.1:8000`) with
`smoke_corrections_234.py`:

```
=== 43/43 checks passed ===
```

**Correction #2 (16 checks):** day1 display; Yes → `ready_to_send` +
stage `requestSent` + label **"Appointment request ready to send"** +
`email_sent: false` + consent separate; `/send-request` → 404; awaiting and
confirmed labels with `request_status` still `ready_to_send`; declined /
booked-directly / restart labels; no cycle anywhere claims `sent` or
"Email sent"; list endpoint carries the display fields.

**Correction #3 (7 checks):** new account `timezone == Asia/Kolkata`; its
checklist default day equals the **IST** date; invalid zone → 422; valid
other zone accepted; existing UTC account stays `UTC` when a new account
registers; stored completion date unchanged across a zone change.

**Correction #4 (20 checks):** caregiver/stranger grants → 403, unauth →
401; linked caregiver reads own profile but is 403 on another family;
stranger blocked on tasks/reports/appointments; caregiver `timezone` → 403
and value unchanged, owner → 200; smuggled `user_id`/`email`/`password`
ignored (profile email unchanged, original login works); caregiver creates/
edits/completes/finalizes/deletes successfully; legitimate link intact after
failed attempts; rogue account gains nothing (403).

Additionally the migration itself was verified live (before/after data
snapshots, §6). Server logs showed only expected status codes.

---

## 10. Remaining risks and limitations

1. **The locked frontend still shows its own demo label** —
   `'ap.stageYesTitle': 'Request email sent (simulated)'` in
   `src/i18n/translations.ts`. The truthful labels exist in the API
   (`display_status`/`display_label`) but wiring them requires a frontend
   change, prohibited this round.
2. **No automatic finalization** — no scheduler exists (by instruction); a
   day stays provisional until someone calls the finalize endpoint.
3. **Immutability is application-level** — direct DB writes could still
   alter a snapshot (no triggers); acceptable for the prototype.
4. **Amendments are free-text** — no structured correction payload.
5. **Timezone default is env-overridable** — deployments can still set
   `TIMEZONE` to something else; accounts inherit whatever the deployment
   configures (the shipped default is `Asia/Kolkata`).
6. **Caregivers can still edit ordinary profile details** (age, phone,
   address, notes, name, language) and manage tasks/reports by design — only
   timezone, ownership and credentials are locked down.
7. Carried: no frontend API wiring; SQLite only; tests use `create_all`
   (migrations verified manually); suite ~109 s due to bcrypt cost 12;
   upstream Starlette httpx warning; no refresh tokens/rate limiting; no
   pagination.

---

## 11. Decisions that may need human confirmation

1. **Correction #1 interpretations** (§2): completion-over-cutoff rule,
   free-text amendments, future-date rejection, application-level
   immutability.
2. **Test fixtures pin `UTC`** and `conftest` pins `TIMEZONE=Asia/Kolkata`
   for determinism — product behavior itself is unaffected.
3. **`backend/.env` was updated** to `TIMEZONE=Asia/Kolkata` (local,
   git-ignored) so the running dev server matches the new default.
4. Carried from earlier rounds: owner-only caregiver granting confirmation,
   and where a future email provider flips `ready_to_send → sent`.

---

**All four corrections are complete and verified. Awaiting review.
Phase 3 has not been started.**
