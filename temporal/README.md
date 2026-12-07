# DigiMark101 Temporal Worker

Durable workflows for Ava Skye's guidance flow.

## Setup

1. Create a Temporal Cloud namespace (or run local Temporal).
2. Set environment variables:
   - `TEMPORAL_ADDRESS` (e.g. `your-namespace.tmprl.cloud:7233`)
   - `TEMPORAL_NAMESPACE`
   - `TEMPORAL_TASK_QUEUE` (default: `digimark101-ava`)
   - `OPENAI_API_KEY`
   - `OPENAI_MODEL` (optional)
   - Supabase service role key when activities write to the database.

3. Install and start the worker:

```bash
npm install
npm start
```

## Workflows

- `avaGuidanceWorkflow` — walks a client through stages 1–3 (offer → validation → page) and records assets.
- `confirmSaveWorkflow` — starter for the confirm-before-save pattern.

The Vercel project `digimark-temporal-worker` is linked to this directory. For production long-running workers, run this process on Railway, Render, a VM, or Temporal Cloud managed workers. Vercel can host a lightweight trigger or starter endpoint.

## Next

Wire the activities to Supabase (service role) so stage advances and drafts are persisted under the correct workspace.
