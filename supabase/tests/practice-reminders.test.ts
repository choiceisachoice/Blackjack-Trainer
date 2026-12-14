// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { migratedDb, asCaller, createUser, migrationFiles, scalar, type Caller } from './pg-harness'

/**
 * Migration 20261214120000: who gets a practice reminder, when, and who can
 * switch it. The rule that matters most is the first one tested: no consent,
 * no mail.
 */

let db: PGlite
let alice: string
let bob: string
const service: Caller = { role: 'service_role' }
const as = (sub: string): Caller => ({ role: 'authenticated', sub })

interface Due { user_id: string; email: string; locale: string; token: string; stage: number; previous_sent_at: string | null; previous_stage: number | null }
const claim = (limit = 50) => asCaller(db, service, () =>
  db.query<Due>('select * from public.claim_practice_reminders($1)', [limit])).then(r => r.rows)
const turn = (user: string, on: boolean, locale = 'en') => asCaller(db, as(user), () =>
  db.query('select public.set_practice_reminder($1, $2)', [on, locale]))
const optedIn = (user: string, daysAgo: number) =>
  db.query(`update public.practice_reminders set opted_in_at = now() - make_interval(days => $2) where user_id = $1`, [user, daysAgo])
const practised = (user: string, daysAgo: number) => db.query(
  `insert into public.training_sessions (user_id, mode, counting_system, started_at, duration_seconds, total_questions, correct_answers, accuracy, best_streak, details)
   values ($1, 'speedDrill', 'hi-lo', now() - make_interval(days => $2), 60, 10, 9, 0.9, 5, '{}')`, [user, daysAgo])
const sent = (user: string, daysAgo: number, stage: number) => db.query(
  `update public.practice_reminders set last_sent_at = now() - make_interval(days => $2), last_stage = $3 where user_id = $1`, [user, daysAgo, stage])

beforeAll(async () => {
  db = await migratedDb()
  alice = await createUser(db, 'alice@example.com')
  bob = await createUser(db, 'bob@example.com')
})
afterAll(async () => { await db.close() })
beforeEach(async () => {
  await db.exec('delete from public.practice_reminders; delete from public.training_sessions; update auth.users set email_confirmed_at = now();')
})

describe('who is mailed', () => {
  it('nobody who did not ask for it, however long they have been away', async () => {
    await practised(alice, 60)
    expect(await claim()).toEqual([])
  })

  it('someone who asked, after five days without practice, in their language', async () => {
    await turn(alice, true, 'de')
    await optedIn(alice, 30)
    await practised(alice, 20)
    await practised(alice, 5)
    const due = await claim()
    expect(due).toHaveLength(1)
    expect(due[0]).toMatchObject({ user_id: alice, email: 'alice@example.com', locale: 'de', stage: 1, previous_sent_at: null })
  })

  it('not after four days, and not right after switching it on', async () => {
    await turn(alice, true)
    await optedIn(alice, 30)
    await practised(alice, 4)
    await turn(bob, true)
    await practised(bob, 40)
    expect(await claim()).toEqual([])
  })

  it('not at an address that was never confirmed', async () => {
    await turn(alice, true)
    await optedIn(alice, 30)
    await db.query('update auth.users set email_confirmed_at = null where id = $1', [alice])
    expect(await claim()).toEqual([])
  })
})

describe('how often', () => {
  it('never twice on the same day', async () => {
    await turn(alice, true)
    await optedIn(alice, 6)
    expect(await claim()).toHaveLength(1)
    expect(await claim()).toEqual([])
  })

  it('a second one after fourteen days, then no more', async () => {
    await turn(alice, true)
    await optedIn(alice, 14)
    await sent(alice, 9, 1)
    expect((await claim()).map(d => d.stage)).toEqual([2])
    await optedIn(alice, 200)
    await sent(alice, 100, 2)
    expect(await claim()).toEqual([])
  })

  it('starts again after the next practice', async () => {
    await turn(alice, true)
    await optedIn(alice, 200)
    await sent(alice, 100, 2)
    await practised(alice, 6)
    expect((await claim()).map(d => d.stage)).toEqual([1])
  })

  it('keeps a week between the two, even when the first went out late', async () => {
    await turn(alice, true)
    await optedIn(alice, 20)
    await sent(alice, 2, 1)
    expect(await claim()).toEqual([])
  })

  it('stays within the day’s limit and takes the rest the next time', async () => {
    await turn(alice, true)
    await optedIn(alice, 6)
    await turn(bob, true)
    await optedIn(bob, 9)
    expect((await claim(1)).map(d => d.user_id)).toEqual([bob])
    expect((await claim(1)).map(d => d.user_id)).toEqual([alice])
  })
})

describe('switching it', () => {
  const count = () => scalar<number>(db, 'select count(*)::int from public.practice_reminders')

  it('on twice keeps the link in mails already sent working', async () => {
    await turn(alice, true, 'de')
    const before = await scalar<string>(db, 'select token from public.practice_reminders')
    await turn(alice, true, 'fr')
    expect(await scalar<string>(db, 'select token from public.practice_reminders')).toBe(before)
    expect(await scalar<string>(db, 'select locale from public.practice_reminders')).toBe('fr')
  })

  it('off removes the record; an unknown language falls back to English', async () => {
    await turn(alice, true, 'xx')
    expect(await scalar<string>(db, 'select locale from public.practice_reminders')).toBe('en')
    await turn(alice, false)
    expect(await count()).toBe(0)
  })

  it('the link in the mail works signed out, and a wrong token changes nothing', async () => {
    await turn(alice, true)
    const token = await scalar<string>(db, 'select token from public.practice_reminders')
    const stop = (t: string) => asCaller(db, { role: 'anon' }, () => db.query('select public.stop_practice_reminder($1)', [t]))
    await stop('00000000-0000-4000-8000-000000000000')
    expect(await count()).toBe(1)
    await stop(token)
    await stop(token)
    expect(await count()).toBe(0)
  })

  it('goes with the account', async () => {
    const carol = await createUser(db, 'carol@example.com')
    await turn(carol, true)
    await db.query('delete from auth.users where id = $1', [carol])
    expect(await count()).toBe(0)
  })
})

describe('what a client may not do', () => {
  it('reads only its own switch, never the token', async () => {
    await turn(alice, true)
    await turn(bob, true)
    const own = await asCaller(db, as(alice), () => db.query<{ user_id: string }>('select user_id, opted_in_at from public.practice_reminders'))
    expect(own.rows.map(r => r.user_id)).toEqual([alice])
    await expect(asCaller(db, as(alice), () => db.query('select token from public.practice_reminders'))).rejects.toThrow(/permission denied/)
  })

  it('cannot write the table, claim, or switch without a sign-in', async () => {
    await expect(asCaller(db, as(alice), () => db.query('insert into public.practice_reminders (user_id) values ($1)', [bob]))).rejects.toThrow(/permission denied/)
    await expect(asCaller(db, as(alice), () => db.query('select * from public.claim_practice_reminders(5)'))).rejects.toThrow(/permission denied/)
    await expect(asCaller(db, { role: 'anon' }, () => db.query('select public.set_practice_reminder(true)'))).rejects.toThrow(/permission denied/)
  })
})

it('can be pasted twice', async () => {
  await turn(alice, true)
  const file = migrationFiles().find(f => f.includes('practice_reminders'))!
  await db.exec(readFileSync(file, 'utf8'))
  expect(await scalar<number>(db, 'select count(*)::int from public.practice_reminders')).toBe(1)
})
