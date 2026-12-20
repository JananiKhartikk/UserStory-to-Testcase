import assert from 'node:assert/strict'
import { once } from 'node:events'
import express from 'express'
import { after, before, test } from 'node:test'
import { GroqClient } from '../llm/groqClient'
import { generateRouter } from './generate'

const originalGenerateTests = GroqClient.prototype.generateTests
let server: ReturnType<express.Application['listen']>
let endpoint = ''
let lastPrompt: string | undefined

before(async () => {
  GroqClient.prototype.generateTests = async (_systemPrompt, userPrompt) => {
    lastPrompt = userPrompt
    return {
      content: JSON.stringify({
        cases: [{
          id: 'TC-001',
          title: 'Download the report',
          steps: ['Click Download'],
          expectedResult: 'The report downloads',
          category: 'Positive'
        }],
        promptTokens: 1,
        completionTokens: 1
      }),
      model: 'test-model',
      promptTokens: 1,
      completionTokens: 1
    }
  }

  const app = express()
  app.use(express.json())
  app.use('/api/generate-tests', generateRouter)
  server = app.listen(0)
  await once(server, 'listening')

  const address = server.address()
  if (!address || typeof address === 'string') {
    throw new Error('Test server did not start on a TCP port')
  }
  endpoint = `http://127.0.0.1:${address.port}/api/generate-tests`
})

after(async () => {
  GroqClient.prototype.generateTests = originalGenerateTests
  server.close()
  await once(server, 'close')
})

test('POST /api/generate-tests accepts legacy requests and optional summaries', async (t) => {
  const requiredFields = {
    storyTitle: 'Create a report',
    acceptanceCriteria: 'The report is downloadable'
  }

  await t.test('works without summary and preserves the existing prompt', async () => {
    lastPrompt = undefined
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requiredFields)
    })

    assert.equal(response.status, 200)
    const result = await response.json() as { cases: Array<{ id: string }> }
    assert.equal(result.cases[0].id, 'TC-001')
    assert.match(lastPrompt ?? '', /Acceptance Criteria:\nThe report is downloadable/)
    assert.doesNotMatch(lastPrompt ?? '', /Summary:/)
  })

  await t.test('passes a provided summary through to the AI prompt', async () => {
    lastPrompt = undefined
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...requiredFields, summary: 'Focus on CSV downloads' })
    })

    assert.equal(response.status, 200)
    assert.match(lastPrompt ?? '', /Summary:\nFocus on CSV downloads/)
  })

  await t.test('still rejects requests missing required fields', async () => {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ summary: 'Summary only' })
    })

    assert.equal(response.status, 400)
  })
})
