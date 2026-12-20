import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  toAuthUser,
  toCaregiver,
  toCaregiverLinkBody,
  toDoctor,
  toDoctorCreateBody,
  toLanguage,
  toProfile,
  toProfileCreateBody,
  toProfileList,
  toProfileUpdateBody,
  toRegisterBody,
  toRole,
  toSchedule,
  toScheduleCreateBody,
  toScheduleList,
  toScheduleUpdateBody,
} from './mappers.ts'
import type { WireElderlyProfile, WireSchedule, WireUser } from './types.ts'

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
