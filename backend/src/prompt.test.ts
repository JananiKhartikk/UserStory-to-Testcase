import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildPrompt } from './prompt'
import { GenerateRequestSchema } from './schemas'

const requiredFields = {
  storyTitle: 'Create a report',
  acceptanceCriteria: 'The report is downloadable'
}

test('summary is optional in the generation request', () => {
  assert.equal(GenerateRequestSchema.safeParse(requiredFields).success, true)
  assert.equal(
    GenerateRequestSchema.safeParse({ ...requiredFields, summary: 'A short overview' }).success,
    true
  )
  assert.equal(
    GenerateRequestSchema.safeParse({ ...requiredFields, summary: '' }).success,
    true
  )
  assert.equal(GenerateRequestSchema.safeParse({ summary: 'Only a summary' }).success, false)
})

test('buildPrompt preserves existing sections when summary is omitted or blank', () => {
  const prompt = buildPrompt({
    ...requiredFields,
    description: 'Users can download the report',
    additionalInfo: 'CSV format'
  })

  assert.match(prompt, /Story Title: Create a report/)
  assert.match(prompt, /Acceptance Criteria:\nThe report is downloadable/)
  assert.match(prompt, /Description:\nUsers can download the report/)
  assert.match(prompt, /Additional Information:\nCSV format/)
  assert.doesNotMatch(prompt, /Summary:/)

  const blankSummaryPrompt = buildPrompt({ ...requiredFields, summary: '  ' })
  assert.doesNotMatch(blankSummaryPrompt, /Summary:/)
})

test('buildPrompt adds a trimmed Summary section when provided', () => {
  const prompt = buildPrompt({ ...requiredFields, summary: '  A concise overview  ' })

  assert.match(prompt, /Story Title: Create a report\n\nSummary:\nA concise overview/)
  assert.match(prompt, /Acceptance Criteria:\nThe report is downloadable/)
})
