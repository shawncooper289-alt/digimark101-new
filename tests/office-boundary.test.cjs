const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
function load(file, imports = {}, extra = {}) {
  const module = { exports: {} }
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
    { module, exports: module.exports, require: id => { if (!(id in imports)) throw new Error(`Unexpected import ${id}`); return imports[id] }, process: { env: { OWNER_EMAIL: 'founder@example.test', LEAD_OWNER_USER_ID: 'founder-id' } }, ...extra })
  return module.exports
}
test('public founder mailbox and id never grant administrative access or role stamps', async () => {
  const access = load('lib/owner/access.ts')
  for (const user of [null, { id: 'client', email: 'client@example.test' }, { id: 'founder-id', email: 'founder@example.test' }]) {
    assert.equal(access.isOwnerIdentity(user), false)
    assert.equal(await access.ensureOwnerGranted(user), false)
  }
  const workspaces = await access.listWorkspaces({ id: 'client' })
  assert.equal(workspaces.length, 1)
  assert.equal(workspaces[0].id, 'client')
})
test('office requires configured founder mailbox; owner or admin roles alone cannot enter', async () => {
  const office = load('avaskye-online/src/lib/office-store.ts', { 'next/headers': { cookies: async () => ({ get: () => null }) }, '../../../lib/http': { tooManyRequests: async () => false } })
  assert.equal(office.isOwnerIdentity('founder@example.test', ''), true)
  assert.equal(office.isOwnerIdentity(' FOUNDER@example.test ', 'owner'), true)
  for (const role of ['owner', 'admin', 'member']) {
    assert.equal(office.isOwnerIdentity('other@example.test', role), false)
    assert.equal(await office.mailboxIsOwner('other@example.test'), false)
  }
  assert.equal((await office.founderAccountEmails()).length, 1)
  assert.equal(await office.readOfficeOwner(), null)
})
test('public owner sections and private APIs return 404 before auth or database access', async () => {
  let calls = 0
  class NextResponse { constructor(_body, options) { this.status = options.status } }
  const { proxy } = load('proxy.ts', {
    '@supabase/ssr': { createServerClient: () => { calls++; throw new Error('must not access DB') } },
    'next/server': { NextResponse },
    '@/lib/store/hosts': { surfaceRewritePath: () => { throw new Error('must not rewrite private paths') } },
    '@/lib/supabase/config': { supabasePublicConfig: () => { throw new Error('must not load auth') } },
  })
  for (const path of ['/studio/team', '/studio/team/detail', '/studio/backend', '/studio/admin', '/office', '/admin', '/api/office/workflows', '/api/studio/team', '/api/agents/research/run', '/api/connectors/muse/briefs', '/api/studio/lead-prices']) {
    const response = await proxy({ nextUrl: { pathname: path }, headers: new Headers({ host: 'www.digimark101.com', 'x-forwarded-host': 'avaskye.online' }) })
    assert.equal(response.status, 404, path)
  }
  assert.equal(calls, 0)
})
