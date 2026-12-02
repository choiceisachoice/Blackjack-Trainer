// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { migratedDb, asCaller, createUser, type Caller } from './pg-harness'

/**
 * Migration 20261202120000: the jsonb a client writes itself is capped at
 * 64 kB per value. Run as the browser's role, because that is who the cap is
 * for — and a real-sized row must still go through.
 */

let db: PGlite
let alice: string
const as = (sub: string): Caller => ({ role: 'authenticated', sub })

/** A JSON object whose text is about `bytes` long. */
const blob = (bytes: number) => JSON.stringify({ pad: 'x'.repeat(bytes) })

const insertSession = (details: string) => asCaller(db, as(alice), () => db.query(
  `insert into public.training_sessions
     (user_id, mode, counting_system, started_at, duration_seconds, total_questions, correct_answers, accuracy, best_streak, details)
   values ($1, 'speed', 'hi-lo', now(), 60, 10, 9, 0.9, 5, $2::jsonb)`,
  [alice, details],
))

beforeAll(async () => {
  db = await migratedDb()
  alice = await createUser(db, 'alice@example.com')
})

afterAll(async () => {
  await db.close()
})

describe('jsonb size caps', () => {
  it('stores a session of a realistic size, and one just under the cap', async () => {
    await expect(insertSession(blob(1_200))).resolves.toBeDefined()
    await expect(insertSession(blob(65_000))).resolves.toBeDefined()
  })

  it('refuses session details over 64 kB', async () => {
    await expect(insertSession(blob(70_000))).rejects.toThrow(/training_sessions_details_size/)
  })

  it('refuses oversized settings and challenge state on the profile', async () => {
    await db.query('insert into public.profiles (id) values ($1) on conflict do nothing', [alice])
    const update = (col: string) => asCaller(db, as(alice), () => db.query(
      `update public.profiles set ${col} = $1::jsonb where id = $2`, [blob(70_000), alice],
    ))
    await expect(update('settings')).rejects.toThrow(/profiles_settings_size/)
    await expect(update('challenge_state')).rejects.toThrow(/profiles_challenge_state_size/)
  })

  it('refuses oversized bankroll meta', async () => {
    await expect(asCaller(db, as(alice), () => db.query(
      `insert into public.bankroll_sessions (user_id, played_on, meta) values ($1, '2026-12-01', $2::jsonb)`,
      [alice, blob(70_000)],
    ))).rejects.toThrow(/bankroll_sessions_meta_size/)
  })
})
