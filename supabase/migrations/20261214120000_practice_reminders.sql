-- Practice reminders: an e-mail to someone who asked for it and has stopped
-- practising.
--
-- Idempotent on purpose: the owner pastes this file into the SQL editor, and
-- running it twice must change nothing.
--
-- ── Consent is the row ──
--
-- Nobody is mailed who did not switch it on. A row in `practice_reminders` is
-- the consent (when, in which language); switching off deletes it. There is no
-- "off" row and no default, so "everyone with an account" cannot happen by
-- mistake. Addresses are confirmed at sign-up (Supabase "Confirm email"), and
-- an unconfirmed one is skipped here as well.
--
-- ── How often ──
--
-- One mail after 5 days without practice, a second and last one after 14.
-- Then nothing until the person has practised again. At most `p_limit` a day:
-- the mail plan allows 100 a day and the withdrawal receipts share it.
--
-- ── Who may do what ──
--
-- A signed-in user reads whether their own reminder is on, and switches it
-- with `set_practice_reminder`. The token in the mail's unsubscribe link is
-- never readable by a client. Only `service_role` (the `practice-reminder`
-- Edge Function, once a day) may claim what is due.

create table if not exists public.practice_reminders (
  user_id      uuid        primary key references auth.users (id) on delete cascade,
  opted_in_at  timestamptz not null default now(),
  locale       text        not null default 'en' check (locale in ('en', 'de', 'fr', 'it', 'es', 'pt', 'tr')),
  -- What the unsubscribe link carries: it must work without a sign-in.
  token        uuid        not null default gen_random_uuid() unique,
  last_sent_at timestamptz,
  last_stage   smallint    check (last_stage in (1, 2))
);

alter table public.practice_reminders enable row level security;
revoke all on public.practice_reminders from anon, authenticated;
grant select (user_id, opted_in_at) on public.practice_reminders to authenticated;

drop policy if exists "practice_reminders: read own" on public.practice_reminders;
create policy "practice_reminders: read own"
  on public.practice_reminders
  for select
  to authenticated
  using (user_id = auth.uid());

/**
 * Switch the caller's own reminder on or off.
 *
 * On twice keeps the first consent's date and the token of mails already sent;
 * only the language follows. Off deletes the row.
 */
create or replace function public.set_practice_reminder(p_on boolean, p_locale text default 'en')
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_on is true then
    insert into public.practice_reminders (user_id, locale)
    values (v_user, case when p_locale in ('en', 'de', 'fr', 'it', 'es', 'pt', 'tr') then p_locale else 'en' end)
    on conflict (user_id) do update set locale = excluded.locale;
  else
    delete from public.practice_reminders where user_id = v_user;
  end if;
end;
$$;

revoke all on function public.set_practice_reminder(boolean, text) from public, anon, authenticated;
grant execute on function public.set_practice_reminder(boolean, text) to authenticated;

/**
 * Switch a reminder off with the token from the mail, without a sign-in.
 *
 * Returns nothing, whether or not the token existed: the answer must not tell
 * a guesser anything, and a second click on the link is as good as the first.
 */
create or replace function public.stop_practice_reminder(p_token uuid)
returns void
language sql
security definer set search_path = ''
as $$
  delete from public.practice_reminders where token = p_token;
$$;

revoke all on function public.stop_practice_reminder(uuid) from public, anon, authenticated;
grant execute on function public.stop_practice_reminder(uuid) to anon, authenticated, service_role;

/**
 * Take the reminders that are due, and mark them as sent.
 *
 * "Last practice" is the latest training session, or the moment of switching
 * the reminder on if that is later — nobody is mailed the day after signing up
 * for it because their last session was a month ago. A session dated in the
 * future (a wrong clock) counts as now.
 *
 * Marked before the mail goes out, with `skip locked`: two runs at once cannot
 * both mail the same person. The previous values come back with each row, so
 * the function can hand a row back when the mail service was down.
 */
create or replace function public.claim_practice_reminders(p_limit integer default 50)
returns table (
  user_id uuid, email text, locale text, token uuid, stage smallint,
  previous_sent_at timestamptz, previous_stage smallint
)
language plpgsql
security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
  with locked as (
    select r.user_id, r.opted_in_at, r.last_sent_at, r.last_stage
      from public.practice_reminders r
       for update skip locked
  ),
  idle as (
    select l.user_id, l.last_sent_at, l.last_stage, u.email::text as email,
           greatest(l.opted_in_at, (
             select max(least(s.started_at, now()))
               from public.training_sessions s where s.user_id = l.user_id
           )) as since
      from locked l
      join auth.users u on u.id = l.user_id
     where u.email is not null and u.email_confirmed_at is not null
  ),
  due as (
    select i.user_id, i.email, i.since, i.last_sent_at, i.last_stage,
           (case
             when i.last_sent_at is null or i.last_sent_at < i.since then
               case when i.since <= now() - interval '5 days' then 1 end
             when i.last_stage = 1
              and i.since <= now() - interval '14 days'
              and i.last_sent_at <= now() - interval '7 days' then 2
           end)::smallint as stage
      from idle i
  ),
  picked as (
    select * from due d where d.stage is not null
     order by d.since
     limit greatest(p_limit, 0)
  )
  update public.practice_reminders r
     set last_sent_at = now(), last_stage = p.stage
    from picked p
   where r.user_id = p.user_id
  returning r.user_id, p.email, r.locale, r.token, p.stage, p.last_sent_at, p.last_stage;
end;
$$;

revoke all on function public.claim_practice_reminders(integer) from public, anon, authenticated;
grant execute on function public.claim_practice_reminders(integer) to service_role;
