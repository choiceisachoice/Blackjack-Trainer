// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import type { PGlite } from '@electric-sql/pglite'
import { migratedDb, migrationFiles, asCaller, createUser, scalar, type Caller } from './pg-harness'

/**
 * The contract-withdrawals migration, run for real.
 *
 * A withdrawal is a legal record: only the Edge Function (service role) may
 * write it, a user may read their own, nobody may forge, alter or erase one
 * from a browser — and the record must survive the account being deleted.
 */

let db: PGlite
let aliceId: string
let bobId: string

const ANON: Caller = { role: 'anon' }
const alice = (): Caller => ({ role: 'authenticated', sub: aliceId })
const bob = (): Caller => ({ role: 'authenticated', sub: bobId })
const SERVICE: Caller = { role: 'service_role' }

async function insertAs(caller: Caller, userId: string | null, ref: string) {
  return asCaller(db, caller, () =>
    db.query(
      `insert into public.contract_withdrawals (user_id, name, email, contract_ref, plan, within_period)
       values ($1, 'Alice Muster', 'alice@example.com', $2, 'yearly', true) returning id`,
      [userId, ref],
    ))
}

const count = () => scalar<number>(db, 'select count(*)::int from public.contract_withdrawals')

beforeAll(async () => {
  db = await migratedDb()
  aliceId = await createUser(db, 'alice@example.com')
  bobId = await createUser(db, 'bob@example.com')
})

afterAll(async () => {
  await db.close()
})

beforeEach(async () => {
  await db.exec('delete from public.contract_withdrawals;')
})

describe('the migration', () => {
  it('runs a second time without error (pasted twice into the SQL editor)', async () => {
    const file = migrationFiles().find(f => f.includes('contract_withdrawals'))!
    await db.exec(readFileSync(file, 'utf8'))
    expect(await scalar<boolean>(db, `select relrowsecurity from pg_class where relname = 'contract_withdrawals'`)).toBe(true)
  })

  it('stamps received_at and defaults the e-mail flags to false', async () => {
    await insertAs(SERVICE, aliceId, 'sub_1')
    const r = await db.query<{ received_at: Date; email_sent: boolean; owner_notified: boolean }>(
      'select received_at, email_sent, owner_notified from public.contract_withdrawals')
    expect(r.rows[0].received_at).toBeInstanceOf(Date)
    expect(r.rows[0].email_sent).toBe(false)
    expect(r.rows[0].owner_notified).toBe(false)
  })
})

describe('who may write', () => {
  it('the service role (the Edge Function) may insert and update', async () => {
    await insertAs(SERVICE, aliceId, 'sub_1')
    await asCaller(db, SERVICE, () => db.query(`update public.contract_withdrawals set email_sent = true`))
    expect(await scalar<boolean>(db, 'select email_sent from public.contract_withdrawals')).toBe(true)
  })

  it('a signed-in user may not insert one, not even for themselves', async () => {
    await expect(insertAs(alice(), aliceId, 'sub_1')).rejects.toThrow(/permission denied/)
    expect(await count()).toBe(0)
  })

  it('an anonymous caller may not insert one', async () => {
    await expect(insertAs(ANON, null, 'sub_1')).rejects.toThrow(/permission denied/)
  })

  it('the owner of a row may neither alter nor delete it', async () => {
    await insertAs(SERVICE, aliceId, 'sub_1')
    await expect(asCaller(db, alice(), () =>
      db.query(`update public.contract_withdrawals set within_period = false`))).rejects.toThrow(/permission denied/)
    await expect(asCaller(db, alice(), () =>
      db.query(`delete from public.contract_withdrawals`))).rejects.toThrow(/permission denied/)
    expect(await count()).toBe(1)
  })
})

describe('who may read', () => {
  it('a user reads their own rows and nobody else’s', async () => {
    await insertAs(SERVICE, aliceId, 'sub_a')
    await insertAs(SERVICE, bobId, 'sub_b')
    const mine = await asCaller(db, alice(), () =>
      db.query<{ contract_ref: string }>('select contract_ref from public.contract_withdrawals'))
    expect(mine.rows.map(r => r.contract_ref)).toEqual(['sub_a'])
    const his = await asCaller(db, bob(), () =>
      db.query<{ contract_ref: string }>('select contract_ref from public.contract_withdrawals'))
    expect(his.rows.map(r => r.contract_ref)).toEqual(['sub_b'])
  })

  it('an anonymous caller reads nothing', async () => {
    await insertAs(SERVICE, aliceId, 'sub_a')
    await expect(asCaller(db, ANON, () =>
      db.query('select * from public.contract_withdrawals'))).rejects.toThrow(/permission denied/)
  })
})

describe('the rules a withdrawal keeps', () => {
  it('one withdrawal per subscription', async () => {
    await insertAs(SERVICE, aliceId, 'sub_1')
    await expect(insertAs(SERVICE, aliceId, 'sub_1')).rejects.toThrow(/duplicate key|unique/)
    expect(await count()).toBe(1)
  })

  it('refuses an empty name and an unknown plan', async () => {
    await expect(asCaller(db, SERVICE, () => db.query(
      `insert into public.contract_withdrawals (user_id, name, email, contract_ref) values ($1, '', 'a@b.ch', 'x')`, [aliceId])))
      .rejects.toThrow(/check/)
    await expect(asCaller(db, SERVICE, () => db.query(
      `insert into public.contract_withdrawals (user_id, name, email, contract_ref, plan) values ($1, 'A', 'a@b.ch', 'x', 'weekly')`, [aliceId])))
      .rejects.toThrow(/check/)
  })

  it('outlives the account: deleting the user unlinks the record, it does not erase it', async () => {
    const carol = await createUser(db, 'carol@example.com')
    await insertAs(SERVICE, carol, 'sub_c')
    await db.query('delete from auth.users where id = $1', [carol])
    const r = await db.query<{ user_id: string | null; email: string }>(
      `select user_id, email from public.contract_withdrawals where contract_ref = 'sub_c'`)
    expect(r.rows).toEqual([{ user_id: null, email: 'alice@example.com' }])
  })
})

describe('retention', () => {
  it('purges records older than 3 years and keeps the rest', async () => {
    await insertAs(SERVICE, aliceId, 'sub_old')
    await insertAs(SERVICE, aliceId, 'sub_new')
    await db.exec(`update public.contract_withdrawals set received_at = now() - interval '3 years 1 day' where contract_ref = 'sub_old'`)
    expect(await scalar<number>(db, 'select public.contract_withdrawals_purge()::int')).toBe(1)
    const left = await db.query<{ contract_ref: string }>('select contract_ref from public.contract_withdrawals')
    expect(left.rows.map(r => r.contract_ref)).toEqual(['sub_new'])
  })

  it('the purge is not callable by a client', async () => {
    await expect(asCaller(db, alice(), () =>
      db.query('select public.contract_withdrawals_purge()'))).rejects.toThrow(/permission denied/)
  })
})
