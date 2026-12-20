import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  sortChecklistTasks,
  toAuthUser,
  toCaregiver,
  toCaregiverLinkBody,
  toChecklist,
  toCompletion,
  toCompletionAction,
  toDoctor,
  toDoctorCreateBody,
  toLanguage,
  toProfile,
  toProfileCreateBody,
  toProfileList,
  toProfileUpdateBody,
  toRegisterBody,
  toReport,
  toReportStatus,
  toReportSummaryEntry,
  toRole,
  toSchedule,
  toScheduleCreateBody,
  toScheduleList,
  toScheduleUpdateBody,
  toTaskCreateBody,
  toTaskUpdateBody,
  toUtcInstant,
} from './mappers.ts'
import type {
  WireChecklist,
  WireCompletionAction,
  WireElderlyProfile,
  WireReport,
  WireReportSummaryEntry,
  WireSchedule,
  WireTask,
  WireUser,
} from './types.ts'

const wireUser: WireUser = {
  id: 7,
  email: 'asha@example.com',
  name: 'Asha Devi',
  role: 'elderly',
  language: 'hi',
  phone: '9876543210',
  timezone: 'Asia/Kolkata',
}

test('toAuthUser converts the wire user to camelCase domain shape', () => {
  const user = toAuthUser(wireUser)
  assert.deepEqual(user, {
    id: 7,
    email: 'asha@example.com',
    name: 'Asha Devi',
    role: 'elderly',
    language: 'hi',
    phone: '9876543210',
    timezone: 'Asia/Kolkata',
  })
})

test('toRole and toLanguage narrow free-form backend strings safely', () => {
  assert.equal(toRole('caregiver'), 'caregiver')
  assert.equal(toRole('elderly'), 'elderly')
  assert.equal(toRole('something-else'), 'elderly') // defensive fallback
  assert.equal(toLanguage('hi'), 'hi')
  assert.equal(toLanguage('bn'), 'bn')
  assert.equal(toLanguage('en'), 'en')
  assert.equal(toLanguage('fr'), 'en')
})

test('toProfile maps snake_case fields and nested contacts', () => {
  const wire: WireElderlyProfile = {
    id: 3,
    name: 'Asha Devi',
    email: 'asha@example.com',
    language: 'bn',
    timezone: 'Asia/Kolkata',
    age: 78,
    phone: '9876543210',
    address: '12 River Road',
    notes: 'Demo family',
    caregivers: [
      { id: 11, name: 'Ravi Kumar', email: 'ravi@example.com', phone: '111', relationship: 'son' },
    ],
    doctors: [
      { id: 5, name: 'Dr. Sen', specialty: 'Cardiology', clinic: 'City Hospital', email: 'dr@example.com', phone: '0221' },
    ],
    created_at: '2026-12-17T08:00:00',
  }

  const profile = toProfile(wire)
  assert.equal(profile.id, 3)
  assert.equal(profile.language, 'bn')
  assert.equal(profile.createdAt, '2026-12-17T08:00:00') // created_at → createdAt
  assert.equal(profile.caregivers[0].relationship, 'son')
  assert.equal(profile.doctors[0].specialty, 'Cardiology')
  assert.ok(!('created_at' in profile), 'snake_case key must not leak into the domain object')
})

test('toProfile tolerates a null age', () => {
  const wire: WireElderlyProfile = {
    id: 4,
    name: 'No Age',
    email: 'x@example.com',
    language: 'en',
    timezone: 'UTC',
    age: null,
    phone: '',
    address: '',
    notes: '',
    caregivers: [],
    doctors: [],
    created_at: '2026-12-17T08:00:00',
  }
  const profile = toProfile(wire)
  assert.equal(profile.age, null)
  assert.deepEqual(profile.caregivers, [])
  assert.deepEqual(profile.doctors, [])
})

test('toProfileList maps every entry and an empty array', () => {
  assert.deepEqual(toProfileList([]), [])
  const one: WireElderlyProfile = {
    id: 9,
    name: 'A',
    email: 'a@example.com',
    language: 'en',
    timezone: 'UTC',
    age: 70,
    phone: '',
    address: '',
    notes: '',
    caregivers: [],
    doctors: [],
    created_at: '2026-12-17T08:00:00',
  }
  assert.equal(toProfileList([one, one]).length, 2)
})

