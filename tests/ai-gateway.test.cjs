const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const vm = require("node:vm")
const ts = require("typescript")

function loadGateway(env = {}, sdk = {}) {
  const code = ts.transpileModule(fs.readFileSync("lib/ai/gateway.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const module = { exports: {} }
  vm.runInNewContext(code, {
    exports: module.exports,
    module,
    process: { env },
    require(id) {
      assert.equal(id, "ai")
      return { gateway: (id) => ({ modelId: id }), ...sdk }
    },
  })
  return module.exports
}

test("missing credentials skip generation and streaming", async () => {
  const gateway = loadGateway()
  assert.equal(gateway.gatewayAvailable(), false)
  assert.equal((await gateway.callModel({ modelId: "openai/gpt-4o-mini", prompt: "Hello" })).reason, "missing_gateway")
  assert.equal((await gateway.streamModel({ modelId: "openai/gpt-4o-mini", prompt: "Hello" })).reason, "missing_gateway")
})

test("generation forwards instructions and output limits using AI SDK 7 options", async () => {
  let options
  const usage = { inputTokens: 3, outputTokens: 4 }
  const gateway = loadGateway({ AI_GATEWAY_API_KEY: "test-only" }, {
    generateText: async (input) => {
      options = input
      return { text: "Hello back", usage }
    },
  })
  const result = await gateway.callModel({ modelId: "openai/gpt-4o-mini", system: "Be helpful", prompt: "Hello", maxTokens: 42 })
  assert.equal(result.ok, true)
  assert.equal(result.text, "Hello back")
  assert.equal(result.usage, usage)
  assert.equal(options.model.modelId, "openai/gpt-4o-mini")
  assert.equal(options.instructions, "Be helpful")
  assert.equal(options.prompt, "Hello")
  assert.equal(options.maxOutputTokens, 42)
  assert.equal("system" in options, false)
  assert.equal("maxTokens" in options, false)
})

test("OIDC authentication and the default output limit are preserved", async () => {
  const gateway = loadGateway({ VERCEL_OIDC_TOKEN: "test-only" }, {
    generateText: async (options) => {
      assert.equal(options.maxOutputTokens, 1024)
      return { text: "OK" }
    },
  })
  assert.equal(gateway.gatewayAvailable(), true)
  assert.equal((await gateway.callModel({ modelId: "openai/gpt-4o-mini", prompt: "Hello" })).ok, true)
})

test("streaming forwards instructions and returns the SDK stream", async () => {
  const stream = {}
  const gateway = loadGateway({ AI_GATEWAY_API_KEY: "test-only" }, {
    streamText: (options) => {
      assert.equal(options.model.modelId, "openai/gpt-4o-mini")
      assert.equal(options.instructions, "Be helpful")
      assert.equal(options.prompt, "Hello")
      assert.equal("system" in options, false)
      return stream
    },
  })
  const result = await gateway.streamModel({ modelId: "openai/gpt-4o-mini", system: "Be helpful", prompt: "Hello" })
  assert.equal(result.ok, true)
  assert.equal(result.stream, stream)
})

test("generation errors remain a failed result", async () => {
  const gateway = loadGateway({ AI_GATEWAY_API_KEY: "test-only" }, {
    generateText: async () => { throw new Error("test failure") },
  })
  const result = await gateway.callModel({ modelId: "openai/gpt-4o-mini", prompt: "Hello" })
  assert.equal(result.ok, false)
  assert.equal(result.reason, "failed")
  assert.equal(result.text, "")
  assert.match(result.error, /test failure/)
})
