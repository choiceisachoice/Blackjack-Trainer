-- Contract withdrawals (Widerruf): the record of every withdrawal received
-- through the account page's withdrawal function (§ 356a BGB, Directive (EU)
-- 2023/2673).
--
-- Idempotent on purpose: the owner pastes this file into the SQL editor, and
-- running it twice must change nothing (`if not exists`, `or replace`,
-- `drop policy if exists`).
--
-- ── The shape of the access ──
--
-- Exactly one writer: the `withdraw-contract` Edge Function, with the
-- service-role key (which bypasses RLS). No SECURITY DEFINER function, no
-- client INSERT/UPDATE/DELETE policy, and those privileges are revoked from
-- `anon` and `authenticated` as well — a withdrawal is a legal record, and a
-- browser that could write one could also forge or erase one.
--
-- A signed-in user may SELECT their own rows (so the account page can show
-- the receipt again after a reload). Nobody else may read anything.
--
-- ── Why the row outlives the account ──
--
-- `user_id` is `on delete set null`: the record is the operator's proof that a
-- withdrawal arrived (and when), which is needed after the customer has deleted
-- their account just as much as before. Name, e-mail and contract stay on the
-- row for that reason. Kept for 3 years after receipt (the privacy policy says
-- so), then deleted by `contract_withdrawals_purge`.

-- ═══════════════════════════════════════════════════════════════════════════
-- 1. The table
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists public.contract_withdrawals (
  id                       uuid        primary key default gen_random_uuid(),
  user_id                  uuid        references auth.users (id) on delete set null,
  -- What the customer stated in the form.
  name                     text        not null check (char_length(name) between 1 and 120),
  email                    text        not null check (char_length(email) between 3 and 254),
  -- The contract: the Stripe subscription id. Unique — one withdrawal per
  -- subscription; a repeat returns the first receipt.
  contract_ref             text        not null,
  plan                     text        check (plan in ('monthly', 'yearly')),
  subscription_started_at  timestamptz,
  received_at              timestamptz not null default now(),
  -- The owner's assessment, computed by the Edge Function (advisory: the
  -- owner decides). Null where it could not be determined.
  within_period            boolean,
  country                  text,
  locale                   text        not null default 'en',
  consent_immediate_start  boolean,
  amount_paid_minor        integer,
  currency                 text,
  days_used                integer,
  days_in_term             integer,
  refund_minor             integer,
  -- Whether the confirmation of receipt reached Resend, and the owner's copy.
  email_sent               boolean     not null default false,
  owner_notified           boolean     not null default false,
  constraint contract_withdrawals_contract_ref_key unique (contract_ref)
);

create index if not exists contract_withdrawals_user_idx
  on public.contract_withdrawals (user_id) where user_id is not null;
create index if not exists contract_withdrawals_received_idx
  on public.contract_withdrawals (received_at);

alter table public.contract_withdrawals enable row level security;

-- Supabase's default privileges grant everything on new public tables to
-- `anon` and `authenticated`. Take it all back, then give `authenticated`
-- SELECT only; the policy below narrows that to their own rows.
revoke all on public.contract_withdrawals from anon, authenticated;
grant select on public.contract_withdrawals to authenticated;

drop policy if exists "contract_withdrawals: read own" on public.contract_withdrawals;
create policy "contract_withdrawals: read own"
  on public.contract_withdrawals
  for select
  to authenticated
  using (user_id = auth.uid());

-- ═══════════════════════════════════════════════════════════════════════════
-- 2. Retention: 3 years after receipt
-- ═══════════════════════════════════════════════════════════════════════════

create or replace function public.contract_withdrawals_purge(p_older_than interval default interval '3 years')
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted bigint;
begin
  delete from public.contract_withdrawals where received_at < now() - p_older_than;
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.contract_withdrawals_purge(interval) from public, anon, authenticated;

-- Weekly, like the other purges (migration 20261118120000), and written the
-- same way: only where pg_cron exists, dynamic SQL, idempotent, a failure is a
-- WARNING. Check once after running:
--   select jobname, schedule, command from cron.job order by jobname;
-- must list `contract-withdrawals-purge`.
do $cron$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    raise notice 'pg_cron is not available here: contract-withdrawals-purge not scheduled';
    return;
  end if;

  begin
    execute 'create extension if not exists pg_cron';
    execute $sql$
      select cron.unschedule(jobid) from cron.job
      where jobname = 'contract-withdrawals-purge'
    $sql$;
    execute $sql$
      select cron.schedule('contract-withdrawals-purge', '35 3 * * 1',
                           'select public.contract_withdrawals_purge()')
    $sql$;
  exception when others then
    raise warning 'contract-withdrawals-purge NOT scheduled (%). Schedule it by hand: see migration 20261201120000.', sqlerrm;
  end;
end;
$cron$;
