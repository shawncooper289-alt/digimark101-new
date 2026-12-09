# Founder office sign-in (avaskye.online)

The office is the nested Next.js app in `avaskye-online/`. It is not served by the digimark101.com Vercel project. Password sign-in and email magic links both go through Supabase Auth on the project named by `NEXT_PUBLIC_SUPABASE_URL`. The code does not hardcode a project ref.

Only mailboxes listed in server-only `OWNER_EMAIL` (comma-separated) or users already stamped with `app_metadata.role = owner` receive a session cookie. A non-owner link is rejected. On success the server calls `sync_owner_email` for an `OWNER_EMAIL` mailbox when `SUPABASE_SERVICE_ROLE_KEY` is set, which stamps `app_metadata.role = owner`. Looking up other stamped owners for a link also requires the service key.

## Supabase Auth dashboard

Open the project from `NEXT_PUBLIC_SUPABASE_URL` → Authentication → URL configuration.

| Setting | Value |
| --- | --- |
| Site URL | `https://www.digimark101.com` |
| Redirect URLs | `https://www.digimark101.com/auth/callback` |
| Redirect URLs | `https://www.digimark101.com/reset-password` |
| Redirect URLs | `https://digimark101.com/auth/callback` |
| Redirect URLs | `https://www.avaskye.online/auth/callback` |
| Redirect URLs | `https://www.avaskye.online/reset-password` |
| Redirect URLs | `https://avaskye.online/auth/callback` |
| Redirect URLs | `http://localhost:3000/auth/callback` |
| Redirect URLs | `http://localhost:3000/reset-password` |

Production emails use `https://www.digimark101.com` for customer signup, recovery, and invites, and `https://www.avaskye.online` for office login and password reset. Only local development uses localhost. Confirm the email templates keep the redirect, then test a real login and reset on both sites. Add any other required redirect URLs without removing these.

### When a magic link opens localhost

The office already sends `redirect_to=https://www.avaskye.online/auth/callback` (or `/reset-password` for recovery). Setting `NEXT_PUBLIC_SITE_URL` again does not change Supabase's hosted redirect allowlist or email templates.

