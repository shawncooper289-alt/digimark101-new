# DigiMark101 backend

The database is Supabase Postgres. SQL lives in `supabase/migrations` and runs in filename order. `supabase/config.toml` is the local project config. `lib/supabase/types.ts` is generated from the public schema after those files apply.

The Supabase CLI was not available in this environment. The files were applied with local Postgres 16, including a second run to confirm they are idempotent. A contact, deal, email campaign, funnel, automation, booking, and premium lead promotion all wrote the related rows.

## Migration order

Apply with byte order (`LC_ALL=C`), which is what the Supabase CLI uses. `20261024_platform_tokens.sql` runs before `20261024_platform_tokens_linkedin_tiktok.sql` because `.` sorts before `_`. `initial_schema.sql` sorts last.

| File | What it adds |
| --- | --- |
| `20261007_workspace.sql` | Early `digimark_workspace` notes |
| `20261015_leads.sql` | Contact-form `leads`. Personal details, no anon access |
| `20261015_platform.sql` | Studio tables the app writes: contacts, deals, appointments, threads, messages, campaigns, sites, automations, memory, files |
| `20261016_subscriptions.sql` | PayPal `subscriptions` |
| `20261017_leads_engine.sql` | Staging, premium records, private contacts, suppression, orders |
| `20261017_managed_backends.sql` | White-label project row, and `is_owner()` so later policies can compile |
| `20261017_office_appearance.sql` | Visitor mode |
| `20261017_owner_office_access.sql` | Owner read of lead personal details |
| `20261017_owner_role.sql` | Owner stamp from `OWNER_EMAIL` |
| `20261018_complete_backend.sql` | Workspaces, CRM extras, pipelines, email, funnels, bookings, lead niches and audit, Ava config, PayPal plans and webhook log, provisioning jobs, affiliate links. `can_access_workspace()` |
| `20261019_office_records.sql` | Office record tables |
| `20261019_product_hub.sql` | Product hub rows |
| `20261021_office_media.sql` | Office media records. This is not the studio `client_media` library |
| `20261024_client_onboarding.sql` | `client_onboarding`, readable by that user only |
| `20261024_platform_tokens.sql` | Encrypted social token table |
| `20261024_platform_tokens_linkedin_tiktok.sql` | LinkedIn and TikTok token platforms |
| `20261025_seats.sql` | Seats and `deliver_seat` for PayPal, manual, and request |
| `20261025_social_accounts.sql` | Social status view, scheduled posts, onboarding social URL columns |
| `20261026_client_onboarding_user_id_unique.sql` | One onboarding row per user, so the save route can upsert |
| `20261027_media_business_builds.sql` | `client_media`, `campaign_media`, `client_build_assets` with `owner_id`, `kind`, `public_url`, and `is_owner()` / workspace policies. Business columns use `legal_business_name`, `ein_tax_id`, `privacy_policy_url` |
| `20261028_beta_onboarding.sql` | `seats.is_beta`, source `beta`, `beta_feedback` (user inserts own beta note, owner reads), `onboarding_sessions` (outcome only, owner reads), playbook columns on `client_onboarding`. Replaces `deliver_seat` so a beta seat can open a workspace |
| `20261029_security_hardening.sql` | `social_account_status` as `security_invoker`, `search_path` on `is_owner` and the updated-at triggers, `handle_new_user` execute revoked from anon, owner policies for `leads` and the older Ava tables |
| `20261101_owner_profile_role.sql` | Owner signup writes `profiles.role = owner`. `z_mark_owner_profile` runs after `handle_new_user`, and existing owner profiles are corrected |
| `20261201_beta_onboarding_interview.sql` | `client_onboarding.skipped_fields`, `beta_seat_for_caller()` for the caller's own seat status, and `onboarding_adjustments` with RLS. See [BETA_ONBOARDING.md](./BETA_ONBOARDING.md) |
| `initial_schema.sql` | Profiles and the older Ava conversation tables. Idempotent, and it sorts after the dated files. Repeats the Ava policies, the `handle_new_user` revoke, and the owner role on insert |

## Who can see what

Row level security is on every public table.

- A workspace member sees rows in workspaces they belong to. `owner_id` still matches the signed-in user, which is how the studio writes today.
- The owner (`is_owner()`, stamped from `OWNER_EMAIL`) is not capped on workspaces.
- Full lead personal details stay in `lead_private_contacts`. Authenticated clients have no policy that returns those rows. The owner can select them. The service role, which is Ava's server key, bypasses RLS and is the only writer.
- `lead_consent`, `lead_enrichment`, `lead_audit`, and `paypal_webhook_events` follow the same owner-or-service rule.
- `lead_store` and `lead_previews` are the anonymized premium views. They do not include email, phone, or name.
- `leads` (the contact form) is owner-select only. Anon has no grant. Authenticated cannot insert. The service role writes.
- `social_account_status` runs as the caller. Authenticated can read their own non-secret token columns, and `is_owner()` can read every status row. `access_token` and `refresh_token` stay ungranted.
- `ava_brand_context`, `ava_memory_store`, and `ava_voice_calls` are readable by that `user_id` and by `is_owner()`. They have no workspace column.

## How the app writes

The studio still upserts `contacts`, `deals`, `appointments`, `threads`, `thread_messages`, `campaigns`, `sites`, `automations`, and `client_memory`. Triggers copy those writes into companies, notes, pipelines, stages, email lists, funnels, pages, automation steps, calendars, and bookings. The buyer store reads `lead_store`, and falls back to `lead_records` if that view is not installed yet.

`affiliate_links` is the stored partner config. Empty rows stay disabled, and the site keeps using `SUPABASE_AFFILIATE_URL` and `VERCEL_AFFILIATE_URL` until an enabled https link is saved.

## Jobs

Vercel already runs these routes. The edge functions in `supabase/functions` write the same tables when invoked with `Authorization: Bearer $CRON_SECRET`. Use one scheduler, not both, for qualify.

| Job | Next.js route | Edge function |
| --- | --- | --- |
| Intake | `POST /api/leads/import` and the contact form | `leads-collect` inserts `lead_staging` |
| Qualify and niche | `GET /api/cron/leads` scores, enriches, and promotes | `leads-qualify` calls `promote_premium_leads` |
| Opt out | `POST /api/leads/opt-out` | `leads-opt-out` upserts `lead_suppressions` |
| PayPal | `POST /api/webhooks/paypal` verifies the signature, writes `subscriptions`, and logs `paypal_webhook_events` | `paypal-webhook` only logs an already trusted event |
| Provision | `POST /api/managed/backend` calls the Management API and writes `managed_backends` plus `provisioning_jobs` | `platforms-provision` records the job and calls the Management API when the token is present |
| Ava memory | Studio confirm on `client_memory` | `ava-memory` upserts one memory row |

Phone calls use an ElevenLabs agent on a Twilio number. They stay off until the variables in [PHONE.md](./PHONE.md) are set, and Ava only dials numbers on the approved list. Campaign sends stay drafts until an email provider is added. Call rows use the existing `ava_voice_calls` table. No new migration is required.

## Beta onboarding

`beta-onboarding` is not a cron job. A signed-in beta user calls it with their JWT. It reads and writes that user's `client_onboarding` row through the anon key and RLS. Seat status comes from `beta_seat_for_caller()`. The function does not activate a seat. Claim stays on `POST /api/beta/claim`. The API, the playbook mapping, and the adjustment table are documented in [BETA_ONBOARDING.md](./BETA_ONBOARDING.md).
