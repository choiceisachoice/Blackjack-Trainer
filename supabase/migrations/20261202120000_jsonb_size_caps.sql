-- Size caps on the jsonb columns a signed-in client writes itself.
--
-- Each of these is written by the browser through RLS ("own row"), so any
-- account could store a multi-megabyte blob in every row it owns, over and
-- over, and fill the database. Measured on the live data (2 Dec 2026):
--   training_sessions.details  537 rows, largest 1.2 kB, p99 1.1 kB
--   profiles.settings          101 rows, largest 0.6 kB, p99 0.6 kB
-- (challenge_state and bankroll_sessions.meta: small by design, not measured.)
--
-- 64 kB is ~50× the largest real row: no genuine session or setting gets near
-- it, and a write past it is refused with 23514 (check_violation) instead of
-- stored. Measured as the length of the JSON text, not pg_column_size, which
-- is the compressed size and changes with TOAST.
--
-- Added as plain (validated) constraints: should an existing row already be
-- over the limit, this migration fails as a whole and nothing changes —
-- loud, and no data touched. Raising a cap later is one more migration.

alter table public.training_sessions
  drop constraint if exists training_sessions_details_size,
  add constraint training_sessions_details_size
    check (octet_length(details::text) <= 65536);

alter table public.profiles
  drop constraint if exists profiles_settings_size,
  add constraint profiles_settings_size
    check (octet_length(settings::text) <= 65536),
  drop constraint if exists profiles_challenge_state_size,
  add constraint profiles_challenge_state_size
    check (octet_length(challenge_state::text) <= 65536);

alter table public.bankroll_sessions
  drop constraint if exists bankroll_sessions_meta_size,
  add constraint bankroll_sessions_meta_size
    check (octet_length(meta::text) <= 65536);
