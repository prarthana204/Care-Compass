import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demoReportPerson, demoRoutineCompletions, demoRoutineTasks } from './demoRoutine.ts'
import { DEMO_TODAY_ISO } from '../config/app.ts'
import { toReport } from '../api/mappers.ts'
import type { WireReport } from '../api/types.ts'

test('sample report data is fictional and self-contained', () => {
  // The sample describes a fictional person (age 78), never a real profile.
  assert.equal(demoReportPerson.age, 78)
  assert.ok(demoReportPerson.name.length > 0)
  assert.equal(demoRoutineTasks.length, 7)
  // Every simulated completion points at a sample task only — the sample
  // can never reference real task ids from the backend.
  for (const taskId of Object.keys(demoRoutineCompletions)) {
    assert.ok(demoRoutineTasks.some((task) => task.id === taskId), taskId)
  }
  // 3 of the 7 sample tasks are shown as completed, 4 as missed.
  assert.equal(Object.keys(demoRoutineCompletions).length, 3)
})

test('sample report data never mixes into backend report mapping', () => {
  const wire: WireReport = {
    date: '2026-12-20',
    timezone: 'Asia/Kolkata',
    generated_at: '2026-12-20T15:30:00',
    summary: { total: 1, completed: 1, missing: 0, self_reported: 1, verified: 0 },
    rows: [
      {
        task_id: 42,
        title: 'A real backend task',
        time_label: '8:00 AM',
        notes: '',
        status: 'self_reported',
        reported_at: '2026-12-20T02:35:00',
        reported_by: null,
        reported_by_user_id: null,
      },
    ],
    finalized: false,
    finalized_at: null,
    finalized_by: null,
    schema_version: null,
    content_hash: null,
    amendments: [],
  }
  const report = toReport(wire)
  // The mapped report takes its date and rows from the server payload only —
  // never the sample's demo date or sample task ids.
  assert.equal(report.date, '2026-12-20')
  assert.notEqual(report.date, DEMO_TODAY_ISO)
  assert.equal(report.rows.length, 1)
  assert.equal(report.rows[0].taskId, 42)
  // Sample task ids are strings like "task-1"; they never leak into rows.
  assert.ok(
    report.rows.every((row) => !demoRoutineTasks.some((task) => task.id === String(row.taskId))),
  )
})
