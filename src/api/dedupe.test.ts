import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isDuplicateDoctor } from './dedupe.ts'
import type { DoctorContact, DoctorCreateInput } from './types.ts'

const stored: DoctorContact[] = [
  {
    id: 5,
    name: 'Dr. S. Sen',
    specialty: 'Cardiology',
    clinic: 'City Heart Clinic',
    email: 'dr.sen@example.com',
    phone: '022 1234',
  },
]

const sameDoctor: DoctorCreateInput = {
  name: 'Dr. S. Sen',
  specialty: 'Cardiology',
  clinic: 'City Heart Clinic',
  email: 'dr.sen@example.com',
  phone: '022 1234',
}

test('an exact match on every stored field is a duplicate', () => {
  assert.equal(isDuplicateDoctor(stored, sameDoctor), true)
})

test('normalization ignores case, padding and repeated whitespace', () => {
  assert.equal(
    isDuplicateDoctor(stored, {
      ...sameDoctor,
      name: '  dr.  s.   sen ',
      clinic: 'city heart  clinic',
      email: 'DR.SEN@example.com',
    }),
    true,
  )
})

test('a different phone or clinic is a different contact, not a duplicate', () => {
  assert.equal(isDuplicateDoctor(stored, { ...sameDoctor, phone: '022 9999' }), false)
  assert.equal(isDuplicateDoctor(stored, { ...sameDoctor, clinic: 'Sunrise Clinic' }), false)
})

test('a different name or specialty is never a duplicate', () => {
  assert.equal(isDuplicateDoctor(stored, { ...sameDoctor, name: 'Dr. R. Roy' }), false)
  assert.equal(isDuplicateDoctor(stored, { ...sameDoctor, specialty: 'Neurology' }), false)
})

test('an empty doctor list never contains a duplicate', () => {
  assert.equal(isDuplicateDoctor([], sameDoctor), false)
  assert.equal(isDuplicateDoctor([], { ...sameDoctor, name: '' }), false)
})

test('empty optional fields compare equal to stored empties', () => {
  const bare: DoctorContact = {
    id: 9,
    name: 'Dr. Bare',
    specialty: '',
    clinic: '',
    email: '',
    phone: '',
  }
  assert.equal(
    isDuplicateDoctor([bare], {
      name: 'dr. bare',
      specialty: '  ',
      clinic: '',
      email: '',
      phone: '',
    }),
    true,
  )
})
