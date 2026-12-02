// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { migratedDb, asCaller, createUser, scalar, type Caller } from './pg-harness'

/**
 * Migration 20261203120000: the per-account counter behind the Edge
 * Functions' rate limits. Callable by service_role only.
 */

let db: PGlite
let alice: string
let bob: string

const service: Caller = { role: 'service_role' }
const consume = (user: string, bucket = 'checkout', max = 3, windowSeconds = 600) =>
  asCaller(db, service, () => scalar<boolean>(db,
    'select public.consume_rate_limit($1, $2, $3, $4)', [user, bucket, max, windowSeconds]))

beforeAll(async () => {
  db = await migratedDb()
  alice = await createUser(db, 'alice@example.com')
  bob = await createUser(db, 'bob@example.com')
})

afterAll(async () => {
  await db.close()
})

beforeEach(async () => {
  await db.exec('delete from public.function_rate_limits;')
})

describe('consume_rate_limit', () => {
  it('allows up to the limit, then refuses', async () => {
    expect(await consume(alice)).toBe(true)
    expect(await consume(alice)).toBe(true)
    expect(await consume(alice)).toBe(true)
    expect(await consume(alice)).toBe(false)
  })

  it('counts each account and each bucket on its own', async () => {
    for (let i = 0; i < 3; i++) await consume(alice)
    expect(await consume(alice)).toBe(false)
    expect(await consume(bob)).toBe(true)
    expect(await consume(alice, 'portal')).toBe(true)
  })

  it('starts a fresh window once the old one has passed', async () => {
    for (let i = 0; i < 4; i++) await consume(alice)
    await db.query(`update public.function_rate_limits set window_start = now() - interval '11 minutes' where user_id = $1`, [alice])
    expect(await consume(alice)).toBe(true)
    expect(await scalar<number>(db, 'select hits from public.function_rate_limits where user_id = $1', [alice])).toBe(1)
  })

  it('keeps one row per account and bucket', async () => {
    for (let i = 0; i < 10; i++) await consume(alice)
    expect(await scalar<number>(db, 'select count(*)::int from public.function_rate_limits')).toBe(1)
  })

  it('cannot be called or read by a signed-in client', async () => {
    const browser: Caller = { role: 'authenticated', sub: alice }
    await expect(asCaller(db, browser, () => db.query(
      'select public.consume_rate_limit($1, $2, 1, 60)', [alice, 'checkout']))).rejects.toThrow(/permission denied/)
    await expect(asCaller(db, browser, () => db.query('select * from public.function_rate_limits'))).rejects.toThrow(/permission denied/)
  })
})
