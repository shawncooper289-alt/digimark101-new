const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
function route(user, production = true) {
  let starts = 0
  const module = { exports: {} }
  const imports = {
    '@/lib/owner/access': { isOwnerIdentity: value => value?.email === 'owner@example.test' },
    '@/lib/supabase/server': { currentUser: async () => ({ user }) },
    '@/lib/http': { sameOrigin: request => request.headers.get('origin') !== 'https://other.test', clientIp: () => 'test', tooManyRequests: async () => false },
    '@/lib/temporal/client': { startOwnerPlay: async () => { starts++; return { workflowId: 'test' } }, ownerPlayStatus: async () => ({}) },
  }
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('app/api/office/workflows/route.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module, exports: module.exports, require: name => imports[name], Response, URL, process: { env: { VERCEL_ENV: production ? 'production' : 'preview' } } })
  return { ...module.exports, starts: () => starts }
}
const req = (body, origin = 'https://app.test') => new Request('https://app.test/api/office/workflows', { method: 'POST', headers: { origin }, body: JSON.stringify(body) })
test('workflow submission denies anonymous and customer sessions', async () => {
  for (const user of [null, { id: 'customer', email: 'client@example.test' }]) {
    const app = route(user)
    assert.equal((await app.POST(req({ brief: 'draft', requestId: 'request-123' }))).status, 403)
    assert.equal(app.starts(), 0)
  }
})
test('owner workflow rejects cross-origin, previews and invalid input; valid request queues a draft', async () => {
  const owner = { id: 'owner', email: 'owner@example.test' }
  const app = route(owner)
  assert.equal((await app.POST(req({}, 'https://other.test'))).status, 403)
  assert.equal((await route(owner, false).POST(req({}))).status, 503)
  assert.equal((await app.POST(req({ brief: '', requestId: 'request-123' }))).status, 400)
  const response = await app.POST(req({ brief: 'draft a campaign', requestId: 'request-123' }))
  assert.equal(response.status, 202)
  assert.equal((await response.json()).draftOnly, true)
  assert.equal(app.starts(), 1)
  assert.equal((await app.GET(new Request('https://app.test/api/office/workflows?id=owner-customer-123'))).status, 400)
})
test('ordinary chat does not start workflows and worker registers the activity', () => {
  assert.doesNotMatch(fs.readFileSync('lib/ava/handle.ts', 'utf8'), /startPlayWorkflow/)
  assert.match(fs.readFileSync('temporal-worker/worker.cjs', 'utf8'), /activities: createActivities\(\)/)
})
