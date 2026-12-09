# Release acceptance gates

Production remains unpromoted while these requirements are being aligned.

## Implemented boundary changes

The public application no longer treats configured founder email/user IDs as platform administrative privileges. It no longer stamps owner metadata on customer-site sign-in or enumerates other workspaces. Founder-only navigation is hidden independently of returned client state. Private Studio pages and administrative API prefixes return 404 at the public proxy before auth/database reads. Server-side platform-owner checks also deny access, so hiding links is not the authorization boundary. The public Studio fallback no longer grants the owner seat after a workspace read error.

The separate office app requires a verified session whose email is explicitly in server-side OWNER_EMAIL. An app_metadata owner/admin role alone cannot enter, trigger owner magic-link delivery, or appear in the founder mailbox list. Existing legitimate founder mailboxes must be checked before deployment; the same Supabase user on the public app does not gain office controls there.

These are code-level restrictions. They do not revoke or audit historical Supabase metadata/database grants. OWNER_EMAIL is still a configured mailbox list: verify that every listed mailbox belongs to the founder. No claim of exactly one real person follows from configuration alone.

## Automated negative checks

`node --test tests/office-boundary.test.cjs` exercises founder email/id denial on public, no public owner-role stamping, self-only workspace enumeration, strict office mailbox authorization even when a different user has an owner/admin role, signed-out office denial, and direct private page/API rejection before any authentication or database call. Proxy denial is independent of forged forwarded hostname.

## Required live acceptance (not completed)

Use a verified isolated database with a controlled founder and two distinct customer accounts. Never reuse production customer records or charge a real card for testing.

- Public: signed-out preview, self-signup, payment pending/failed/success, verified entitlement activation, renewal failure/cancellation/refund, duplicate/out-of-order webhooks.
- Seats: documented plan tool belt, allowance at limit and one beyond, concurrent reservations, reset/upgrade/revoke behavior, no client work charged to founder unlimited resources.
- Isolation: customer A cannot read, mutate or run jobs for customer B through page, direct API, storage or database policies. Claims/role flags/request workspace IDs must not grant access.
- Office: founder signs in on office; customer and admin-role-only accounts denied. Owner pages remain inaccessible from public even when the founder signs in there. Review every OWNER_EMAIL mailbox and historical owner metadata.
- Delegation: client request -> authorized plan/atomic quota reservation -> Ava selects delegates -> durable worker -> results reviewed by Ava -> client response; retries/restarts do not duplicate external effects or charges. Output storage and status must be scoped to the initiating customer and workspace. All publishing, sending and charging remain explicitly approved.
- Worker: valid credentials, polling, synthetic completion, disconnect/retry and restart recovery. Current implementation is optional draft-only scaffolding, not full client delegation or automatic data backup.

## Blockers discovered

- Plan prices currently use Starter/monthly/quarterly/semiannual. Knowledge rules instead name Starter/Growth Team/Agency Command and require purchased allowances, but no authoritative numeric caps or complete feature matrix was found. Need approved mapping of sold plans to seats, tool belts, AI usage allowance/reset window, overage handling and beta exceptions. Do not invent paid promises or silently impose arbitrary caps.
- Stripe webhook currently labels nearly all subscription updates ACTIVE, does not consistently grant/revoke seats, ignores database upsert errors, and does not implement complete idempotency/order handling. Existing PayPal and Stripe lifecycle paths must be unified before paid enforcement is considered working.
- Dedicated Temporal worker project has no deployed worker: original keys are write-only in the website project. User must enter TEMPORAL_ADDRESS, TEMPORAL_NAMESPACE, TEMPORAL_API_KEY and OPENAI_API_KEY directly in the worker project's Production variables.
- Isolated beta frontend/database identity and controlled account/payment acceptance are not verified. Database verification was reported by owner but does not establish the test environment or these scenarios.

Do not promote this candidate as a completed commercial release. Existing deployments and running production domains are unchanged by PR publication.
