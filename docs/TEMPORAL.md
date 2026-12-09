# Optional durable owner drafts

Ava's existing chat is unchanged. Temporal is an additional explicit owner-only drafting path, not an automatic interceptor of chat messages, a database backup, or automatic failover between model providers.

## Worker

`temporal-worker/` is an independent Node 24 package. It registers `PlayWorkflow` and `runSpecialist` on the versioned task queue `digimark101-plays-v2`. It does not consume unfinished workflows from the older queue. A dedicated `digimark-temporal-worker` Vercel project with Root Directory `temporal-worker` runs one daemon in `iad1` continuously (1 GiB provisioned memory); continuous compute incurs usage. Vercel's daemon beta runs in production only, not previews. Docker uses Debian/glibc for Temporal's native SDK. SIGTERM drains the worker before its connection closes. Vercel restarts crashed processes.

The existing production variables required are `TEMPORAL_ADDRESS`, `TEMPORAL_NAMESPACE`, `TEMPORAL_API_KEY`, and `OPENAI_API_KEY`. Never bake them into the image. Optional `TEMPORAL_SPECIALIST_MODEL` selects the model (default `gpt-4o-mini`). Activities use the existing OpenAI account, not the team-agent budget ledger: each accepted request has up to six sequential draft calls, up to 1200 output tokens per call and three attempts per activity. Provider billing can occur on retries. This path never sends mail, publishes, charges customers, or writes customer database rows.

## Owner API on the public-site project

Sign in as the configured owner on DigiMark101. The office's separate cookie is not accepted across domains. From that signed-in site's origin:

```js
const response = await fetch('/api/office/workflows', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ requestId: crypto.randomUUID(), brief: 'Draft a campaign for review using these supplied facts: ...' }),
})
const job = await response.json()
// Keep requestId; reuse it if a submission times out. Do not generate a new ID to retry.
```

GET `/api/office/workflows?id=<workflowId>` reports status and returns the draft results only when completed. Only the initiating owner identity may read it. Submission requires production, owner authentication, a same-origin request, a bounded brief, a stable request ID, and a recently polling worker. Missing configuration or no worker returns unavailable; a network timeout can leave a workflow started, so retries must retain the same requestId. New requests are limited to three per minute per owner/IP. Runs time out after 45 minutes. Temporal history stores the brief and results; use only information appropriate for the configured Temporal account and its retention policy.

## Verification

`node --test tests/temporal-release.test.cjs temporal-worker/activities.test.cjs` checks activity validation, provider error behavior, owner authorization, preview and origin denial, input validation, and separation from chat. Bundle the workflow using `bundleWorkflowCode` from `@temporalio/worker` to check workflow sandbox compatibility. These are not live Temporal acceptance tests.

Production acceptance must confirm daemon logs show the worker polling, then an authenticated owner submits a synthetic draft and observes COMPLETED with outputs. Do not label Temporal operational from an app build or a successful deployment alone. Model generation consumes credits. No live model call is part of the automated local tests.

## Dedicated worker activation

The website project name produces a VCR NAME_INVALID upload error, so the daemon configuration lives in the dedicated worker project. Set TEMPORAL_ADDRESS, TEMPORAL_NAMESPACE, TEMPORAL_API_KEY and OPENAI_API_KEY there for Production using the original providers. Existing write-only Secret values cannot be recovered or copied from the website. Deploy the worker only after these are set; then verify polling and one authenticated synthetic draft. The worker project must use the same Temporal namespace and credentials as the website client.
