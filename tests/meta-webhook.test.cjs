const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const crypto = require('node:crypto')
const ts = require('typescript')

function load(file, mocks, extras = {}) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const exports = {}
  vm.runInNewContext(code, { exports, require: name => mocks[name], Buffer, Request, Response, URL, Date, AbortSignal, console: { error() {} }, ...extras })
  return exports
}
const webhook = load('lib/meta/webhook.ts', { 'node:crypto': crypto })
const env = { META_VERIFY_TOKEN: 'test-verification-only', META_APP_SECRET: 'test-signing-only', META_MESSENGER_ENABLED: 'true', META_PAGE_ID: '123', META_PAGE_ACCESS_TOKEN: 'test-page-only', VERCEL_ENV: 'production' }
const event = (overrides = {}) => ({ sender: { id: '456' }, recipient: { id: '123' }, timestamp: Date.now(), message: { mid: 'm1', text: 'Hello Ava 🌎' }, ...overrides })
const payload = (events = [event()]) => ({ object: 'page', entry: [{ id: '123', messaging: events }] })
const signature = body => 'sha256=' + crypto.createHmac('sha256', env.META_APP_SECRET).update(body).digest('hex')
function route(options = {}) {
  const queued = [], background = []
  const routes = load('app/api/webhooks/meta/route.ts', {
    'next/server': { after: fn => background.push(fn) },
    '@/lib/meta/webhook': webhook,
    '@/lib/meta/inbox': {
      metaConfig: () => options.disabled ? null : { pageId: '123' },
      enqueueMetaMessages: async messages => { if (options.fail) throw Error('db'); queued.push(...messages) },
      drainMetaInbox: async () => {},
    },
  }, { process: { env: { ...env, ...options.env } } })
  return { ...routes, queued, background }
}
function post(body, sig = signature(body)) {
  return new Request('https://digimark101.com/api/webhooks/meta', { method: 'POST', body, headers: { 'x-hub-signature-256': sig } })
}
test('GET returns the exact challenge with no caching, rejects wrong or unset token', async () => {
  const r = route()
  const url = 'https://digimark101.com/api/webhooks/meta?hub.mode=subscribe&hub.verify_token=test-verification-only&hub.challenge=007123'
  const response = await r.GET(new Request(url))
  assert.equal(response.status, 200)
  assert.equal(await response.text(), '007123')
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal((await r.GET(new Request(url.replace('test-verification-only', 'wrong')))).status, 403)
  assert.equal((await route({ env: { META_VERIFY_TOKEN: '' } }).GET(new Request(url))).status, 503)
})
test('signature validation uses raw UTF-8 bytes, rejects altered, malformed and absent signatures', async () => {
  const body = JSON.stringify(payload())
  assert.equal(webhook.validMetaSignature(Buffer.from(body), signature(body), env.META_APP_SECRET), true)
  for (const sig of [null, 'sha256=abc', 'sha1=abc', signature(body + ' ')]) {
    assert.equal((await route().POST(post(body, sig || ''))).status, 401)
  }
})
test('valid batches persist before acknowledgement; failure asks Meta to retry', async () => {
  const body = JSON.stringify(payload([event(), event(), event({ message: { mid: 'm2', text: 'Second' } })]))
  const r = route()
  assert.equal((await r.POST(post(body))).status, 200)
  assert.equal(r.queued.length, 2)
  assert.equal(r.background.length, 1)
  assert.equal(r.queued[0].body, 'Hello Ava 🌎')
  assert.equal((await route({ fail: true }).POST(post(body))).status, 503)
  assert.equal((await route({ disabled: true }).POST(post(body))).status, 503)
})
test('malformed JSON and oversized streams are rejected', async () => {
  assert.equal((await route().POST(post('{'))).status, 400)
  assert.equal((await route().POST(post('x'.repeat(1024 * 1024 + 1)))).status, 413)
})
test('filters echoes, other Pages, receipts, attachments, missing IDs and stale events', () => {
  const events = [
    event({ message: { mid: 'echo', text: 'Echo', is_echo: true } }),
    event({ recipient: { id: '999' } }), event({ sender: { id: '123' } }),
    event({ message: { mid: 'attachment', attachments: [{}] } }), event({ message: { text: 'No id' } }),
    event({ timestamp: Date.now() - 25 * 3600000 }), event({ timestamp: Date.now() + 3600000 }),
    { delivery: { mids: ['m1'] } },
  ]
  assert.equal(webhook.incomingMetaMessages(payload(events), '123').length, 0)
  assert.equal(webhook.incomingMetaMessages({ object: 'instagram', entry: [] }, '123').length, 0)
  assert.equal(webhook.incomingMetaMessages({ object: 'page', entry: [null] }, '123').length, 0)
})

