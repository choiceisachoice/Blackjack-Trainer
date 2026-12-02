// The withdrawal function (Widerrufsbutton, § 356a BGB / Directive (EU)
// 2023/2673): record a consumer's withdrawal from their Pro subscription and
// confirm its receipt by e-mail, without delay.
//
// Auth: the caller's Supabase JWT, verified INSIDE this function by `getUser`.
// Deployed with `--no-verify-jwt` like the others: the platform gate would
// reject the browser's CORS preflight. An unauthenticated caller gets a 401.
//
// Body: `{ name, email, locale }`. The contract is NOT taken from the client:
// it is the caller's own Stripe subscription, found through their profile.
//
// The one rule above all: NEVER LOSE A WITHDRAWAL. The row is written before
// any e-mail is attempted. If Resend is unconfigured or fails, the row stays
// with `email_sent = false`, the customer is still answered with a receipt they
// can print, and the failure is logged loudly. A repeat request for the same
// subscription returns the existing receipt (and retries the e-mails if they
// had not gone out) — one withdrawal per subscription, enforced by a unique key.
//
// It does not refund and does not cancel. Both are money actions the owner
// takes in Stripe after reading the notification (docs/STRIPE-SETUP.md §9).
//
// Secrets: STRIPE_SECRET_KEY, RESEND_API_KEY (optional — see above), APP_URL.
// Platform: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.

import Stripe from 'https://esm.sh/stripe@18.5.0?target=deno'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0?target=deno'
import { corsHeaders } from '../_shared/cors.ts'
import { isRateLimited, RATE_LIMITED_BODY } from '../_shared/rate-limit.ts'
import { requireWrite } from '../_shared/db.ts'
import { firstBillable } from '../_shared/customer.ts'
import {
  daysUsed, isWithinWithdrawalPeriod, ownerEmail, parseWithdrawalInput, planFromInterval,
  receiptEmail, refundMinor, termDays,
  type WithdrawalAssessment, type WithdrawalPlan, type WithdrawalRecord,
} from '../_shared/withdrawal.ts'

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
  apiVersion: '2025-01-27.acacia',
  httpClient: Stripe.createFetchHttpClient(),
})

const FROM = 'Blackjack Trainer <noreply@send.black-jack-training.com>'
const OWNER = 'info@impact-consult.ch'

/** A row of `contract_withdrawals`, as this function reads it back. */
interface WithdrawalRow {
  id: string
  user_id: string
  name: string
  email: string
  contract_ref: string
  plan: WithdrawalPlan | null
  subscription_started_at: string | null
  received_at: string
  within_period: boolean | null
  country: string | null
  email_sent: boolean
  owner_notified: boolean
  locale: string
  consent_immediate_start: boolean | null
  amount_paid_minor: number | null
  currency: string | null
  days_used: number | null
  days_in_term: number | null
  refund_minor: number | null
}

const ROW_COLUMNS =
  'id, user_id, name, email, contract_ref, plan, subscription_started_at, received_at, within_period, country, email_sent, owner_notified, locale, consent_immediate_start, amount_paid_minor, currency, days_used, days_in_term, refund_minor'

/** Send one e-mail through Resend. Returns whether Resend accepted it. */
async function sendMail(
  apiKey: string | undefined,
  to: string,
  subject: string,
  text: string,
  idempotencyKey: string,
): Promise<boolean> {
  if (!apiKey) {
    console.error(`WITHDRAWAL E-MAIL NOT SENT (RESEND_API_KEY is not set): "${subject}" to ${to}`)
    return false
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        // Resend keeps the key for 24 hours: a retry within that window
        // returns the first result instead of mailing twice.
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({ from: FROM, to: [to], reply_to: [OWNER], subject, text }),
    })
    if (!res.ok) {
      console.error(`WITHDRAWAL E-MAIL NOT SENT (Resend ${res.status}): "${subject}" to ${to}: ${await res.text()}`)
      return false
    }
    return true
  } catch (e) {
    console.error(`WITHDRAWAL E-MAIL NOT SENT (network): "${subject}" to ${to}`, e)
    return false
  }
}

function toRecord(row: WithdrawalRow): WithdrawalRecord {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    contractRef: row.contract_ref,
    plan: row.plan,
    subscriptionStartedAtMs: row.subscription_started_at ? Date.parse(row.subscription_started_at) : null,
    receivedAtMs: Date.parse(row.received_at),
    locale: (['en', 'de', 'fr', 'it', 'es', 'pt', 'tr'].includes(row.locale) ? row.locale : 'en') as WithdrawalRecord['locale'],
  }
}

function toAssessment(row: WithdrawalRow): WithdrawalAssessment {
  return {
    userId: row.user_id,
    withinPeriod: row.within_period,
    country: row.country,
    consentedToImmediateStart: row.consent_immediate_start,
    paidMinor: row.amount_paid_minor,
    currency: row.currency,
    daysUsed: row.days_used,
    daysInTerm: row.days_in_term,
    refundMinor: row.refund_minor,
  }
}

