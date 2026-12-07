# Selling and delivering a seat

A seat is a row in `public.seats`. An active seat belongs to a Supabase Auth user and that user's personal workspace. Apply `supabase/migrations/20261025_seats.sql` on the hosted project (the one in `NEXT_PUBLIC_SUPABASE_URL`) before grants or PayPal deliveries will stick.

## Paths

1. **PayPal.** Pricing shows the subscription button when `NEXT_PUBLIC_PAYPAL_CLIENT_ID` and the plan id for the selected term are set. Checkout sends the signed-in user id as `custom_id`. The webhook `POST /api/webhooks/paypal` verifies the event, upserts `subscriptions`, and on `ACTIVE` calls `deliver_seat`. A magic-link invite goes to `https://www.digimark101.com/auth/callback` (from `NEXT_PUBLIC_SITE_URL`), which opens `/studio`.
2. **Request access.** If a plan id is missing, the pricing card shows **Request access**. That stores a consented lead and a `pending` seat. It does not send a login until someone grants the seat.
3. **Grant seat manually.** Owner office → Billing. Confirm the checkbox, then the office calls `deliver_seat` with source `manual` and emails the same studio login link.
4. **Beta.** `https://www.digimark101.com/beta` sends the same magic link and calls `deliver_seat` with source `beta`. The seat and the personal workspace are flagged `is_beta`. There is no PayPal charge. If `BETA_INVITE_CODE` is set, the form requires it. If it is unset, signup is open. A PayPal seat is not rewritten into a beta seat. The owner reads those seats, setup summaries, and notes on avaskye.online → Beta clients.

The welcome message is the Supabase Auth magic link. There is no separate mailer. Supabase must be allowed to send email (built-in mailer or custom SMTP). A password is optional. Sign-in on digimark101.com accepts the same email and password, and **Email me a sign-in link** only mails an existing account. It does not create a user and it does not replace the beta welcome.

## Beta onboarding does not claim the seat

`supabase/functions/beta-onboarding` reports the caller's seat as active, pending, or not a beta seat. A pending beta seat stays pending. The signed-in Studio app activates it with `POST /api/beta/claim`, which calls `deliver_seat` when the account exists and the source is beta. The edge function does not call `deliver_seat`. Details are in [BETA_ONBOARDING.md](./BETA_ONBOARDING.md).

## Customer return URL

Authentication → URL configuration must include:

- `https://www.digimark101.com/auth/callback`
- `https://digimark101.com/auth/callback`

Site URL stays `https://www.digimark101.com` for the shared project. Office email links use the avaskye.online redirect URLs in [OFFICE_AUTH.md](./OFFICE_AUTH.md). Both apps share one Supabase project. A password set on either site is the same Auth user. The browser session is not shared across the two domains.
