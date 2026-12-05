# Seven AI Models — digimark101.com Platform

Locked architecture for the DigiMark101 web app.

## Stack
- **Vercel AI Gateway**: All model calls (OpenAI included + Anthropic, xAI, Google, etc.)
- **Temporal**: Durable workflows so Ava delegates and sees every play to completion
- **Supabase**: Client state, specialist_tasks, play logs, audit
- **OpenAI**: Included via Gateway for models, embeddings, TTS fallback

## The Seven Models
1. **Ava Skye** (Lead Orchestrator) — smartest, client-facing, starts Temporal Workflows
2. Research Agent
3. Copy Agent
4. Pages & Funnel Agent
5. Email & Outreach Agent
6. Social & Content Agent
7. Analytics & QA Agent

Ava loads 2–4 specialists per play as Temporal Activities that call the AI Gateway. Specialists report only to Ava.

See `lib/ava/models.ts` and `lib/temporal/play-workflow.ts`.