/** What the browser is told: the receipt, never the owner's assessment. */
function receiptFor(row: WithdrawalRow, emailSent: boolean) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    contractRef: row.contract_ref,
    plan: row.plan,
    subscriptionStartedAt: row.subscription_started_at,
    receivedAt: row.received_at,
    emailSent,
  }
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req)
  const json = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, 'Content-Type': 'application/json' },
    })

  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  // Who declared what, kept outside the try: a withdrawal counts when it is
  // SENT, so if recording it fails (Stripe down, database error) the owner
  // still has to learn of it — see the catch below.
  let declared: { userId: string; name: string; email: string } | null = null

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } },
    )
    const { data: { user }, error: userErr } = await supabase.auth.getUser()
    if (userErr || !user) return json({ error: 'Not authenticated' }, 401)

    const input = parseWithdrawalInput(await req.json().catch(() => null))
    // 200 with a code, like checkout's `alreadySubscribed`: an outcome the
    // form acts on, and supabase-js hides a non-2xx body behind an opaque error.
    if ('error' in input) return json({ status: 'invalid', error: input.error })
    declared = { userId: user.id, name: input.name, email: input.email }

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
    // One account in a loop must not use up the Stripe rate limit (or the
    // mail quota) every other customer shares. Fails open; see rate-limit.ts.
    if (await isRateLimited(admin, user.id, 'withdraw')) return json(RATE_LIMITED_BODY, 429)
    const resendKey = Deno.env.get('RESEND_API_KEY') || undefined

    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('stripe_customer_id')
      .eq('id', user.id)
      .maybeSingle()
    // A failed read is not "no customer": throw, so the caller gets a 500 and
    // retries instead of a wrong "nothing to manage / no contract".
    if (profileError) throw new Error(`profile read failed: ${profileError.message}`)
    const customerId = profile?.stripe_customer_id as string | undefined
    if (!customerId) return json({ status: 'no_contract' })

    // The contract: the subscription being billed, else the newest one (a
    // subscription cancelled immediately can still be withdrawn from — the
    // refund is what matters then). Stripe lists newest first.
    const subs = await stripe.subscriptions.list({
      customer: customerId,
      status: 'all',
      limit: 10,
      expand: ['data.latest_invoice'],
    })
    const sub = (firstBillable(subs.data) ?? subs.data[0]) as Stripe.Subscription | undefined
    if (!sub) return json({ status: 'no_contract' })

    // ── One withdrawal per subscription: a repeat returns the first receipt ──
    const existing = await admin
      .from('contract_withdrawals')
      .select(ROW_COLUMNS)
      .eq('contract_ref', sub.id)
      .maybeSingle()
    if (existing.error) throw new Error(`reading withdrawal for ${sub.id} failed: ${existing.error.message}`)
    if (existing.data) {
      const row = existing.data as WithdrawalRow
      if (row.user_id !== user.id) {
        // The subscription belongs to this user's Stripe customer, so this
        // would mean two accounts share a customer. Record nothing, say little.
        console.error(`withdrawal ${row.id} for ${sub.id} belongs to ${row.user_id}, requested by ${user.id}`)
        return json({ status: 'no_contract' })
      }
      const sent = await deliver(admin, row, resendKey)
      return json({ status: 'existing', receipt: receiptFor(row, sent) })
    }

    // ── The facts, from Stripe ──
    const receivedAtMs = Date.now()
    const startedAtMs = sub.start_date * 1000
    const item = sub.items?.data?.[0]
    const plan = planFromInterval(item?.price?.recurring?.interval)
    const periodStart = (sub as { current_period_start?: number }).current_period_start
      ?? (item as { current_period_start?: number } | undefined)?.current_period_start
    const periodEnd = (sub as { current_period_end?: number }).current_period_end
      ?? (item as { current_period_end?: number } | undefined)?.current_period_end
    const inTerm = periodStart && periodEnd ? termDays(periodStart * 1000, periodEnd * 1000) : null
    const used = daysUsed(startedAtMs, receivedAtMs)
    const withinPeriod = isWithinWithdrawalPeriod(startedAtMs, receivedAtMs)

    const invoice = (typeof sub.latest_invoice === 'object' ? sub.latest_invoice : null) as Stripe.Invoice | null
    const paidMinor = invoice ? invoice.amount_paid : null
    const currency = invoice ? invoice.currency : (item?.price?.currency ?? null)

    let country: string | null = null
    try {
      const customer = await stripe.customers.retrieve(customerId)
      if (!('deleted' in customer && customer.deleted)) {
        country = (customer as Stripe.Customer).address?.country ?? null
      }
    } catch (e) {
      console.warn(`withdrawal: customer ${customerId} not readable`, e)
    }

    // Did they tick the express-request box at checkout? Only then may the
    // time used be charged. Unknown (lookup failed, or bought before the box
    // existed) counts as no — full refund.
    let consent: boolean | null = null
    try {
      const sessions = await stripe.checkout.sessions.list({ subscription: sub.id, limit: 1 })
      const session = sessions.data[0]
      consent = session ? session.consent?.terms_of_service === 'accepted' : false
    } catch (e) {
      console.warn(`withdrawal: checkout session for ${sub.id} not readable`, e)
    }

    const refund = paidMinor !== null && inTerm !== null
      ? refundMinor(paidMinor, used, inTerm, consent === true)
      : null

    // ── Record it, before anything else can fail ──
    const inserted = await admin
      .from('contract_withdrawals')
      .insert({
        user_id: user.id,
        name: input.name,
        email: input.email,
        contract_ref: sub.id,
        plan,
        subscription_started_at: new Date(startedAtMs).toISOString(),
        received_at: new Date(receivedAtMs).toISOString(),
        within_period: withinPeriod,
        country,
        locale: input.locale,
        consent_immediate_start: consent,
        amount_paid_minor: paidMinor,
        currency,
        days_used: used,
        days_in_term: inTerm,
        refund_minor: refund,
      })
      .select(ROW_COLUMNS)

    if (inserted.error && (inserted.error as { code?: string }).code === '23505') {
      // A second click raced the first: return the one that landed.
      const again = await admin.from('contract_withdrawals').select(ROW_COLUMNS).eq('contract_ref', sub.id).single()
      if (again.error || !again.data) throw new Error(`withdrawal race for ${sub.id}: ${again.error?.message}`)
      const row = again.data as WithdrawalRow
      return json({ status: 'existing', receipt: receiptFor(row, row.email_sent) })
    }
    requireWrite(inserted, `recording withdrawal for ${sub.id} (user ${user.id})`)
    const row = (inserted.data as WithdrawalRow[])[0]
    console.log(`withdrawal ${row.id} recorded for ${sub.id}, within_period=${withinPeriod}, country=${country}`)

    const sent = await deliver(admin, row, resendKey)
    return json({ status: 'recorded', receipt: receiptFor(row, sent) })
  } catch (e) {
    console.error('withdraw-contract failed', e)
    if (declared) {
      // Never lose a withdrawal: the automatic record failed, so the owner gets
      // the declaration by e-mail and records it by hand (docs/STRIPE-SETUP.md §9).
      const at = new Date().toISOString()
      await sendMail(
        Deno.env.get('RESEND_API_KEY') || undefined,
        OWNER,
        'Widerruf eingegangen – automatische Erfassung fehlgeschlagen',
        [
          'Ein Kunde hat über die Website widerrufen, aber die automatische Erfassung ist fehlgeschlagen.',
          'Bitte von Hand erfassen und bearbeiten.',
          '',
          `Eingang: ${at}`,
          `Name: ${declared.name}`,
          `E-Mail: ${declared.email}`,
          `Supabase-User: ${declared.userId}`,
          `Fehler: ${e instanceof Error ? e.message : String(e)}`,
        ].join('\n'),
        `withdrawal-failed-${declared.userId}-${at.slice(0, 16)}`,
      )
    }
    return json({ error: 'Internal error' }, 500)
  }
})

