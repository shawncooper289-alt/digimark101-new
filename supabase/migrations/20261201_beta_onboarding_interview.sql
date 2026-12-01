-- Beta onboarding interview: skip memory, seat lookup, and adjustment history.
-- Safe to re-run. Apply after 20261110_setup_plain_language.sql.
-- Does not activate a seat and does not replace deliver_seat.
--
-- client_onboarding stays readable and writable only by the signed-in user.
-- The new suggestion table is the same: a user sees and changes only their rows.
-- Ava cannot be attributed from the caller's JWT. suggested_by ava is inserted
-- only by the service role, from server code that produced the suggestion.
-- This file does not grant that path to anon or authenticated.
--
-- beta_seat_for_caller is security definer because seats_select matches
-- auth.uid() = user_id, and a pending beta seat is stored before that id
-- exists. The function returns only kind, is_beta, source, and status for
-- the signed-in user, matched by auth.uid() or that user's auth email.
-- It is not granted to anon.

alter table public.client_onboarding
  add column if not exists skipped_fields text[] not null default '{}'::text[];

alter table public.client_onboarding
  drop constraint if exists client_onboarding_skipped_fields_check;

-- skippable_fields: keep aligned with SKIPPABLE_FIELDS
alter table public.client_onboarding
  add constraint client_onboarding_skipped_fields_check
  check (skipped_fields <@ array[
    'business_email',
    'personal_phone',
    'business_phone',
    'business_address',
    'facebook_url',
    'instagram_url',
    'google_business_url',
    'linkedin_url',
    'tiktok_url',
    'youtube_url',
    'x_url',
    'legal_business_name',
    'dba_name',
    'business_type',
    'privacy_policy_url',
    'terms_url',
    'niche',
    'service_area',
    'offer',
    'pricing',
    'target_customer',
    'goals',
    'current_tools',
    'brand_colors',
    'logo_note',
    'booking_hours',
    'lead_sources',
    'compliance_notes',
    'social_profiles',
    'main_roadblock',
    'growth_plan'
  ]::text[]);
-- end_skippable_fields

do $$
begin
  if exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'client_onboarding'
      and policyname = 'Users can update their own onboarding'
  ) then
    alter policy "Users can update their own onboarding"
      on public.client_onboarding
      using ((select auth.uid()) = user_id)
      with check ((select auth.uid()) = user_id);
  else
    create policy "Users can update their own onboarding"
      on public.client_onboarding
      for update
      to authenticated
      using ((select auth.uid()) = user_id)
      with check ((select auth.uid()) = user_id);
  end if;
end
$$;

create or replace function public.beta_seat_for_caller()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  caller_email text;
  found_status text;
  found_source text;
  found_beta boolean;
  kind text;
begin
  if uid is null then
    return jsonb_build_object('kind', 'not_beta', 'is_beta', false, 'source', null, 'status', null);
  end if;

  select lower(u.email)
    into caller_email
  from auth.users as u
  where u.id = uid;

  select s.status, s.source, s.is_beta
    into found_status, found_source, found_beta
  from public.seats as s
  where s.status in ('pending', 'active')
    and (
      s.user_id = uid
      or (caller_email is not null and lower(s.email) = caller_email)
    )
  order by
    case when s.user_id = uid then 0 else 1 end,
    case when s.status = 'active' then 0 else 1 end,
    s.updated_at desc
  limit 1;

  if not found then
    return jsonb_build_object('kind', 'not_beta', 'is_beta', false, 'source', null, 'status', null);
  end if;

  if coalesce(found_beta, false) or found_source = 'beta' then
    kind := case when found_status = 'active' then 'active' else 'pending' end;
  else
    kind := 'not_beta';
  end if;

  return jsonb_build_object(
    'kind', kind,
    'is_beta', coalesce(found_beta, false),
    'source', found_source,
    'status', found_status
  );
end;
$$;

revoke all on function public.beta_seat_for_caller() from public, anon;
grant execute on function public.beta_seat_for_caller() to authenticated;

create table if not exists public.onboarding_adjustments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  suggested_by text not null,
  field_names text[] not null,
  current_value jsonb not null default '{}'::jsonb,
  proposed_value jsonb not null,
  note text,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz,
  constraint onboarding_adjustments_suggested_by_check check (suggested_by in ('seat_holder', 'ava')),
  constraint onboarding_adjustments_status_check check (status in ('pending', 'accepted', 'declined', 'applied')),
  constraint onboarding_adjustments_fields_check check (cardinality(field_names) between 1 and 40),
  constraint onboarding_adjustments_note_check check (note is null or char_length(note) between 1 and 2000)
);

alter table public.onboarding_adjustments drop constraint if exists onboarding_adjustments_fields_check;
alter table public.onboarding_adjustments
  add constraint onboarding_adjustments_fields_check
  check (cardinality(field_names) between 1 and 40);

