# Beta onboarding function

`supabase/functions/beta-onboarding` is the Studio interview for a signed-in beta seat. It is not deployed from this repo automatically. The copy that was live on `digimark101-beta-staging` (`jwyqcoqmypipilcorfpo`) is version 2, with `verify_jwt` on. This folder is the source for the next deploy.

The function uses the caller's JWT and the anon key. Row level security applies. It does not use the service role.

Apply `supabase/migrations/20261201_beta_onboarding_interview.sql` before relying on the new behavior. Until that migration is on the database, seat check and skips return `seat_unavailable` or `migration_required`.

## Seat check

Every response includes `seat`:

```json
{ "kind": "active", "is_beta": true, "source": "beta", "status": "active" }
```

`kind` is `active`, `pending`, or `not_beta`.

- **active.** `source` is `beta` or `is_beta` is true, and `status` is `active`. Answers can be saved.
- **pending.** The beta seat exists and is not active yet. The function reports that and does not write. It does not call `deliver_seat`. The signed-in app claims the seat with `POST /api/beta/claim`, which is the path that activates a pending beta seat once the person has an account.
- **not_beta.** No open beta seat. A PayPal or other seat is reported with its real `source` and `status`, and `kind` stays `not_beta`. Nothing is written.

A pending beta seat is often stored before `user_id` is known, so the seats select policy (`auth.uid() = user_id`) cannot see it. `public.beta_seat_for_caller()` reads only the signed-in user's own seat, matched by `auth.uid()` or by that user's email on `auth.users`. It returns the four fields above and nothing else. It is `security definer` for that lookup, `search_path` is empty, and execute is granted to `authenticated` only.

`user_metadata` is never used. It is editable by the user.

## What the caller sends

`POST` JSON. `Authorization: Bearer <user jwt>`.

### Existing `{ step, answer }` clients

Steps are 1 through 11, in the original order, with the original questions. On an empty profile, a real answer advances to the next step. After step 11, the response is still:

```json
{ "done": true, "message": "Onboarding complete. Welcome to Studio." }
```

Extra fields (`seat`, `mode`, `playbook_open`, and others) are added. Old clients that only read `done`, `step`, `question`, `field`, and the done message can ignore them.

```json
{ "step": 1, "answer": "Sam Rivera" }
```

```json
{
  "done": false,
  "step": 2,
  "question": "What is your personal email?",
  "field": "personal_email",
  "required": true,
  "mode": "legacy",
  "saved": true,
  "seat": { "kind": "active", "is_beta": true, "source": "beta", "status": "active" }
}
```

Differences from the deployed version 2 function, once the seat is an active beta seat:

- A field that already has a value is not asked again. Sending that step with a new answer still updates it.
- Optional `skip`, `pass`, `next`, or a blank answer moves on and is remembered in `client_onboarding.skipped_fields`. The word "skip" is not stored as the answer.
- Required fields reject skip and blank answers: `client_name`, `personal_email`, `business_name`, and `business_website`. The same step comes back with `code` `required`. `personal_email` must contain an email address (`code` `invalid_email`). The saved value is the address.
- `{ "step": 12 }` no longer marks an empty profile complete.
- Text is trimmed and cut at 2000 characters, the same limit as the Studio form.
- A pending or non-beta seat gets the question back with `saved: false` and `code` `seat_pending` or `seat_not_beta`. Nothing is written.

If the original 11 are finished and Ava's later questions are still open, `done` is true for this legacy call and `playbook_open` is true. The welcome message stays the same. A growth plan is not invented until the playbook interview is finished.

### Playbook interview

`action` chooses the newer calls. Omit `action` and omit `step` to diagnose. One question at a time. Questions, branching, and social-link copying match `lib/ava/onboarding-playbook.ts`. Three optional contact questions follow the playbook so business email and the two phone numbers are still asked: `business_email`, `personal_phone`, `business_phone`.

`step` in this mode is the position in the current visible list. It can change after the niche answer. Send `question_id` with the answer.

```json
{ "action": "next" }
```

```json
{ "action": "answer", "question_id": "niche", "answer": "a bakery" }
```

Niche picks the branch (`local_service`, `professional`, `ecommerce`, `creator`, `other`) with the same rules as Ava. Service area, shipping area, and booking hours follow that branch. A question that does not fit is not saved (`code` `not_applicable`).

