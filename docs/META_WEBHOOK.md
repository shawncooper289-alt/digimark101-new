# Meta → Ava (Facebook Messenger)

Callback: `https://digimark101.com/api/webhooks/meta` (the `www` host works too).
This integration handles Facebook Page Messenger **text messages**, not Instagram,
WhatsApp, postbacks, voice, attachments, comments, or lead ads. It is separate from
social OAuth and does not publish posts. No Meta sender is treated as a signed-in
DigiMark101 user or founder. Ava uses the existing `respondToAva` connection with
no workspace tools and no conversation history; account-specific work requires
sign-in on the site. Each reply discloses that Ava is an automated assistant.

## Before enabling

1. Apply `supabase/migrations/20261207_meta_messenger_inbox.sql` to the application's
   Supabase database. Confirm `SUPABASE_URL` is a literal HTTPS Supabase URL
   and matches the service-role credential; the existing admin helper prioritizes
   it over `NEXT_PUBLIC_SUPABASE_URL`. Do not use an encoded integration envelope.
   The inbox and claim function are service-role only, with RLS
   and no browser grants. The database admin should verify those permissions.
2. Set these **server-only production** environment variables on the
   `digimark101.com` Vercel project. Enter credentials in the project's environment
   configuration or through `vercel env add NAME production`; never send them in
   chat or commit them. Do not prefix them with `NEXT_PUBLIC_`.

   | Variable | Meaning |
   | --- | --- |
   | `META_VERIFY_TOKEN` | A strong random value you choose; enter the identical value in Meta's Verify Token field. Not the App Secret or Page access token. |
   | `META_APP_SECRET` | Secret of the Meta app delivering these events. |
   | `META_PAGE_ID` | The one Facebook Page this deployment may serve. |
   | `META_PAGE_ACCESS_TOKEN` | A Page access token for that Page, with `pages_messaging`. |
   | `META_GRAPH_API_VERSION` | Optional supported Graph version; defaults to `v27.0`. |
   | `META_MESSENGER_ENABLED` | Set `true` only when ready to accept and answer messages. |
   | `OPENAI_API_KEY` | Existing Ava AI credential; `OPENAI_MODEL` remains optional. |
   | `SUPABASE_SERVICE_ROLE_KEY` | Existing server-only database credential, plus the existing Supabase URL. |
   | `CRON_SECRET` | Strong random bearer secret for the retry cron. |

3. Merge and deploy the PR with those settings. The PR itself does not activate
   the URL on production. Preview deployments never consume this Page's queue,
   even if production credentials were accidentally shared with a preview.
4. In the Meta app, configure the webhook Callback URL above and the matching
   Verify Token. Subscribe the Page to **messages** and subscribe the app to the
   Page. The app needs the Messenger permissions/access level and review required
   for its intended users; development-mode tests may only reach app-role users.
   Follow Meta's current Messenger setup guide linked below for the app's UI.
5. Send a real text message to the Page from an allowed test account. Confirm
   Meta's verification succeeds, the signed POST returns 200, a service-only inbox
   row reaches `sent`, and the sender receives Ava's reply. Do not consider a
   successful GET verification alone proof of two-way messaging.

## Delivery and recovery

- GET validates `hub.mode`/`hub.verify_token` and returns the exact plain-text
  `hub.challenge`. The app proxy exempts just this callback and its authenticated
  cron from its apex redirect/session lookup. Check for a separate domain-level
  redirect or firewall rule if Meta still sees a redirect or challenge.
- POST verifies HMAC-SHA256 over the **raw bytes** using `X-Hub-Signature-256`,
  rejects unsigned/modified/oversized requests, and persists incoming text before
  returning 200. Storage/configuration failure returns 503 so Meta can retry.
- `(page_id, message_id)` prevents redeliveries from resetting a job. Echoes,
  receipts, unsupported events, other Pages, and messages older than 24 hours are
  ignored. Replies use `messaging_type: RESPONSE` within the 24-hour window.
- Background processing starts after acknowledgement. `/api/cron/meta` runs every
  minute with `CRON_SECRET` authorization and atomically claims up to three jobs.
  Safe model/rate-limit failures back off and stop after five attempts. A crash
  before sending can be recovered after a five-minute lease.
- `failed`: investigate configuration/permissions or exhausted retries.
  `expired`: no reply sent outside the allowed messaging window.
  `delivery_unknown`: a timeout/5xx/crash may have occurred after Meta accepted
  the send. These are **not automatically resent**. Inspect the Page conversation
  before any manual retry; exactly-once delivery cannot be guaranteed across the
  database and Meta Send API. SQL/cron errors produce only generic logs, not
  message bodies, sender IDs, tokens, or provider response bodies.
- The inbox stores Page-scoped sender IDs, message text, and replies. It is not
  displayed in the customer CRM. Restrict service-role access, include this
  processing (including AI processing) in the site's privacy disclosures, and
  establish a retention/deletion process before public rollout. No automated
  retention policy or conversational memory is included in this first adapter.
- Set `META_MESSENGER_ENABLED=false` and redeploy to stop new processing; unsubscribe
  the Page in Meta to stop delivery. Do not reuse the Page token for other Pages.

## References

- [Meta webhook verification and signatures](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/)
- [Messenger setup and Page tokens](https://developers.facebook.com/docs/messenger-platform/get-started)
- [Messenger replies and policy](https://developers.facebook.com/documentation/business-messaging/messenger-platform/send-messages.md)