function worker({ sendStatus = 200, throws = false, answer = { text: 'Hello!', live: true }, age = 0, canUpdate = true } = {}) {
  const updates = [], sends = [], answers = []
  const job = { ...webhook.incomingMetaMessages(payload(), '123')[0], event_time: new Date(Date.now() - age).toISOString(), attempts: 1, claim_token: 'claim', reply: null }
  let claimed = false
  const admin = {
    rpc: async () => { const data = claimed ? [] : [job]; claimed = true; return { data } },
    from: () => ({ update: values => {
      updates.push(values)
      const chain = { eq: () => chain, select: async () => ({ data: canUpdate ? [{ message_id: job.message_id }] : [] }) }
      return chain
    } }),
  }
  const inbox = load('lib/meta/inbox.ts', {
    'server-only': {}, '@/lib/supabase/admin': { createSupabaseAdmin: () => admin },
    '@/lib/ava/respond': { respondToAva: async (...args) => { answers.push(args); return answer } },
  }, { process: { env: { ...env } }, fetch: async (url, init) => {
    sends.push({ url, init })
    if (throws) throw Error('timeout')
    return new Response('{}', { status: sendStatus })
  } })
  return { ...inbox, updates, sends, answers }
}
test('worker replies through Messenger without workspace identity or tools', async () => {
  const w = worker()
  assert.equal((await w.drainMetaInbox()).processed, 1)
  assert.equal(w.sends.length, 1)
  assert.equal(w.answers[0][1].tools, undefined)
  assert.equal(w.answers[0][0][0].role, 'user')
  const { url, init } = w.sends[0]
  assert.equal(url, 'https://graph.facebook.com/v27.0/123/messages')
  assert.equal(url.includes(env.META_PAGE_ACCESS_TOKEN), false)
  assert.equal(init.headers.Authorization, `Bearer ${env.META_PAGE_ACCESS_TOKEN}`)
  const body = JSON.parse(init.body)
  assert.equal(body.recipient.id, '456')
  assert.equal(body.messaging_type, 'RESPONSE')
  assert.match(body.message.text, /automated assistant/)
  assert.deepEqual(w.updates.map(u => u.status), ['sending', 'sent'])
})
test('worker expires old events and retries model failures without sending', async () => {
  const expired = worker({ age: 24 * 3600000 })
  await expired.drainMetaInbox()
  assert.equal(expired.sends.length, 0)
  assert.equal(expired.updates[0].status, 'expired')
  const offline = worker({ answer: { reason: 'failed', text: 'Offline' } })
  await offline.drainMetaInbox()
  assert.equal(offline.sends.length, 0)
  assert.equal(offline.updates[0].status, 'queued')
})
test('ambiguous deliveries are not auto-retried; rate limits are retryable', async () => {
  for (const opts of [{ throws: true }, { sendStatus: 500 }]) {
    const w = worker(opts); await w.drainMetaInbox()
    assert.equal(w.updates.at(-1).status, 'delivery_unknown')
  }
  const limited = worker({ sendStatus: 429 }); await limited.drainMetaInbox()
  assert.equal(limited.updates.at(-1).status, 'queued')
  const denied = worker({ sendStatus: 403 }); await denied.drainMetaInbox()
  assert.equal(denied.updates.at(-1).status, 'failed')
  const lostClaim = worker({ canUpdate: false }); await lostClaim.drainMetaInbox()
  assert.equal(lostClaim.sends.length, 0)
})
test('preview or disabled configurations cannot consume the production inbox', () => {
  for (const overrides of [{ VERCEL_ENV: 'preview' }, { META_MESSENGER_ENABLED: '' }, { META_PAGE_ID: 'invalid' }]) {
    const inbox = load('lib/meta/inbox.ts', { 'server-only': {} }, { process: { env: { ...env, ...overrides } } })
    assert.equal(inbox.metaConfig(), null)
  }
})
test('proxy exempts only webhook and its authenticated cron, preserves normal apex redirect', async () => {
  const p = load('proxy.ts', {
    '@supabase/ssr': {}, '@/lib/supabase/config': {},
    'next/server': { NextResponse: { next: () => 'pass', redirect: (_, status) => status } },
  })
  for (const path of ['/api/webhooks/meta', '/api/cron/meta']) {
    assert.equal(await p.proxy({ nextUrl: { pathname: path } }), 'pass')
  }
  const url = new URL('https://digimark101.com/')
  assert.equal(await p.proxy({ headers: new Headers({ host: url.host }), nextUrl: { pathname: '/', clone: () => new URL(url) } }), 308)
})
test('cron requires its bearer credential', async () => {
  let calls = 0
  const r = load('app/api/cron/meta/route.ts', {
    '@/lib/meta/inbox': { drainMetaInbox: async () => { calls++; return { processed: 0 } } },
    '@/lib/meta/webhook': webhook,
  }, { process: { env: { CRON_SECRET: 'test-cron-only' } } })
  assert.equal((await r.GET(new Request('https://example.test/api/cron/meta'))).status, 401)
  assert.equal(calls, 0)
  assert.equal((await r.GET(new Request('https://example.test/api/cron/meta', { headers: { authorization: 'Bearer test-cron-only' } }))).status, 200)
  assert.equal(calls, 1)
})
