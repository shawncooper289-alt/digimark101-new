-- Work desks that do not already have a table.
-- Additive and re-runnable. Creates tables, indexes, triggers, and policies.
-- Does not remove existing tables, does not update existing rows, and does not call a provider.
-- Do not run this from the app. Apply it by hand in the Supabase SQL editor after review.
-- Primary keys are uuid so they match owner_id and the other workspace tables.

create table if not exists public.landing_pages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  site_id uuid references public.sites (id) on delete set null,
  name text not null,
  path text not null default '',
  headline text not null default '',
  body text not null default '',
  status text not null default 'draft' check (status in ('draft', 'ready')),
  created_at timestamptz not null default now()
);

create table if not exists public.email_sequence_steps (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  position integer not null default 1 check (position > 0),
  subject text not null default '',
  body text not null default '',
  wait_days integer not null default 0 check (wait_days >= 0 and wait_days <= 365),
  status text not null default 'draft' check (status in ('draft', 'ready')),
  created_at timestamptz not null default now()
);

create table if not exists public.content_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  kind text not null default 'post' check (kind in ('post', 'article', 'script', 'caption')),
  body text not null default '',
  status text not null default 'draft' check (status in ('draft', 'ready')),
  created_at timestamptz not null default now()
);

create table if not exists public.membership_plans (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  description text not null default '',
  amount_cents integer not null default 0 check (amount_cents >= 0 and amount_cents <= 100000000),
  interval_key text not null default 'month' check (interval_key in ('once', 'month', 'year')),
  status text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  created_at timestamptz not null default now()
);

