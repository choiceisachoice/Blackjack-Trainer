import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { CheckCircle2, FileX2, Loader2, Printer, AlertTriangle } from 'lucide-react'
import { useAuthStore } from '../../store/auth-store'
import { useEntitlementStore } from '../../store/entitlement-store'
import { displayNameOf } from '../../services/supabase/profile-name'
import {
  devWithdrawalPreview, loadMyWithdrawals, submitWithdrawal,
  type WithdrawalPlan, type WithdrawalReceipt,
} from '../../services/supabase/withdrawal'
import { withdrawalWindow } from '../../services/withdrawal-window'
import { logFailure } from '../../services/failure-log'
import { Input } from '../common/ui'
import { LEGAL_META } from '../../pages/legal/legal-meta'
import { LEGAL_LOCALE_TAGS } from '../../pages/legal/legal-locale'
import { resolveLocale } from '../../i18n/locales'

/** The anchor the footer links and the Terms page point at. */
export const WITHDRAW_ANCHOR = 'withdraw'

const DAY_MS = 86_400_000

/**
 * The withdrawal function on the account page (§ 356a BGB, Directive (EU)
 * 2023/2673): a button labelled "Withdraw from contract" ("Vertrag
 * widerrufen"), a confirmation step where the customer states their name,
 * sees the contract and gives the e-mail address for the confirmation, a
 * "Confirm withdrawal" button, and then the receipt — content, date and time —
 * which can be printed or saved.
 *
 * When it shows. During a subscription's first 14 days, as far as the browser
 * can tell (`withdrawalWindow`, a deliberately generous guess); always when the
 * page is opened at `#withdraw` (the footer link and the Terms page); and
 * whenever a withdrawal is already on record, so the receipt stays reachable.
 * The server decides whether a withdrawal is in time — the button never refuses
 * one on the client's guess.
 */