- Check **URL Configuration** on the exact Supabase project used by the office's `NEXT_PUBLIC_SUPABASE_URL`, not an unrelated Marketplace resource. Set **Site URL** to the customer origin above because the two apps share Auth. Add the exact callback and reset URLs above; allowing only `https://avaskye.online` does not allow `https://www.avaskye.online/auth/callback`.
- Check **Email Templates** for magic links and recovery. A template must preserve the requested destination rather than hardcoding localhost or always using `.SiteURL`. The standard `.ConfirmationURL` contains the verification link and its redirect. See [Supabase's redirect and template guidance](https://supabase.com/docs/guides/auth/redirect-urls).
- Save the hosted settings, then request a **new** link and open it in the same browser that requested it. Previously sent links are not repaired by changing the settings. Do not share login links or tokens.
- For a password rejection, use the recovery form after correcting the redirect settings. A 401 response alone does not prove whether the password, email confirmation, or owner authorization failed. Do not disable confirmation or owner checks to bypass it.

`supabase/config.toml` configures local Supabase. Editing it, merging this repository, or redeploying Next.js does **not** update hosted Supabase Auth settings. The hosted configuration must be saved separately; a successful deployment is not proof that an email login completed.

Authentication → Providers → Email: enable Email. Turn on email/password if the password form should work. Magic links use the same provider. Confirm the built-in mailer or custom SMTP is sending, or the link never arrives.

## Vercel env for the office project

Create or open the Vercel project that owns `avaskye.online` and `www.avaskye.online`. It must be a **separate** project from digimark101.com.

1. Import `shawncooper289-alt/DigiMark101-new`.
2. Set **Root Directory** to `avaskye-online`.
3. Framework preset: Next.js. `avaskye-online/vercel.json` already sets that.
4. Production branch: `main`.
5. Production, Preview, and Development:

| Variable | Notes |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL. The ref is whatever this URL contains. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon or `sb_publishable_` key. `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is also read. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only. Needed to stamp the owner role and to grant seats. |
| `OWNER_EMAIL` | Server-only founder mailbox. Not a `NEXT_PUBLIC_` variable. |

A push to `main` does not update avaskye.online until this project’s root is `avaskye-online` and it deploys that commit. If the live site is an old deployment from another repo, remove the domains from that project first, then attach them here.

The sign-in screen lists `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `OWNER_EMAIL` by name when any of them is empty. It does not print their values.

## Same email and password on both sites

digimark101.com and avaskye.online are two Next.js apps and two browsers. Supabase Auth cookies are host-only, so a session on one site is not sent to the other. There is no shared cookie and no cross-domain single sign-on.

They are the same account when both Vercel projects use the same `NEXT_PUBLIC_SUPABASE_URL` (and the matching anon key and service role key). Password sign-in on the office and password sign-in on digimark101.com both call that project's email provider. Changing the password on either site updates that one Auth user.

Beta welcome stays a magic link to `https://www.digimark101.com/auth/callback`. It does not set a password. After that link, Studio has a Password control, and the login page has Forgot password. Either one writes a password onto the existing user. **Email me a sign-in link** on the customer login sends a link only when the account already exists (`create_user: false`). It does not open a seat and it does not replace `/beta`.

Leave the Site URL at `https://www.digimark101.com`. Pointing it at avaskye.online would send customer confirmation and beta welcome mail at the office host.

## Beta clients

The signed-in owner opens **Beta clients** in the office. That page lists seats with `is_beta` or source `beta`, the seat status, whether account setup was confirmed, a short summary (name, business, niche, offer, goal, roadblock, website, growth plan), interview outcome counts, and that account's beta notes. Phone, tax id, and street address are not selected. Row level security is unchanged: `beta_feedback` and `onboarding_sessions` stay owner-read, and `client_onboarding` stays readable by that user. The summary is read with the office service key, which is already how this desk reads owner-only rows. A customer session cannot open the page.

No adjustments table was in the repo. When one is added, put its name in `OPTIONAL_OWNER_TABLES` in `avaskye-online/src/lib/beta-office.ts` and the office will list those rows.

## What to do after this change is merged

Do this by hand. The app does not change hosted Auth settings, deploy production, or run SQL on the live project.

1. Leave Supabase Auth → URL configuration as in the table above. Add nothing by deleting a redirect. Keep Email provider on, with email/password and magic link both enabled. Leave email confirmation as it is.
2. On the digimark101.com Vercel project and the avaskye.online project (root directory `avaskye-online`), set the same `NEXT_PUBLIC_SUPABASE_URL`, the same anon or publishable key, and the same `SUPABASE_SERVICE_ROLE_KEY`. Set `OWNER_EMAIL` on the office project only. Settings on the office shows the Auth host and does not show the key.
3. Deploy both projects from the merge commit. avaskye.online does not update until that project's root is `avaskye-online`.
4. If `supabase/migrations/20261028_beta_onboarding.sql` is not on project `jwyqcoqmypipilcorfpo` yet, run that file in the SQL editor. This change adds no new migration. Do not re-run older files unless you already know they are safe to re-run.
5. Sign in on avaskye.online with the owner email and password. Open Beta clients, Billing, and Accounts. Then sign in on digimark101.com/login with that same password and open Studio. Expect a second prompt. The first site's cookie does not carry over.
6. If the owner user was created by a magic link and has no password yet, use Forgot password on digimark101.com or the office reset link, choose a password of at least 8 characters, and use that password on both sites.

## What can affect existing beta logins

- Existing beta mail still redirects to `https://www.digimark101.com/auth/callback`. Do not change the Site URL or remove that redirect.
- Beta signup still creates the user and sends the magic link. Password is not required to join or to open Studio from that link.
- Turning off magic link, or turning off the Email provider, stops those welcome emails.
- A different Supabase URL on one of the two Vercel projects splits the accounts. Password from one project will not match the other.
- The office still rejects a session that is not `OWNER_EMAIL` and not `app_metadata.role = owner`. A beta tester who opens avaskye.online does not enter the office.
- Forcing a password reset on existing users, or confirming email again, is not part of this change. Leave those Auth settings alone.
