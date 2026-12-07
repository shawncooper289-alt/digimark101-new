-- Service-only inbox. A webhook is acknowledged only after the insert succeeds.
create table if not exists public.meta_messenger_inbox (
  page_id text not null,
  message_id text not null,
  sender_id text not null,
  body text not null,
  event_time timestamptz not null,
  reply text,
  status text not null default 'queued' check (status in ('queued', 'processing', 'sending', 'sent', 'failed', 'expired', 'delivery_unknown')),
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  claimed_at timestamptz,
  claim_token uuid,
  created_at timestamptz not null default now(),
  primary key (page_id, message_id)
);
alter table public.meta_messenger_inbox enable row level security;
revoke all on public.meta_messenger_inbox from public, anon, authenticated;
grant select, insert, update, delete on public.meta_messenger_inbox to service_role;
create index if not exists meta_messenger_queue_idx on public.meta_messenger_inbox (page_id, available_at) where status = 'queued';

-- Atomic claims allow webhook background work and cron recovery to overlap.
-- Never automatically resend after an ambiguous Send API outcome.
create or replace function public.claim_meta_message(target_page text)
returns setof public.meta_messenger_inbox
language plpgsql security invoker set search_path = '' as $$
begin
  update public.meta_messenger_inbox
    set status = 'delivery_unknown'
    where page_id = target_page and status = 'sending' and claimed_at < now() - interval '5 minutes';
  update public.meta_messenger_inbox
    set status = case when attempts >= 5 then 'failed' else 'queued' end,
        claim_token = null
    where page_id = target_page and status = 'processing' and claimed_at < now() - interval '5 minutes';
  return query
    update public.meta_messenger_inbox as inbox
    set status = 'processing', attempts = inbox.attempts + 1,
        claimed_at = now(), claim_token = gen_random_uuid()
    where (inbox.page_id, inbox.message_id) = (
      select q.page_id, q.message_id from public.meta_messenger_inbox q
      where q.page_id = target_page and q.status = 'queued' and q.available_at <= now()
      order by q.event_time for update skip locked limit 1
    ) returning inbox.*;
end;
$$;
revoke all on function public.claim_meta_message(text) from public, anon, authenticated;
grant execute on function public.claim_meta_message(text) to service_role;