An answer is saved on that request. Ava's chat still waits for a final yes before she writes; this function is the beta stepper and saves as it goes, into the same columns, with the same clipping. The form and this function both leave a column alone when the new value is blank, so they do not wipe each other.

Skip words work on optional questions. "I don't have one" is a real answer. For the website it is stored as typed. For the roadblock it is stored as `No main roadblock yet; Ava will help find one`, the same sentence as Studio. A social answer that contains `https://` links is copied onto the matching URL column (Instagram, Facebook, Google, LinkedIn, TikTok, YouTube, X). Other words stay in `social_profiles`.

When every visible question is answered or skipped and the four required fields are present, the function sets `onboarding_complete`, and if `growth_plan` is empty it writes the same starter plan as `starterGrowthPlan`. It does not replace a plan that is already there.

```json
{
  "done": true,
  "message": "Onboarding complete. Welcome to Studio.",
  "mode": "playbook",
  "growth_plan": "…",
  "next_action": {
    "id": "review_growth_plan",
    "title": "Review your first growth plan in Account setup.",
    "href": "/studio/setup"
  }
}
```

If they have no usable website, `next_action.id` is `draft_page`: ask Ava to draft a page, and do not publish until they say yes. Nothing is published by this function.

`action` `status` returns the seat, the saved profile, `missing_required`, `filled`, `skipped`, and the next question. `action` `finish` completes when the interview is ready, or returns what is still open.

## Adjustments

Suggestions live in `public.onboarding_adjustments`. A row stores who suggested it, the field names, the value at the time, the proposed value, an optional note, and `pending`, `accepted`, `declined`, or `applied`, with timestamps.

```json
{ "action": "suggest", "fields": { "goals": "more calls this month" }, "note": "shorter goal" }
```

`suggested_by` in the body is ignored. This function always stores `seat_holder`, because the JWT belongs to the seat holder. `user_metadata` cannot mean "this is Ava". `app_metadata.role` is the owner flag, not an Ava flag.

A suggestion does not change `client_onboarding`. The seat holder decides:

```json
{ "action": "accept", "suggestion_id": "…" }
```

```json
{ "action": "decline", "suggestion_id": "…" }
```

```json
{ "action": "apply", "suggestion_id": "…" }
```

Accept marks `accepted` and does not write the profile. Decline marks `declined` and does not write. Apply writes the proposed text onto the caller's onboarding row and marks `applied` in one database transaction (`apply_onboarding_adjustment`). If a decline lands first, the profile is left unchanged. Applied and declined rows stay as they are. One suggestion can name every writable field (the cap is 40). `action` `list` returns up to 50 rows, newest first, with an optional `status` filter.

A direct edit applies immediately, because the seat holder owns the row, and is stored as an `applied` adjustment:

```json
{ "action": "save", "fields": { "personal_phone": "555-0100" }, "note": "updated from Studio" }
```

`field` plus `answer` or `value` is the same shape. Blank text does not erase a saved field. Tax id and license number are rejected (`code` `sensitive_field`) and are not stored on a suggestion. The writable list is `ONBOARDING_TEXT_FIELDS` without `ein_tax_id`.

### Trusted path for an Ava suggestion

The edge function cannot tell Ava from the seat holder. Both would present the user's JWT. The trusted path is server code that produced the suggestion itself, inserting with the service role:

- `user_id` is the signed-in seat holder, taken from the server session
- `suggested_by` is `ava`
- `status` is `pending`
- `client_onboarding` is not updated in that insert

The database trigger rejects `suggested_by = ava` from any other role. The seat holder still accepts, declines, or applies through this function. Apply is what writes the profile. There is no Studio route for that insert yet. Until there is one, `action` `suggest` remains a seat-holder suggestion.

## Deploy

Do not deploy this function, and do not run the migration on staging, until Shawn has reviewed the pull request.

After review:

1. Apply `supabase/migrations/20261201_beta_onboarding_interview.sql` on `digimark101-beta-staging` (`jwyqcoqmypipilcorfpo`).
2. Deploy the function from this repo so the dashboard copy is not left on version 2: `supabase functions deploy beta-onboarding`. `supabase/config.toml` sets `verify_jwt = true`.

Tests: `node --test tests/beta-onboarding.test.cjs`. They cover the interview rules with a fake database. They do not call the hosted project.
