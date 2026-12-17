import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ApiError, describeApiError, networkError, parseErrorBody } from './errors.ts'
import type { TranslationKey } from '../i18n/translations.ts'

/** Identity translator: the key itself is the assertion handle. */
const t = (key: TranslationKey): string => key

test('string detail is preserved (401/403/404/409 contract)', () => {
  const unauthorized = parseErrorBody(401, { detail: 'Not authenticated' })
  assert.equal(unauthorized.status, 401)
  assert.equal(unauthorized.detail, 'Not authenticated')
  assert.equal(unauthorized.isNetworkError, false)

  const forbidden = parseErrorBody(403, { detail: 'You are not authorized to access this profile' })
  assert.equal(forbidden.detail, 'You are not authorized to access this profile')

  const notFound = parseErrorBody(404, { detail: 'Elderly profile not found' })
  assert.equal(notFound.detail, 'Elderly profile not found')

  const conflict = parseErrorBody(409, { detail: 'An account with this email already exists' })
  assert.equal(conflict.detail, 'An account with this email already exists')
})

test('422 array detail becomes a joined message plus per-field errors', () => {
  const body = {
    detail: [
      { loc: ['body', 'password'], msg: 'String should have at least 8 characters', type: 'string_too_short' },
      { loc: ['body', 'email'], msg: 'value is not a valid email address', type: 'value_error' },
    ],
  }
  const error = parseErrorBody(422, body)
  assert.equal(error.status, 422)
  assert.match(error.detail, /at least 8 characters/)
  assert.match(error.detail, /valid email/)
  assert.equal(error.fieldErrors.password, 'String should have at least 8 characters')
  assert.equal(error.fieldErrors.email, 'value is not a valid email address')
})

test('nested 422 loc uses the last string segment as the field key', () => {
  const error = parseErrorBody(422, {
    detail: [{ loc: ['body', 'age'], msg: 'Input should be less than or equal to 130', type: 'greater_than_equal' }],
  })
  assert.equal(error.fieldErrors.age, 'Input should be less than or equal to 130')
})

test('missing or non-JSON bodies fall back to a status-based message', () => {
  // A gateway error page (no JSON at all) still yields a usable message.
  assert.match(parseErrorBody(502, null).detail, /502/)
  assert.equal(parseErrorBody(401, '<html>gateway error</html>').detail, 'Not authenticated')
  assert.equal(parseErrorBody(409, { detail: '' }).detail, 'Conflicting request')
})

test('network failures carry status 0 and the network flag', () => {
  const error = networkError()
  assert.equal(error.status, 0)
  assert.equal(error.isNetworkError, true)
  assert.ok(error instanceof ApiError)
  assert.ok(error instanceof Error)
})

test('describeApiError maps statuses to localized keys', () => {
  assert.equal(describeApiError(networkError(), t), 'api.errNetwork')
  assert.equal(describeApiError(parseErrorBody(401, { detail: 'Not authenticated' }), t), 'api.errUnauthorized')
  assert.equal(describeApiError(parseErrorBody(403, { detail: 'nope' }), t), 'api.errForbidden')
  assert.equal(describeApiError(parseErrorBody(404, { detail: 'gone' }), t), 'api.errNotFound')
  assert.equal(describeApiError(parseErrorBody(409, { detail: 'conflict' }), t), 'api.errConflict')
  assert.equal(
    describeApiError(parseErrorBody(422, { detail: [{ loc: ['body', 'x'], msg: 'bad', type: 't' }] }), t),
    'api.errValidation',
  )
  // Unknown non-ApiError values are generic; 5xx without detail too.
  assert.equal(describeApiError(new Error('boom'), t), 'api.errUnexpected')
  assert.equal(describeApiError(parseErrorBody(500, null), t), 'api.errUnexpected')
})

test('describeApiError keeps an explicit backend detail when no key matches', () => {
  assert.equal(
    describeApiError(parseErrorBody(400, { detail: 'Unknown answer' }), t),
    'Unknown answer',
  )
})
