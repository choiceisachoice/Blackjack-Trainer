-- An e-mail to the owner when the app reports a failure (checkout, portal,
-- export, ...), at most one per hour.
--
-- Until now a row in `client_failures` was only seen by someone opening
-- /admin/analytics. The `failure-alert` Edge Function is called on every new
-- row (a Database Webhook, set up once in the dashboard) and asks this
-- function whether it may send. The answer is the time of the previous mail,
-- so the mail can list everything since then — including failures that came
-- in during the quiet hour and were not mailed on their own.
--
-- Only `service_role` may call it; no client can read or change the state.

create table if not exists public.failure_alert_state (
  id           integer     primary key default 1 check (id = 1),
  last_sent_at timestamptz not null default '-infinity'
);
insert into public.failure_alert_state (id) values (1) on conflict (id) do nothing;
alter table public.failure_alert_state enable row level security;
revoke all on public.failure_alert_state from anon, authenticated;

/**
 * Claim the right to send an alert.
 *
 * Returns the time of the previous alert ('-infinity' if there never was one)
 * and records now() as the new one — or returns NULL when an alert went out
 * less than `p_cooldown_seconds` ago. One UPDATE, so two failures arriving
 * together cannot both send.
 */
create or replace function public.claim_failure_alert(p_cooldown_seconds integer default 3600)
returns timestamptz
language plpgsql
security definer set search_path = public
as $$
declare
  v_previous timestamptz;
begin
  update public.failure_alert_state s
     set last_sent_at = now()
    from (select last_sent_at as prev from public.failure_alert_state where id = 1 for update) p
   where s.id = 1
     and p.prev < now() - make_interval(secs => p_cooldown_seconds)
  returning p.prev into v_previous;
  return v_previous;
end;
$$;

revoke all on function public.claim_failure_alert(integer) from public, anon, authenticated;
grant execute on function public.claim_failure_alert(integer) to service_role;