test('toCaregiver and toDoctor rename nothing but keep the wire fields aligned', () => {
  const caregiver = toCaregiver({ id: 1, name: 'R', email: 'r@example.com', phone: '1', relationship: 'son' })
  assert.deepEqual(Object.keys(caregiver).sort(), ['email', 'id', 'name', 'phone', 'relationship'])
  const doctor = toDoctor({ id: 2, name: 'D', specialty: '', clinic: '', email: '', phone: '' })
  assert.deepEqual(Object.keys(doctor).sort(), ['clinic', 'email', 'id', 'name', 'phone', 'specialty'])
})

test('toProfileCreateBody omits fields that were not provided', () => {
  assert.deepEqual(toProfileCreateBody({}), {})
  assert.deepEqual(toProfileCreateBody({ name: 'Asha', age: 78 }), { name: 'Asha', age: 78 })
  assert.deepEqual(toProfileCreateBody({ phone: '9876543210', address: 'x', notes: 'n' }), {
    phone: '9876543210',
    address: 'x',
    notes: 'n',
  })
})

test('toRegisterBody carries the account fields and chosen language', () => {
  const body = toRegisterBody(
    { email: 'a@example.com', password: 'secret123', name: 'Asha', role: 'elderly' },
    'bn',
  )
  assert.deepEqual(body, {
    email: 'a@example.com',
    password: 'secret123',
    name: 'Asha',
    role: 'elderly',
    language: 'bn',
  })
})

// ---------------------------------------------------------------------------
// Stage 1: profile update, schedules, doctors, caregiver linking
// ---------------------------------------------------------------------------

const wireSchedule: WireSchedule = {
  id: 21,
  elderly_profile_id: 3,
  frequency: 'monthly',
  day_of_month: 7,
  time: '10:30',
  reason: 'BP check',
  created_at: '2026-12-18T09:00:00',
}

test('toProfileUpdateBody omits fields that were not provided', () => {
  assert.deepEqual(toProfileUpdateBody({}), {})
  assert.deepEqual(toProfileUpdateBody({ name: 'Asha', phone: '999' }), {
    name: 'Asha',
    phone: '999',
  })
})

test('toProfileUpdateBody omits an empty age instead of sending 0 (D6)', () => {
  assert.deepEqual(toProfileUpdateBody({ age: null }), {})
  assert.deepEqual(toProfileUpdateBody({ name: 'A', age: null }), { name: 'A' })
  assert.deepEqual(toProfileUpdateBody({ age: 78 }), { age: 78 })
})

test('toProfileUpdateBody keeps timezone and notes as provided', () => {
  assert.deepEqual(toProfileUpdateBody({ timezone: 'Asia/Kolkata', notes: 'n' }), {
    timezone: 'Asia/Kolkata',
    notes: 'n',
  })
})

test('toSchedule converts snake_case fields and narrows the frequency', () => {
  const schedule = toSchedule(wireSchedule)
  assert.deepEqual(schedule, {
    id: 21,
    elderlyProfileId: 3,
    frequency: 'monthly',
    dayOfMonth: 7,
    time: '10:30',
    reason: 'BP check',
    createdAt: '2026-12-18T09:00:00',
  })
  assert.equal(toSchedule({ ...wireSchedule, frequency: 'weekly' }).frequency, 'weekly')
  assert.equal(toSchedule({ ...wireSchedule, frequency: 'other' }).frequency, 'monthly')
})

test('toScheduleList maps every entry and an empty array', () => {
  assert.deepEqual(toScheduleList([]), [])
  assert.equal(toScheduleList([wireSchedule, wireSchedule]).length, 2)
})

