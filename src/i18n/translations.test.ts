import { test } from 'node:test'
import assert from 'node:assert/strict'
import { translations, type TranslationKey } from './translations.ts'

/** Every key added or repurposed for the Stage 3 report experience. */
const stage3ReportKeys: TranslationKey[] = [
  'rt.reportDesc',
  'rt.reportSectionTitle',
  'rt.reportPickDate',
  'rt.reportDateHint',
  'rt.reportLoadErrorTitle',
  'rt.reportEmptyTitle',
  'rt.reportEmptyBody',
  'rt.reportNoTasks',
  'rt.reportHistoryTitle',
  'rt.reportHistoryEmpty',
  'rt.reportHistoryCounts',
  'rt.reportStatusProvisional',
  'rt.reportStatusFinalized',
  'rt.reportProvisionalNote',
  'rt.reportGeneratedAt',
  'rt.reportFinalizedMeta',
  'rt.reportAmendments',
  'rt.reportAmendmentMeta',
  'rt.reportFinalize',
  'rt.reportFinalizeConfirmTitle',
  'rt.reportFinalizeConfirmBody',
  'rt.reportFinalizeConfirmAction',
  'rt.reportFinalizedToast',
  'rt.reportFinalizeErrorTitle',
  'rt.reportStatus.reported',
  'rt.reportStatus.reportedBy',
  'rt.reportStatus.verified',
  'rt.reportStatus.missing',
  'rt.sampleLabel',
  'rt.sampleSectionTitle',
  'rt.sampleTitle',
  'rt.sampleDesc',
  'rt.sampleAge',
]

test('every Stage 3 report key exists and is non-empty in all three languages', () => {
  for (const lang of ['en', 'hi', 'bn'] as const) {
    for (const key of stage3ReportKeys) {
      assert.ok(translations[lang][key].trim().length > 0, `${lang}:${key}`)
    }
  }
})

test('placeholders used by the report copy are identical across languages', () => {
  const withPlaceholders: TranslationKey[] = [
    'rt.reportFor',
    'rt.reportGeneratedAt',
    'rt.reportFinalizedMeta',
    'rt.reportAmendmentMeta',
    'rt.reportHistoryCounts',
    'rt.reportFinalizeConfirmBody',
    'rt.reportStatus.reportedBy',
    'rt.reportStatus.verified',
    'rt.sampleAge',
  ]
  const placeholders = (text: string): string[] =>
    [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort()
  for (const key of withPlaceholders) {
    const expected = placeholders(translations.en[key])
    assert.ok(expected.length > 0, key)
    for (const lang of ['hi', 'bn'] as const) {
      assert.deepEqual(placeholders(translations[lang][key]), expected, `${lang}:${key}`)
    }
  }
})