/**
 * Send what has not been sent yet — the customer's receipt and the owner's
 * notification — and write the outcome back. Returns whether the customer's
 * receipt is (now) out. A failure to write the flag back is logged and does
 * not fail the request: the withdrawal itself is already on record.
 */
async function deliver(
  admin: ReturnType<typeof createClient>,
  row: WithdrawalRow,
  resendKey: string | undefined,
): Promise<boolean> {
  const record = toRecord(row)
  let emailSent = row.email_sent
  let ownerNotified = row.owner_notified
  if (!emailSent) {
    const mail = receiptEmail(record)
    emailSent = await sendMail(resendKey, row.email, mail.subject, mail.text, `withdrawal-receipt/${row.id}`)
  }
  if (!ownerNotified) {
    const mail = ownerEmail(record, toAssessment(row))
    ownerNotified = await sendMail(resendKey, OWNER, mail.subject, mail.text, `withdrawal-owner/${row.id}`)
  }
  if (emailSent !== row.email_sent || ownerNotified !== row.owner_notified) {
    const updated = await admin
      .from('contract_withdrawals')
      .update({ email_sent: emailSent, owner_notified: ownerNotified })
      .eq('id', row.id)
      .select('id')
    try {
      requireWrite(updated, `marking e-mails for withdrawal ${row.id}`)
    } catch (e) {
      console.error(e)
    }
  }
  if (!emailSent || !ownerNotified) {
    console.error(`WITHDRAWAL ${row.id} RECORDED BUT E-MAIL INCOMPLETE: customer=${emailSent} owner=${ownerNotified} — check contract_withdrawals`)
  }
  return emailSent
}