test('toScheduleCreateBody and toScheduleUpdateBody build snake_case bodies', () => {
  const input = { frequency: 'monthly' as const, dayOfMonth: 7, time: '10:30', reason: 'BP' }
  assert.deepEqual(toScheduleCreateBody(input), {
    frequency: 'monthly',
    day_of_month: 7,
    time: '10:30',
    reason: 'BP',
  })
  assert.deepEqual(toScheduleUpdateBody(input), toScheduleCreateBody(input))
})

test('toDoctorCreateBody builds the append-only doctor payload', () => {
  assert.deepEqual(
    toDoctorCreateBody({ name: 'Dr. Sen', specialty: '', clinic: '', email: '', phone: '' }),
    { name: 'Dr. Sen', specialty: '', clinic: '', email: '', phone: '' },
  )
})

test('toCaregiverLinkBody renames the email field to caregiver_email', () => {
  assert.deepEqual(toCaregiverLinkBody({ caregiverEmail: 'c@example.com', relationship: 'son' }), {
    caregiver_email: 'c@example.com',
    relationship: 'son',
  })
})

// ---------------------------------------------------------------------------
// Daily-routine tasks (Phase 3 Stage 2)
// ---------------------------------------------------------------------------

const wireTaskDone: WireTask = {
  id: 5,
  elderly_profile_id: 14,
  title: 'Take blood-pressure medicine',
  time_label: '8:00 AM',
  notes: 'One tablet, after breakfast.',
  minutes: 480,
  active: true,
  completed: true,
  completion: {
    id: 11,
    task_id: 5,
    completed_date: '2026-12-20',
    reported_at: '2026-12-20T10:30:00',
    verification_status: 'self_reported',
  },
}

const wireTaskPending: WireTask = {
  id: 6,
  elderly_profile_id: 14,
  title: 'Eat breakfast',
  time_label: '8:30 AM',
  notes: '',
  minutes: 510,
  active: true,
  completed: false,
  completion: null,
}

test('toTaskCreateBody always sends minutes and active:true', () => {
  assert.deepEqual(
    toTaskCreateBody({ title: 'Walk', timeLabel: '9:30 AM', notes: '', minutes: 570 }),
    { title: 'Walk', time_label: '9:30 AM', notes: '', minutes: 570, active: true },
  )
})

test('toTaskUpdateBody always carries minutes and never sends active', () => {
  const body = toTaskUpdateBody({
    title: 'Walk',
    timeLabel: 'Through the day',
    notes: 'sip often',
    minutes: 1440,
  })
  assert.deepEqual(body, {
    title: 'Walk',
    time_label: 'Through the day',
    notes: 'sip often',
    minutes: 1440,
  })
  assert.equal('active' in body, false)
})

test('toUtcInstant normalizes naive backend UTC timestamps', () => {
  assert.equal(toUtcInstant('2026-12-20T10:30:00'), '2026-12-20T10:30:00Z')
  assert.equal(toUtcInstant('2026-12-20T10:30:00.123456'), '2026-12-20T10:30:00.123456Z')
  assert.equal(toUtcInstant('2026-12-20T10:30:00Z'), '2026-12-20T10:30:00Z')
  assert.equal(toUtcInstant('2026-12-20T10:30:00+05:30'), '2026-12-20T10:30:00+05:30')
  assert.equal(toUtcInstant(''), '')
})

test('toCompletion maps the record, normalizes reported_at and narrows status', () => {
  const completion = toCompletion(wireTaskDone.completion!)
  assert.deepEqual(completion, {
    id: 11,
    taskId: 5,
    completedDate: '2026-12-20',
    reportedAt: '2026-12-20T10:30:00Z',
    verificationStatus: 'self_reported',
  })
  // An unexpected status must never be rendered as independently verified.
  assert.equal(
    toCompletion({ ...wireTaskDone.completion!, verification_status: 'something-else' })
      .verificationStatus,
    'self_reported',
  )
})

