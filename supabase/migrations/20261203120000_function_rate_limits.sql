-- Per-account rate limits for the Edge Functions that call Stripe or send mail.
--
-- Every one of them requires a signed-in, e-mail-confirmed account, so the
-- risk is not the anonymous internet but one account in a loop. What that loop
-- would cost is shared: Stripe's API rate limit is per Stripe account, so one
-- user hammering `get-subscription` or `create-checkout-session` could get
-- real buyers' checkouts refused; and `withdraw-contract` sends mail on a
-- Resend plan with 100 messages a day.
--
-- One row per (user, bucket), overwritten when its window has passed, so the
-- table is bounded by accounts × buckets and needs no purge job. The limits
-- themselves live in the functions (`_shared/rate-limit.ts`); the database
-- only counts.
--
-- Only `service_role` (the functions) may call it. No client can read, write
-- or call anything here.

create table if not exists public.function_rate_limits (
  user_id      uuid        not null references auth.users (id) on delete cascade,
  bucket       text        not null,
  window_start timestamptz not null,
  hits         integer     not null,
  primary key (user_id, bucket)
);
alter table public.function_rate_limits enable row level security;
revoke all on public.function_rate_limits from anon, authenticated;

/**
 * Count one call and say whether it is within the limit.
 *
 * Atomic under concurrency: a single upsert, so two simultaneous calls cannot
 * both read "one left". A call past the limit is still counted, which keeps a
 * hammering client refused until its window ends.
 */
create or replace function public.consume_rate_limit(
  p_user uuid, p_bucket text, p_max integer, p_window_seconds integer
) returns boolean
language plpgsql
security definer set search_path = public
as $$
declare
  v_hits integer;
begin
  insert into public.function_rate_limits as r (user_id, bucket, window_start, hits)
  values (p_user, p_bucket, now(), 1)
  on conflict (user_id, bucket) do update
    set window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds)
                            then now() else r.window_start end,
        hits = case when r.window_start < now() - make_interval(secs => p_window_seconds)
                    then 1 else r.hits + 1 end
  returning hits into v_hits;
  return v_hits <= p_max;
end;
$$;

revoke all on function public.consume_rate_limit(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(uuid, text, integer, integer) to service_role;
