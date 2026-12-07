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
   - `NEXT_PUBLIC_SUPABASE_URL` or `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY` (required for persistence)

3. Install and start the worker:

```bash
npm install
npm start
```

## Workflows

- `avaGuidanceWorkflow` — walks a client through stages 1–3 (offer → validation → page) and records assets in `client_memory`.
- `confirmSaveWorkflow` — starter for the confirm-before-save pattern.

Stage is stored as `memory_key = 'current_stage'`. Drafts are stored as `memory_key = 'draft_<type>'`.

The Vercel project `digimark-temporal-worker` is linked to this directory. For production long-running workers, run this process on Railway, Render, a VM, or Temporal Cloud managed workers. Vercel can host a lightweight trigger or starter endpoint.

## Persistence

Activities use the Supabase service role to upsert into `public.client_memory`. The signed-in user sees their own rows via RLS; the owner and service role can read everything.