test('toChecklist maps the day, backend counts and nested tasks', () => {
  const wire: WireChecklist = {
    date: '2026-12-20',
    tasks: [wireTaskDone, wireTaskPending],
    completed_count: 1,
    active_count: 2,
  }
  const checklist = toChecklist(wire)
  assert.equal(checklist.date, '2026-12-20')
  assert.equal(checklist.completedCount, 1)
  assert.equal(checklist.activeCount, 2)
  assert.equal(checklist.tasks.length, 2)
  assert.equal(checklist.tasks[0].id, 5)
  assert.equal(checklist.tasks[0].completed, true)
  assert.equal(checklist.tasks[0].completion?.reportedAt, '2026-12-20T10:30:00Z')
  assert.equal(checklist.tasks[0].elderlyProfileId, 14)
  assert.equal(checklist.tasks[1].completion, null)
})

test('toCompletionAction maps created and undone server responses', () => {
  const created: WireCompletionAction = {
    task_id: 5,
    date: '2026-12-20',
    completed: true,
    completion: wireTaskDone.completion!,
    created: true,
    undone: false,
  }
  const result = toCompletionAction(created)
  assert.equal(result.taskId, 5)
  assert.equal(result.date, '2026-12-20')
  assert.equal(result.completed, true)
  assert.equal(result.created, true)
  assert.equal(result.undone, false)
  assert.equal(result.completion?.reportedAt, '2026-12-20T10:30:00Z')

  const undone: WireCompletionAction = {
    task_id: 6,
    date: '2026-12-20',
    completed: false,
    completion: null,
    created: false,
    undone: true,
  }
  const undoneResult = toCompletionAction(undone)
  assert.equal(undoneResult.completion, null)
  assert.equal(undoneResult.undone, true)
})

test('sortChecklistTasks orders by minutes then id without mutating input', () => {
  const base = {
    elderlyProfileId: 14,
    title: 'Task',
    timeLabel: '8:00 AM',
    notes: '',
    active: true,
    completed: false,
    completion: null,
  }
  const a = { ...base, id: 3, minutes: 600 }
  const b = { ...base, id: 9, minutes: 480 }
  const c = { ...base, id: 2, minutes: 480 }
  const input = [a, b, c]
  const sorted = sortChecklistTasks(input)
  assert.deepEqual(
    sorted.map((task) => task.id),
    [2, 9, 3],
  )
  assert.notEqual(sorted, input)
  assert.deepEqual(
    input.map((task) => task.id),
    [3, 9, 2],
  )
})

// ---------------------------------------------------------------------------
// Daily reports (Phase 3 Stage 3)
// ---------------------------------------------------------------------------

test('toReportStatus narrows the backend status honestly', () => {
  assert.equal(toReportStatus('not_reported'), 'not_reported')
  assert.equal(toReportStatus('verified'), 'verified')
  assert.equal(toReportStatus('self_reported'), 'self_reported')
  // Anything unknown is a completion but may never be shown as verified.
  assert.equal(toReportStatus('reported_by_someone'), 'self_reported')
  assert.equal(toReportStatus(''), 'self_reported')
})

const wireReportFinalized: WireReport = {
  date: '2026-12-19',
  timezone: 'Asia/Kolkata',
  generated_at: '2026-12-19T15:30:00',
  summary: { total: 2, completed: 1, missing: 1, self_reported: 1, verified: 0 },
  rows: [
    {
      task_id: 5,
      title: 'Take blood-pressure medicine',
      time_label: '8:00 AM',
      notes: 'One tablet, after breakfast.',
      status: 'self_reported',
      reported_at: '2026-12-19T02:35:00',
      reported_by: 'Sunita',
      reported_by_user_id: 3,
    },
    {
      task_id: 7,
      title: 'Take diabetes medicine',
      time_label: '8:00 PM',
      notes: '',
      status: 'not_reported',
      reported_at: null,
      reported_by: null,
      reported_by_user_id: null,
    },
  ],
  finalized: true,
  finalized_at: '2026-12-19T16:00:00',
  finalized_by: 'Ravi',
  schema_version: 1,
  content_hash: 'abc123',
  amendments: [
    {
      id: 9,
      report_date: '2026-12-19',
      reason: 'Task added after the fact',
      recorded_by: 'Ravi',
      created_at: '2026-12-19T17:00:00',
    },
  ],
}

