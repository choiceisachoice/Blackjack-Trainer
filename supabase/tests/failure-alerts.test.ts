// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { migratedDb, asCaller, createUser, type Caller } from './pg-harness'

/**
 * Migration 20261204120000: the one-mail-an-hour throttle behind the owner's
 * failure alert. Callable by service_role only.
 */

let db: PGlite
let alice: string
const service: Caller = { role: 'service_role' }

const claim = (cooldown = 3600) => asCaller(db, service, () => db.query<{ prev: string | null }>(
  'select public.claim_failure_alert($1)::text as prev', [cooldown],
)).then(r => r.rows[0].prev)

beforeAll(async () => {
  db = await migratedDb()
  alice = await createUser(db, 'alice@example.com')
})

afterAll(async () => {
  await db.close()
})

beforeEach(async () => {
  await db.exec(`update public.failure_alert_state set last_sent_at = '-infinity' where id = 1;`)
})

describe('claim_failure_alert', () => {
  it('lets the very first alert through and says there was none before', async () => {
    expect(await claim()).toBe('-infinity')
  })

  it('refuses a second alert within the hour', async () => {
    await claim()
    expect(await claim()).toBeNull()
  })

  it('lets one through again once the hour has passed, naming the previous time', async () => {
    await db.exec(`update public.failure_alert_state set last_sent_at = now() - interval '61 minutes' where id = 1;`)
    const prev = await claim()
    expect(prev).not.toBeNull()
    expect(prev).not.toBe('-infinity')
    expect(await claim()).toBeNull()
  })

  it('is closed to a signed-in client', async () => {
    const browser: Caller = { role: 'authenticated', sub: alice }
    await expect(asCaller(db, browser, () => db.query('select public.claim_failure_alert(3600)'))).rejects.toThrow(/permission denied/)
    await expect(asCaller(db, browser, () => db.query('select * from public.failure_alert_state'))).rejects.toThrow(/permission denied/)
  })
})
