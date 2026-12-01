import { requireSupabase, isSupabaseConfigured } from './client'
import { activeLocale } from '../../i18n'

/**
 * The withdrawal function (Widerrufsbutton) — the client half.
 *
 * The server (`supabase/functions/withdraw-contract`) is the truth: it finds
 * the contract from the caller's own Stripe subscription, decides whether the
 * withdrawal is in time, records it and sends the confirmation of receipt.
 * The client sends only who is withdrawing and where the confirmation goes.
 */

/** The plan a withdrawn subscription was on, if known. */
export type WithdrawalPlan = 'monthly' | 'yearly'

/** The receipt the server answers with, and the account page shows. */
export interface WithdrawalReceipt {
  id: string
  name: string
  email: string
  contractRef: string
  plan: WithdrawalPlan | null
  /** ISO timestamp, or null when Stripe did not say. */
  subscriptionStartedAt: string | null
  /** ISO timestamp of receipt — the legally relevant moment. */
  receivedAt: string
  /** Whether the confirmation e-mail went out. False → the page asks to print. */
  emailSent: boolean
}

/**
 * What happened when a withdrawal was submitted.
 *
 * `recorded` and `existing` both carry a receipt: a repeat for the same
 * subscription returns the first one rather than a second record.
 */
export type WithdrawalOutcome =
  | { status: 'recorded' | 'existing'; receipt: WithdrawalReceipt }
  | { status: 'no_contract' }
  | { status: 'invalid'; error: 'invalid_name' | 'invalid_email' }

/**
 * Submit a withdrawal. Throws on a transport or server failure — the caller
 * then tells the customer that a withdrawal by e-mail is just as valid.
 */
export async function submitWithdrawal(input: { name: string; email: string }): Promise<WithdrawalOutcome> {
  const preview = devWithdrawalPreview()
  if (preview) {
    return {
      status: 'recorded',
      receipt: {
        id: 'dev-preview', name: input.name, email: input.email, contractRef: 'sub_dev_preview',
        plan: 'yearly', subscriptionStartedAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
        receivedAt: new Date().toISOString(), emailSent: preview.emailSent,
      },
    }
  }
  if (!isSupabaseConfigured) throw new Error('Withdrawal is unavailable in this environment.')
  const { data, error } = await requireSupabase().functions.invoke('withdraw-contract', {
    body: { name: input.name, email: input.email, locale: activeLocale() },
  })
  if (error) throw error
  const result = data as Partial<WithdrawalOutcome> & { receipt?: WithdrawalReceipt } | null
  if ((result?.status === 'recorded' || result?.status === 'existing') && result.receipt?.receivedAt) {
    return { status: result.status, receipt: result.receipt }
  }
  if (result?.status === 'no_contract') return { status: 'no_contract' }
  if (result?.status === 'invalid') {
    const e = (result as { error?: string }).error
    return { status: 'invalid', error: e === 'invalid_email' ? 'invalid_email' : 'invalid_name' }
  }
  throw new Error('Unexpected answer from withdraw-contract.')
}

/** Row shape of `contract_withdrawals` as the owner may read it (RLS: own rows). */
interface WithdrawalRow {
  id: string
  name: string
  email: string
  contract_ref: string
  plan: WithdrawalPlan | null
  subscription_started_at: string | null
  received_at: string
  email_sent: boolean
}

/**
 * The signed-in user's withdrawals, newest first — so the receipt is still on
 * the page after a reload. An empty list when there are none or the read
 * fails (the form stays available; the server returns the existing receipt on
 * a repeat in any case).
 */
export async function loadMyWithdrawals(): Promise<WithdrawalReceipt[]> {
  if (!isSupabaseConfigured) return []
  let rows: unknown
  try {
    const { data, error } = await requireSupabase()
      .from('contract_withdrawals')
      .select('id, name, email, contract_ref, plan, subscription_started_at, received_at, email_sent')
      .order('received_at', { ascending: false })
    if (error || !data) return []
    rows = data
  } catch {
    // A thrown client (offline, misconfigured) is the same as "none on record":
    // the button stays, and the server answers a repeat with the first receipt.
    return []
  }
  const data = rows
  return (data as WithdrawalRow[]).map(r => ({
    id: r.id,
    name: r.name,
    email: r.email,
    contractRef: r.contract_ref,
    plan: r.plan,
    subscriptionStartedAt: r.subscription_started_at,
    receivedAt: r.received_at,
    emailSent: r.email_sent,
  }))
}

/** localStorage switch for {@link devWithdrawalPreview}. Not under `bjt_`: it describes the build. */
export const DEV_WITHDRAWAL_KEY = 'dev_withdrawal'

/**
 * Development only: look at the withdrawal flow without a backend.
 *
 * With Supabase unconfigured there is no subscription and no Edge Function,
 * so the form could never be seen working. Setting `dev_withdrawal` in
 * localStorage on the dev server to `sent` or `unsent` pretends a yearly
 * subscription began three days ago and answers the submit with a receipt
 * whose e-mail went out (or did not).
 *
 * Unreachable in production: `import.meta.env.DEV` is the literal `false`
 * there, and it only acts where Supabase is not configured.
 */
export function devWithdrawalPreview(): { emailSent: boolean } | null {
  if (!import.meta.env.DEV || isSupabaseConfigured) return null
  try {
    const v = localStorage.getItem(DEV_WITHDRAWAL_KEY)
    return v === 'sent' || v === 'unsent' ? { emailSent: v === 'sent' } : null
  } catch {
    return null
  }
}
