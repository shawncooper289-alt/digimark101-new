const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createActivities } = require('./activities.cjs')
test('specialists return drafts and never execute tools', async () => {
  let payload
  const { runSpecialist } = createActivities({ OPENAI_API_KEY: 'test-only' }, async (_url, init) => {
    payload = JSON.parse(init.body)
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'A reviewed draft' } }] }) }
  })
  assert.deepEqual(await runSpecialist({ specialistId: 'qa', brief: 'Review this', context: 'draft' }), { text: 'A reviewed draft', ok: true })
  assert.equal(payload.tools, undefined)
  assert.match(payload.messages[0].content, /draft only/)
})
test('unknown specialists, blank briefs, missing keys, provider failures and empty results fail closed', async () => {
  const input = { specialistId: 'copy', brief: 'Draft copy' }
  await assert.rejects(createActivities({}).runSpecialist(input), /required/)
  const activity = createActivities({ OPENAI_API_KEY: 'test-only' }, async () => ({ ok: false, status: 429 })).runSpecialist
  await assert.rejects(activity({ ...input, specialistId: 'admin' }), /Invalid/)
  await assert.rejects(activity({ ...input, brief: '' }), /Invalid/)
  await assert.rejects(activity(input), /429/)
  await assert.rejects(createActivities({ OPENAI_API_KEY: 'test-only' }, async () => ({ ok: true, json: async () => ({}) })).runSpecialist(input), /no draft/)
})
