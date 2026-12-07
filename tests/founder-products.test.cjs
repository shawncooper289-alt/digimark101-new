const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
function load(file, imports = {}, globals = {}) {
  const module = { exports: {} }
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
    { module, exports: module.exports, require: name => { if (!(name in imports)) throw new Error(name); return imports[name] }, ...globals })
  return module.exports
}
const products = load('avaskye-online/src/lib/products.ts')
test('two distinct founder products preserve exact websites and scoped office links', () => {
  assert.equal(products.HUB_PRODUCTS.length, 2)
  const digi = products.hubProduct('digimark101')
  const survival = products.hubProduct('survival-bookstore')
  assert.equal(digi.website, 'https://digimark101.com')
  assert.equal(survival.website, 'https://5bestsurvivalproducts.com/id=675a8a66d07ca6c3e78e935f')
  assert.notEqual(digi.key, survival.key)
  for (const product of [digi, survival]) {
    for (const route of ['campaigns', 'media', 'sequences', 'records']) {
      assert.ok(product.opens.some(item => item.href === `/${route}?product=${product.key}`))
    }
  }
  assert.equal(products.matchesHubProduct(null, 'survival-bookstore'), false)
  assert.equal(products.matchesHubProduct('digimark101', 'survival-bookstore'), false)
  assert.equal(products.matchesHubProduct(null, 'digimark101'), true)
  assert.notEqual(products.campaignDraftKey('owner', 'digimark101'), products.campaignDraftKey('owner', 'survival-bookstore'))
  assert.notEqual(products.campaignDraftKey('a', 'survival-bookstore'), products.campaignDraftKey('b', 'survival-bookstore'))
})
function app(owner = { id: '11111111-1111-4111-8111-111111111111' }, success = false) {
  const writes = []
  const route = load('avaskye-online/src/app/api/office/mutate/route.ts', {
    'next/server': { NextResponse: { json: (data, init) => Response.json(data, init) } },
    '@/lib/products': products,
    '@/lib/office-store': { readOfficeOwner: async () => owner, officeConfig: () => ({ url: 'https://db.test', service: 'test-only', configured: true }), supabaseKeyHeaders: () => ({}) },
  }, { Response, URL, fetch: async (url, init) => { writes.push({ url, body: JSON.parse(init.body) }); return { ok: success, status: success ? 201 : 400 } } })
  return { ...route, writes }
}
const request = body => new Request('https://office.test/api/office/mutate', { method: 'POST', headers: { origin: 'https://office.test' }, body: JSON.stringify({ confirmed: true, ...body }) })
test('missing product/account columns never cause untagged fallback writes', async () => {
  for (const body of [
    { action: 'create_campaign', name: 'Book launch', channel: 'email' },
    { action: 'create_record', title: 'Book promotion', kind: 'record' },
    { action: 'create_media', title: 'Book cover', kind: 'image' },
  ]) {
    const api = app()
    assert.equal((await api.POST(request({ ...body, product: 'survival-bookstore' }))).status, 503)
    assert.equal(api.writes.length, 1)
    assert.equal(api.writes[0].body.product_key, 'survival-bookstore')
  }
})
test('anonymous and unknown product writes are rejected; valid writes retain their product', async () => {
  const denied = app(null)
  assert.equal((await denied.POST(request({ action: 'create_campaign', name: 'Books', product: 'survival-bookstore' }))).status, 403)
  assert.equal(denied.writes.length, 0)
  const api = app(undefined, true)
  assert.equal((await api.POST(request({ action: 'create_campaign', name: 'Books', product: 'unknown' }))).status, 400)
  assert.equal(api.writes.length, 0)
  assert.equal((await api.POST(request({ action: 'create_campaign', name: 'Books', product: 'survival-bookstore' }))).status, 200)
  assert.equal(api.writes[0].body.product_key, 'survival-bookstore')
})