test('toReport maps a full snapshot: counts, rows, instants and amendments', () => {
  const report = toReport(wireReportFinalized)
  assert.equal(report.date, '2026-12-19')
  assert.equal(report.timezone, 'Asia/Kolkata')
  assert.equal(report.generatedAt, '2026-12-19T15:30:00Z')
  // Server counts pass through untouched — never recalculated client-side.
  assert.deepEqual(report.summary, {
    total: 2,
    completed: 1,
    missing: 1,
    selfReported: 1,
    verified: 0,
  })
  // Backend row order (minutes, id) is preserved as-is.
  assert.deepEqual(
    report.rows.map((row) => row.taskId),
    [5, 7],
  )
  assert.deepEqual(report.rows[0], {
    taskId: 5,
    title: 'Take blood-pressure medicine',
    timeLabel: '8:00 AM',
    notes: 'One tablet, after breakfast.',
    status: 'self_reported',
    reportedAt: '2026-12-19T02:35:00Z',
    reportedBy: 'Sunita',
    reportedByUserId: 3,
  })
  assert.equal(report.rows[1].status, 'not_reported')
  assert.equal(report.rows[1].reportedAt, null)
  assert.equal(report.finalized, true)
  assert.equal(report.finalizedAt, '2026-12-19T16:00:00Z')
  assert.equal(report.finalizedBy, 'Ravi')
  assert.equal(report.schemaVersion, 1)
  assert.equal(report.contentHash, 'abc123')
  assert.deepEqual(report.amendments, [
    {
      id: 9,
      reportDate: '2026-12-19',
      reason: 'Task added after the fact',
      recordedBy: 'Ravi',
      createdAt: '2026-12-19T17:00:00Z',
    },
  ])
})

test('toReport keeps a provisional snapshot honest (nulls stay null)', () => {
  const provisional: WireReport = {
    ...wireReportFinalized,
    finalized: false,
    finalized_at: null,
    finalized_by: null,
    schema_version: null,
    content_hash: null,
    amendments: [],
    rows: [
      {
        ...wireReportFinalized.rows[0],
        // Only a server-sent `verified` may map to verified.
        status: 'verified',
      },
    ],
    summary: { total: 1, completed: 1, missing: 0, self_reported: 0, verified: 1 },
  }
  const report = toReport(provisional)
  assert.equal(report.finalized, false)
  assert.equal(report.finalizedAt, null)
  assert.equal(report.finalizedBy, null)
  assert.equal(report.schemaVersion, null)
  assert.equal(report.contentHash, null)
  assert.deepEqual(report.amendments, [])
  assert.equal(report.rows[0].status, 'verified')
  // An unknown status on the same shape still never claims verification.
  assert.equal(toReportStatus('done-ish'), 'self_reported')
})

test('toReport maps a day with no activity as an empty provisional report', () => {
  const empty: WireReport = {
    date: '2026-11-01',
    timezone: 'Asia/Kolkata',
    generated_at: '2026-11-01T15:30:00',
    summary: { total: 0, completed: 0, missing: 0, self_reported: 0, verified: 0 },
    rows: [],
    finalized: false,
    finalized_at: null,
    finalized_by: null,
    schema_version: null,
    content_hash: null,
    amendments: [],
  }
  const report = toReport(empty)
  assert.equal(report.rows.length, 0)
  assert.equal(report.summary.total, 0)
  assert.equal(report.finalized, false)
  assert.equal(report.date, '2026-11-01')
})

test('toReportSummaryEntry maps history rows and an empty list', () => {
  const wire: WireReportSummaryEntry[] = [
    { date: '2026-12-19', completed: 3, total: 7, finalized: true },
    { date: '2026-12-18', completed: 2, total: 7, finalized: false },
  ]
  const entries = wire.map(toReportSummaryEntry)
  assert.deepEqual(entries[0], { date: '2026-12-19', completed: 3, total: 7, finalized: true })
  assert.equal(entries[1].finalized, false)
  // An account with no activity/snapshots gets an empty history, not an error.
  assert.deepEqual([].map(toReportSummaryEntry), [])
})
