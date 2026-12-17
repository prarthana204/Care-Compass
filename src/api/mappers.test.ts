import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  toAuthUser,
  toCaregiver,
  toDoctor,
  toLanguage,
  toProfile,
  toProfileCreateBody,
  toProfileList,
  toRegisterBody,
  toRole,
} from './mappers.ts'
import type { WireElderlyProfile, WireUser } from './types.ts'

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