create table if not exists public.membership_enrollments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  plan_id uuid not null references public.membership_plans (id) on delete cascade,
  contact_id uuid references public.contacts (id) on delete set null,
  contact_name text not null default '',
  status text not null default 'invited' check (status in ('invited', 'listed', 'cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  summary text not null default '',
  status text not null default 'draft' check (status in ('draft', 'ready')),
  created_at timestamptz not null default now()
);

create table if not exists public.course_lessons (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  title text not null,
  body text not null default '',
  position integer not null default 1 check (position > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.course_enrollments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  contact_id uuid references public.contacts (id) on delete set null,
  contact_name text not null default '',
  status text not null default 'listed' check (status in ('listed', 'removed')),
  created_at timestamptz not null default now()
);

create table if not exists public.youtube_videos (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  description text not null default '',
  script text not null default '',
  status text not null default 'draft' check (status in ('draft', 'queued')),
  created_at timestamptz not null default now()
);

create table if not exists public.phone_calls (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  contact_id uuid references public.contacts (id) on delete set null,
  contact_name text not null default '',
  direction text not null default 'out' check (direction in ('in', 'out')),
  purpose text not null default '',
  notes text not null default '',
  status text not null default 'logged' check (status in ('logged', 'queued')),
  created_at timestamptz not null default now()
);

create table if not exists public.ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  network text not null default 'meta' check (network in ('meta', 'google', 'tiktok', 'other')),
  objective text not null default '',
  daily_budget_cents integer not null default 0 check (daily_budget_cents >= 0 and daily_budget_cents <= 100000000),
  status text not null default 'draft' check (status in ('draft', 'held')),
  created_at timestamptz not null default now()
);

create table if not exists public.ad_creatives (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  campaign_id uuid not null references public.ad_campaigns (id) on delete cascade,
  headline text not null,
  body text not null default '',
  status text not null default 'draft' check (status in ('draft', 'ready')),
  created_at timestamptz not null default now()
);

create table if not exists public.workspace_affiliates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  code text not null default '',
  href text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- Outbox statuses are the only legal values. "sent" is intentionally absent.
create table if not exists public.studio_outbox (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  desk text not null,
  action text not null,
  record_id uuid,
  summary text not null default '',
  status text not null check (status in ('pending_approval', 'not_connected', 'approved_held', 'rejected')),
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists landing_pages_owner_idx on public.landing_pages (owner_id, created_at desc);
create index if not exists landing_pages_workspace_idx on public.landing_pages (workspace_id);
create index if not exists landing_pages_site_idx on public.landing_pages (site_id);
create index if not exists email_sequence_steps_owner_idx on public.email_sequence_steps (owner_id, created_at desc);
create index if not exists email_sequence_steps_workspace_idx on public.email_sequence_steps (workspace_id);
create index if not exists email_sequence_steps_campaign_idx on public.email_sequence_steps (campaign_id, position);
create index if not exists content_items_owner_idx on public.content_items (owner_id, created_at desc);
create index if not exists content_items_workspace_idx on public.content_items (workspace_id);
create index if not exists membership_plans_owner_idx on public.membership_plans (owner_id, created_at desc);
create index if not exists membership_plans_workspace_idx on public.membership_plans (workspace_id);
create index if not exists membership_enrollments_owner_idx on public.membership_enrollments (owner_id, created_at desc);
create index if not exists membership_enrollments_workspace_idx on public.membership_enrollments (workspace_id);
create index if not exists membership_enrollments_plan_idx on public.membership_enrollments (plan_id);
create index if not exists membership_enrollments_contact_idx on public.membership_enrollments (contact_id);
create index if not exists courses_owner_idx on public.courses (owner_id, created_at desc);
create index if not exists courses_workspace_idx on public.courses (workspace_id);
create index if not exists course_lessons_owner_idx on public.course_lessons (owner_id);
create index if not exists course_lessons_workspace_idx on public.course_lessons (workspace_id);
create index if not exists course_lessons_course_idx on public.course_lessons (course_id, position);
create index if not exists course_enrollments_owner_idx on public.course_enrollments (owner_id);
create index if not exists course_enrollments_workspace_idx on public.course_enrollments (workspace_id);
create index if not exists course_enrollments_course_idx on public.course_enrollments (course_id);
create index if not exists course_enrollments_contact_idx on public.course_enrollments (contact_id);
create index if not exists youtube_videos_owner_idx on public.youtube_videos (owner_id, created_at desc);
create index if not exists youtube_videos_workspace_idx on public.youtube_videos (workspace_id);
create index if not exists phone_calls_owner_idx on public.phone_calls (owner_id, created_at desc);
create index if not exists phone_calls_workspace_idx on public.phone_calls (workspace_id);
create index if not exists phone_calls_contact_idx on public.phone_calls (contact_id);
create index if not exists ad_campaigns_owner_idx on public.ad_campaigns (owner_id, created_at desc);
create index if not exists ad_campaigns_workspace_idx on public.ad_campaigns (workspace_id);
create index if not exists ad_creatives_owner_idx on public.ad_creatives (owner_id);
create index if not exists ad_creatives_workspace_idx on public.ad_creatives (workspace_id);
create index if not exists ad_creatives_campaign_idx on public.ad_creatives (campaign_id);
create index if not exists workspace_affiliates_owner_idx on public.workspace_affiliates (owner_id, created_at desc);
create index if not exists workspace_affiliates_workspace_idx on public.workspace_affiliates (workspace_id);
create index if not exists studio_outbox_owner_idx on public.studio_outbox (owner_id, created_at desc);
create index if not exists studio_outbox_workspace_idx on public.studio_outbox (workspace_id);
create index if not exists studio_outbox_desk_idx on public.studio_outbox (owner_id, desk);

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'landing_pages', 'email_sequence_steps', 'content_items', 'membership_plans', 'membership_enrollments',
    'courses', 'course_lessons', 'course_enrollments', 'youtube_videos', 'phone_calls',
    'ad_campaigns', 'ad_creatives', 'workspace_affiliates', 'studio_outbox'
  ]
  loop
    execute format('drop trigger if exists assign_workspace_%I on public.%I', tbl, tbl);
    execute format(
      'create trigger assign_workspace_%I before insert or update on public.%I for each row execute function public.assign_workspace()',
      tbl, tbl
    );
    execute format('alter table public.%I enable row level security', tbl);
    execute format('drop policy if exists %I_access on public.%I', tbl, tbl);
    execute format(
      'create policy %I_access on public.%I for all to authenticated using ((select public.can_access_workspace(workspace_id, owner_id))) with check ((select public.can_access_workspace(workspace_id, owner_id)))',
      tbl, tbl
    );
    execute format('revoke all on public.%I from anon, public', tbl);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', tbl);
  end loop;
end $$;