alter table public.onboarding_adjustments enable row level security;

drop policy if exists onboarding_adjustments_select on public.onboarding_adjustments;
create policy onboarding_adjustments_select
  on public.onboarding_adjustments
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists onboarding_adjustments_insert on public.onboarding_adjustments;
create policy onboarding_adjustments_insert
  on public.onboarding_adjustments
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and suggested_by = 'seat_holder'
  );

drop policy if exists onboarding_adjustments_update on public.onboarding_adjustments;
create policy onboarding_adjustments_update
  on public.onboarding_adjustments
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on table public.onboarding_adjustments from public, anon;
grant select, insert, update on table public.onboarding_adjustments to authenticated;
grant select, insert, update, delete on table public.onboarding_adjustments to service_role;

create index if not exists onboarding_adjustments_user_status_idx
  on public.onboarding_adjustments (user_id, status, created_at desc);

create or replace function public.onboarding_adjustments_guard()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  -- writable_fields: keep aligned with WRITABLE_FIELDS
  allowed text[] := array[
    'client_name',
    'personal_email',
    'business_email',
    'business_name',
    'personal_phone',
    'business_phone',
    'business_address',
    'business_website',
    'facebook_url',
    'instagram_url',
    'google_business_url',
    'linkedin_url',
    'tiktok_url',
    'youtube_url',
    'x_url',
    'legal_business_name',
    'dba_name',
    'business_type',
    'privacy_policy_url',
    'terms_url',
    'niche',
    'service_area',
    'offer',
    'pricing',
    'target_customer',
    'goals',
    'current_tools',
    'brand_colors',
    'logo_note',
    'booking_hours',
    'lead_sources',
    'compliance_notes',
    'social_profiles',
    'main_roadblock',
    'growth_plan'
  ];
  -- banned_fields: never store these on a suggestion
  banned text[] := array['ein_tax_id', 'business_license_number'];
  proposed_keys text[];
  named_keys text[];
