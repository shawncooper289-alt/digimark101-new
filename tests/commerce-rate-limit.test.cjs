const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const vm = require("node:vm")
const ts = require("typescript")

const cases = [
  ["leads/checkout", "POST", 401, "lead-checkout", 20],
  ["offers/checkout", "POST", 400, "offer-checkout", 20],
  ["store/cart", "POST", 400, "store-cart", 20],
  ["store/download", "GET", 404, "store-download", 30],
  ["store/orders/capture", "POST", 400, "store-capture", 20],
  ["store/orders", "POST", 400, "store-order", 20],
  ["studio/lead-prices", "POST", 403, "lead-price", 20],
]

function loadRoute(path, limiter) {
  const imports = {
    "@/lib/http": { clientIp: () => "test-ip", sameOrigin: () => true, tooManyRequests: limiter },
    "@/lib/supabase/server": { currentUser: async () => ({ user: null }) },
    "@/lib/owner/access": { isOwnerIdentity: () => false },
    "@/lib/store/token": { isOrderId: () => false },
    "@/lib/store/catalog": {},
    "@/lib/store/fulfill": {},
    "@/lib/leads/market": {},
    "@/lib/offers/public": {},
    "@/lib/supabase/admin": {},
  }
  const code = ts.transpileModule(fs.readFileSync(`app/api/${path}/route.ts`, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const exports = {}
  vm.runInNewContext(code, {
    exports, Response, URL,
    require: (id) => {
      assert.ok(Object.hasOwn(imports, id), `Unexpected import: ${id}`)
      return imports[id]
    },
  })
  return exports
}

for (const [path, method, allowedStatus, key, limit] of cases) {
  test(`${path} waits for the limiter, blocks excess requests, and permits requests below the limit`, async () => {
    for (const blocked of [true, false]) {
      let resolve
      let settled = false
      const decision = new Promise((done) => { resolve = done })
      const route = loadRoute(path, (actualKey, actualLimit) => {
        assert.equal(actualKey, `${key}:test-ip`)
        assert.equal(actualLimit, limit)
        return decision
      })
      // Invalid JSON / missing identity or order stops before any external side effect.
      const request = new Request(`https://example.com/api/${path}`, {
        method, ...(method === "POST" ? { body: "invalid-json" } : {}),
      })
      const pending = route[method](request).then((response) => { settled = true; return response })
      await new Promise((done) => setImmediate(done))
      assert.equal(settled, false, "handler must wait for the asynchronous decision")
      resolve(blocked)
      const response = await pending
      assert.equal(response.status, blocked ? 429 : allowedStatus)
    }
  })
}