export function WithdrawalSection() {
  const { t, i18n } = useTranslation()
  const { hash } = useLocation()
  const user = useAuthStore(s => s.user)
  const status = useEntitlementStore(s => s.status)
  const periodEnd = useEntitlementStore(s => s.currentPeriodEnd)
  const preview = devWithdrawalPreview()
  const [now] = useState(() => Date.now())
  const window14 = preview
    ? withdrawalWindow('active', now + 362 * DAY_MS, now)
    : withdrawalWindow(status, periodEnd, now)

  const forced = hash === `#${WITHDRAW_ANCHOR}`
  const [stage, setStage] = useState<'idle' | 'form' | 'sending'>(forced ? 'form' : 'idle')
  const [receipt, setReceipt] = useState<WithdrawalReceipt | null>(null)
  const [name, setName] = useState(() => displayNameOf(user) ?? '')
  const [email, setEmail] = useState(() => user?.email ?? '')
  const [problem, setProblem] = useState<string | null>(null)
  const ref = useRef<HTMLElement>(null)

  const tag = LEGAL_LOCALE_TAGS[resolveLocale(i18n.language)]

  useEffect(() => {
    let alive = true
    void loadMyWithdrawals().then(list => { if (alive && list[0]) setReceipt(list[0]) })
    return () => { alive = false }
  }, [user?.id])

  // Arriving at `#withdraw` — by the footer link on this page too — opens the
  // form (adjusted during render, React's pattern for state that follows a
  // prop) and brings it into view.
  const [seenHash, setSeenHash] = useState(hash)
  if (hash !== seenHash) {
    setSeenHash(hash)
    if (forced && stage === 'idle') setStage('form')
  }
  useEffect(() => {
    if (forced) ref.current?.scrollIntoView?.({ block: 'start' })
  }, [forced])

  if (!window14.open && !forced && !receipt) return null

  const planName = (plan: WithdrawalPlan | null) =>
    t(plan === 'monthly' ? 'account.withdrawal.planMonthly' : plan === 'yearly' ? 'account.withdrawal.planYearly' : 'account.withdrawal.planUnknown')
  const day = (ms: number) => new Intl.DateTimeFormat(tag, { dateStyle: 'medium' }).format(new Date(ms))
  const contractText = (plan: WithdrawalPlan | null, startedAtMs: number | null) =>
    startedAtMs
      ? t('account.withdrawal.contractValue', { plan: planName(plan), date: day(startedAtMs) })
      : t('account.withdrawal.contractValueNoDate', { plan: planName(plan) })

  async function confirm() {
    setProblem(null)
    const cleanName = name.replace(/\s+/g, ' ').trim()
    if (!cleanName || cleanName.length > 120) { setProblem(t('account.withdrawal.nameInvalid')); return }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setProblem(t('account.withdrawal.emailInvalid')); return }
    setStage('sending')
    try {
      const outcome = await submitWithdrawal({ name: cleanName, email: email.trim() })
      if (outcome.status === 'recorded' || outcome.status === 'existing') {
        setReceipt(outcome.receipt)
        setStage('idle')
      } else if (outcome.status === 'no_contract') {
        setProblem(t('account.withdrawal.noContract', { email: LEGAL_META.contactEmail }))
        setStage('form')
      } else if (outcome.status === 'invalid') {
        setProblem(t(outcome.error === 'invalid_email' ? 'account.withdrawal.emailInvalid' : 'account.withdrawal.nameInvalid'))
        setStage('form')
      }
    } catch (e) {
      logFailure('withdrawal', e)
      setProblem(t('account.withdrawal.error', { email: LEGAL_META.contactEmail }))
      setStage('form')
    }
  }

  return (
    <section
      ref={ref}
      id={WITHDRAW_ANCHOR}
      data-testid="account-withdrawal"
      className="surface rounded-2xl p-6 scroll-mt-6 print:border print:border-black/30"
    >
      <h2 className="text-sm uppercase tracking-wide text-content/50 font-semibold">{t('account.withdrawal.section')}</h2>

      {receipt ? (
        <Receipt receipt={receipt} contract={contractText(receipt.plan, receipt.subscriptionStartedAt ? Date.parse(receipt.subscriptionStartedAt) : null)} tag={tag} />
      ) : stage === 'idle' ? (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setStage('form')}
            data-testid="withdrawal-open"
            className="w-full sm:w-auto rounded-xl px-5 py-3 font-semibold border border-error/50 text-content hover:border-error hover:bg-error/10 transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
          >
            <FileX2 size={16} className="text-error" /> {t('account.withdrawal.button')}
          </button>
          <p className="mt-2 text-sm text-content/55">{t('account.withdrawal.scope')}</p>
        </div>
      ) : (
        <form
          className="mt-4 space-y-4"
          data-testid="withdrawal-form"
          noValidate
          onSubmit={e => { e.preventDefault(); void confirm() }}
        >
          <div>
            <h3 className="font-bold text-lg">{t('account.withdrawal.formTitle')}</h3>
            <p className="mt-1 text-sm text-content/60">{t('account.withdrawal.formIntro')}</p>
            <p className="mt-1 text-xs text-content/45">{t('account.withdrawal.scope')}</p>
          </div>
          <label className="block">
            <span className="block text-sm text-content/60 mb-1">{t('account.withdrawal.name')}</span>
            <Input
              value={name}
              onChange={e => setName(e.target.value)}
              maxLength={120}
              autoComplete="name"
              required
              data-testid="withdrawal-name"
              className="w-full"
            />
          </label>
          <div>
            <span className="block text-sm text-content/60 mb-1">{t('account.withdrawal.contract')}</span>
            <p className="rounded-lg border border-contrast/15 bg-contrast/5 px-3 py-2 text-sm" data-testid="withdrawal-contract">
              {contractText(window14.plan, window14.startedAtMs)}
            </p>
          </div>
          <label className="block">
            <span className="block text-sm text-content/60 mb-1">{t('account.withdrawal.email')}</span>
            <Input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              maxLength={254}
              autoComplete="email"
              required
              data-testid="withdrawal-email"
              className="w-full"
            />
          </label>
          {problem && <p role="alert" className="text-sm text-error" data-testid="withdrawal-problem">{problem}</p>}
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={stage === 'sending'}
              data-testid="withdrawal-confirm"
              className="rounded-xl px-5 py-3 font-semibold bg-error/90 hover:bg-error text-white cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
            >
              {stage === 'sending' && <Loader2 size={16} className="animate-spin" />} {t('account.withdrawal.confirm')}
            </button>
            <button
              type="button"
              onClick={() => { setStage('idle'); setProblem(null) }}
              disabled={stage === 'sending'}
              className="rounded-xl px-5 py-3 font-semibold border border-contrast/15 text-content/80 hover:text-content cursor-pointer disabled:opacity-60"
            >
              {t('account.withdrawal.cancel')}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}

/** The receipt: what was withdrawn, by whom, when it arrived — printable. */
function Receipt({ receipt, contract, tag }: { receipt: WithdrawalReceipt; contract: string; tag: string }) {
  const { t } = useTranslation()
  const received = new Date(receipt.receivedAt)
  const local = new Intl.DateTimeFormat(tag, { dateStyle: 'long', timeStyle: 'long' }).format(received)
  const utc = received.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC')
  return (
    <div className="mt-4 space-y-4" data-testid="withdrawal-receipt" role="status">
      <div className="flex items-center gap-2 text-success font-bold text-lg">
        <CheckCircle2 size={20} /> {t('account.withdrawal.receiptTitle')}
      </div>
      <p className="text-sm text-content/70">{t('account.withdrawal.receiptLead')}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-content/50">{t('account.withdrawal.contract')}</dt>
        <dd className="break-words">{contract} <span className="text-content/40">({receipt.contractRef})</span></dd>
        <dt className="text-content/50">{t('account.withdrawal.nameLabel')}</dt>
        <dd className="break-words">{receipt.name}</dd>
        <dt className="text-content/50">{t('account.withdrawal.emailLabel')}</dt>
        <dd className="break-all">{receipt.email}</dd>
        <dt className="text-content/50">{t('account.withdrawal.receivedAt')}</dt>
        <dd data-testid="withdrawal-received">{local} <span className="text-content/40">({utc})</span></dd>
      </dl>
      {receipt.emailSent ? (
        <p className="text-sm text-content/70" data-testid="withdrawal-email-sent">
          {t('account.withdrawal.emailSent', { email: receipt.email })}
        </p>
      ) : (
        <p className="flex items-start gap-2 rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm text-content/85" data-testid="withdrawal-email-not-sent">
          <AlertTriangle size={16} className="text-warning shrink-0 mt-0.5" /> {t('account.withdrawal.emailNotSent')}
        </p>
      )}
      <p className="text-sm text-content/55">{t('account.withdrawal.next')}</p>
      <button
        type="button"
        onClick={() => window.print()}
        data-testid="withdrawal-print"
        className="print:hidden rounded-xl px-4 py-2.5 text-sm font-semibold border border-contrast/15 text-content hover:border-gold/55 cursor-pointer inline-flex items-center gap-2"
      >
        <Printer size={15} /> {t('account.withdrawal.print')}
      </button>
    </div>
  )
}