begin
  if new.field_names is null or cardinality(new.field_names) < 1 or cardinality(new.field_names) > 40 then
    raise exception 'field_names';
  end if;
  if new.field_names && banned or not (new.field_names <@ allowed) then
    raise exception 'field is not writable';
  end if;

  select coalesce(array_agg(keys.key order by keys.key), '{}'::text[])
    into proposed_keys
  from jsonb_object_keys(coalesce(new.proposed_value, '{}'::jsonb)) as keys(key);

  select coalesce(array_agg(names.field order by names.field), '{}'::text[])
    into named_keys
  from unnest(new.field_names) as names(field);

  if proposed_keys is distinct from named_keys then
    raise exception 'proposed_value must match field_names';
  end if;

  if exists (
    select 1
    from jsonb_object_keys(coalesce(new.current_value, '{}'::jsonb)) as current_key(key)
    where current_key.key <> all (new.field_names)
  ) then
    raise exception 'current_value has a field outside this suggestion';
  end if;

  if exists (
    select 1
    from jsonb_each(coalesce(new.proposed_value, '{}'::jsonb)) as item
    where jsonb_typeof(item.value) <> 'string'
      or char_length(item.value #>> '{}') > 2000
      or char_length(btrim(item.value #>> '{}')) < 1
  ) then
    raise exception 'proposed values must be non-empty text up to 2000 characters';
  end if;

  if exists (
    select 1
    from jsonb_each(coalesce(new.current_value, '{}'::jsonb)) as item
    where jsonb_typeof(item.value) <> 'string'
      or char_length(item.value #>> '{}') > 2000
      or char_length(btrim(item.value #>> '{}')) < 1
  ) then
    raise exception 'current values must be non-empty text up to 2000 characters';
  end if;

  if tg_op = 'INSERT' and new.suggested_by = 'ava' then
    if coalesce(auth.jwt() ->> 'role', '') is distinct from 'service_role'
       and current_user is distinct from 'service_role' then
      raise exception 'Ava suggestions are stored by the trusted server path';
    end if;
  end if;

  if tg_op = 'INSERT' and new.suggested_by = 'seat_holder' then
    if coalesce(auth.jwt() ->> 'role', '') is distinct from 'service_role'
       and current_user is distinct from 'service_role'
       and new.user_id is distinct from auth.uid() then
      raise exception 'user_id must be the signed-in user';
    end if;
  end if;

  if tg_op = 'INSERT' then
    new.created_at := pg_catalog.now();
    new.updated_at := pg_catalog.now();
    if new.status in ('accepted', 'declined', 'applied') then
      new.resolved_at := pg_catalog.now();
    elsif new.status = 'pending' then
      new.resolved_at := null;
    end if;
  end if;

  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id
       or new.user_id is distinct from old.user_id
       or new.suggested_by is distinct from old.suggested_by
       or new.field_names is distinct from old.field_names
       or new.current_value is distinct from old.current_value
       or new.proposed_value is distinct from old.proposed_value
       or new.note is distinct from old.note
       or new.created_at is distinct from old.created_at then
      raise exception 'only status can change';
    end if;
    if old.status = 'applied' and new.status is distinct from 'applied' then
      raise exception 'applied is final';
    end if;
    if old.status = 'declined' and new.status is distinct from 'declined' then
      raise exception 'declined is final';
    end if;
    if old.status = 'accepted' and new.status not in ('accepted', 'applied', 'declined') then
      raise exception 'accepted can be applied or declined';
    end if;
    if old.status = 'pending' and new.status not in ('pending', 'accepted', 'declined', 'applied') then
      raise exception 'pending can be accepted, declined, or applied';
    end if;
    if new.status in ('accepted', 'declined', 'applied') and old.status is distinct from new.status then
      new.resolved_at := pg_catalog.now();
    end if;
    new.updated_at := pg_catalog.now();
  end if;

  return new;
end;
$$;

revoke all on function public.onboarding_adjustments_guard() from public, anon, authenticated;

drop trigger if exists onboarding_adjustments_guard_trg on public.onboarding_adjustments;
create trigger onboarding_adjustments_guard_trg
  before insert or update on public.onboarding_adjustments
  for each row execute function public.onboarding_adjustments_guard();

-- Apply a suggestion and write the profile in one transaction.
-- A decline that lands first leaves the profile unchanged. A decline that
-- lands second sees status applied and is rejected by the guard trigger.
create or replace function public.apply_onboarding_adjustment(adjustment_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  row public.onboarding_adjustments%rowtype;
  allowed text[] := array[
    'client_name',
    'personal_email',
    'business_email',
    'business_name',
    'personal_phone',
    'business_phone',
    'business_address',
    'business_website',
    'facebook_url',
    'instagram_url',
    'google_business_url',
    'linkedin_url',
    'tiktok_url',
    'youtube_url',
    'x_url',
    'legal_business_name',
    'dba_name',
    'business_type',
    'privacy_policy_url',
    'terms_url',
    'niche',
    'service_area',
    'offer',
    'pricing',
    'target_customer',
    'goals',
    'current_tools',
    'brand_colors',
    'logo_note',
    'booking_hours',
    'lead_sources',
    'compliance_notes',
    'social_profiles',
    'main_roadblock',
    'growth_plan'
  ];
  banned text[] := array['ein_tax_id', 'business_license_number'];
  entry record;
  applied_names text[] := '{}';
  wrote int;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'code', 'auth');
  end if;

  select *
    into row
  from public.onboarding_adjustments
  where id = adjustment_id
    and user_id = (select auth.uid())
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;

  if row.status = 'applied' then
    return jsonb_build_object('ok', true, 'code', 'unchanged', 'status', 'applied');
  end if;

  if row.status not in ('pending', 'accepted') then
    return jsonb_build_object('ok', false, 'code', 'conflict', 'status', row.status);
  end if;

  for entry in
    select keys.key, keys.value
    from jsonb_each_text(row.proposed_value) as keys(key, value)
  loop
    if entry.key = any (banned) or not (entry.key = any (allowed)) or btrim(entry.value) = '' then
      continue;
    end if;
    applied_names := applied_names || entry.key;
  end loop;

  if cardinality(applied_names) < 1 then
    return jsonb_build_object('ok', false, 'code', 'empty');
  end if;

  insert into public.client_onboarding (user_id)
  values ((select auth.uid()))
  on conflict (user_id) do nothing;

  for entry in
    select keys.key, keys.value
    from jsonb_each_text(row.proposed_value) as keys(key, value)
  loop
    if not (entry.key = any (applied_names)) then
      continue;
    end if;
    execute format(
      'update public.client_onboarding set %I = $1, updated_at = pg_catalog.now() where user_id = (select auth.uid())',
      entry.key
    ) using left(btrim(entry.value), 2000);
  end loop;

  update public.client_onboarding
  set skipped_fields = coalesce((
    select array_agg(field)
    from unnest(skipped_fields) as field
    where not (field = any (applied_names))
  ), '{}'::text[])
  where user_id = (select auth.uid());

  update public.onboarding_adjustments
  set status = 'applied'
  where id = row.id
    and user_id = (select auth.uid())
    and status in ('pending', 'accepted');
  get diagnostics wrote = row_count;
  if wrote <> 1 then
    raise exception 'suggestion changed before it could be applied';
  end if;

  return jsonb_build_object('ok', true, 'code', 'applied', 'status', 'applied');
end;
$$;

revoke all on function public.apply_onboarding_adjustment(uuid) from public, anon;
grant execute on function public.apply_onboarding_adjustment(uuid) to authenticated;
