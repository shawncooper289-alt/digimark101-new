# DigiMark101 Temporal Worker — Finished

Durable Ava guidance across all 7 stages. Drafts and stage progress are saved to `client_memory` via the service role.

## Environment

```
TEMPORAL_ADDRESS=
TEMPORAL_NAMESPACE=
TEMPORAL_TASK_QUEUE=digimark101-ava
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini
NEXT_PUBLIC_SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
```

## Run the worker

```bash
cd temporal
npm install
npm start
```

## Start a guidance run

```bash
npx tsx start-guidance.ts <user-uuid>
```

## Stages covered

1. Offer sentence
2. Validation scripts
3. Offer page
4. Traffic plan
5. Follow-up sequence
6. Delivery checklist
7. Scale plan

Each draft is stored in `client_memory`. Current stage is stored under the key `current_stage`.

## Production notes

- Run the worker on Railway, Render, a VM, or Temporal Cloud managed workers. Vercel is not suited for the long-running process.
- The Vercel project `digimark-temporal-worker` is pre-configured with root directory `temporal`. Finish the Git connection in the Vercel dashboard if it is not already linked.
- Confirm-before-save is still a short sleep; wire a Temporal signal from the Studio UI when you want explicit human confirmation before the next stage advances.
