import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, BarChart3, Crown, LogOut, ExternalLink, Loader2, Download, Pencil, Lock, X, FileText, FileType2, FileSpreadsheet, FileBraces, Image as ImageIcon } from 'lucide-react'
import { useAuthStore, isSupabaseConfigured } from '../store/auth-store'
import { useEntitlementStore, useIsPro } from '../store/entitlement-store'
import { useAppStore, DEALING_SPEED_LABEL } from '../store/app-store'
import { DEALING_SPEEDS } from '../store/app-store'
import { useStatsStore } from '../store/stats-store'
import { useLevelStore } from '../store/level-store'
import { useAchievementStore } from '../store/achievement-store'
import { openBillingPortal, fetchMySubscription, type MySubscription } from '../services/supabase/billing'
import { formatMoney } from '../services/pro-features'
import { isAppAdmin } from '../services/supabase/app-admin'
import { useGuardedSignOut } from '../hooks/use-guarded-sign-out'
import { UnsavedSignOutDialog } from '../components/common/UnsavedSignOutDialog'
import {
  displayNameOf, normalizeDisplayName, updateDisplayName,
  DISPLAY_NAME_MIN, DISPLAY_NAME_MAX,
} from '../services/supabase/profile-name'
import { avatarLabelKey, avatarOf, updateAvatar, type AvatarId } from '../services/supabase/profile-avatar'
import {
  AVATAR_CATALOG, countUnlocked, fallbackAvatar, isAvatarUnlocked, resolveAvatar,
  type AvatarDef, type AvatarProgress,
} from '../services/avatar-catalog'
import { getAchievementById, achievementName } from '../services/achievements/achievement-list'
import { Avatar } from '../components/common/Avatar'
import { ModalBackdrop } from '../components/common/ModalBackdrop'
import { ModalPresence } from '../components/common/ModalPresence'
import { ConfirmDeleteHistoryDialog } from '../components/account/ConfirmDeleteHistoryDialog'
import { downloadAccountData, type DataFormat } from '../services/report/download-report'
import { ALL_ACHIEVEMENTS } from '../services/achievements/achievement-list'
import { casinoAmbient } from '../services/casino-ambient'
import { useUpgradePrompt } from '../store/upgrade-prompt-store'
import { UpgradeModalHost } from '../components/pro/UpgradeModalHost'
import { LanguageSwitcher } from '../components/common/LanguageSwitcher'
import { InstallAppButton } from '../components/common/InstallAppButton'
import { Field, Input, Segmented, Slider, Toggle } from '../components/common/ui'
import { logFailure } from '../services/failure-log'
import { usePageMeta } from '../hooks/use-page-meta'
import { LEGAL_META } from './legal/legal-meta'
import { activeLocale } from '../i18n'
import { ReminderToggle } from '../components/account/ReminderToggle'
import { WithdrawalSection, WITHDRAW_ANCHOR } from '../components/account/WithdrawalSection'

/** An invisible area around a 20px line of text that is a button or a link: 40px to a finger. */
const TEXT_HIT = 'relative after:absolute after:-inset-x-2 after:-inset-y-2.5'

/** The profile's two edit buttons: quiet, but buttons to look at. */
const PROFILE_BUTTON = `inline-flex items-center justify-center gap-2 min-h-9 [@media(pointer:coarse)]:min-h-10 px-3 rounded-lg text-sm font-medium text-content/80
  border border-contrast/12 bg-contrast/[0.03] hover:border-gold/45 hover:text-content cursor-pointer transition-colors`

/**
 * Human-readable label + tone for a subscription status.
 *
 * `cancelAtPeriodEnd` is checked before `trialing`/`active` because it is the
 * thing the person most recently did and most needs to see confirmed. Stripe
 * leaves a cancelled subscription `active` until the period runs out, so
 * without this the page would answer a cancellation with "Pro — active".
 */
function planLabel(
  status: string,
  isPro: boolean,
  cancelAtPeriodEnd: boolean,
): { titleKey: string; tone: 'gold' | 'muted' | 'warn' } {
  if (!isPro) return { titleKey: 'account.freePlan', tone: 'muted' }
  // A failed payment outranks a scheduled ending: one needs action now, the
  // other is already settled.
  if (status === 'past_due') return { titleKey: 'account.proPaymentDue', tone: 'warn' }
  if (cancelAtPeriodEnd) return { titleKey: 'account.proCancelled', tone: 'muted' }
  if (status === 'trialing') return { titleKey: 'account.proTrial', tone: 'gold' }
  return { titleKey: 'account.proActive', tone: 'gold' }
}

function formatDate(ms: number | null): string | null {
  if (!ms) return null
  return new Date(ms).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

/**
 * The way to the operator's analytics, shown to admins only.
 *
 * Whether to show it is asked of `app_admins`, which answers with the
 * caller's own row or nothing; everyone else never sees that the page
 * exists. The page and the report guard themselves — this is a signpost.
 */
function OperatorLink() {
  const { t } = useTranslation()
  const userId = useAuthStore(s => s.user?.id ?? null)
  const [admin, setAdmin] = useState(false)
  useEffect(() => {
    let alive = true
    void isAppAdmin().then(ok => { if (alive) setAdmin(ok) })
    return () => { alive = false }
  }, [userId])
  if (!admin) return null
  return (
    <Link
      to="/admin/analytics"
      data-testid="account-admin-analytics"
      className={`mt-4 inline-flex items-center gap-2 text-sm font-semibold text-gold hover:text-gold-bright ${TEXT_HIT}`}
    >
      <BarChart3 size={15} /> {t('account.adminAnalytics')}
    </Link>
  )
}

/** One card on the page, with the small uppercase label the account card set. */
function Section({ label, testId, className = '', children }: {
  label: string
  testId?: string
  className?: string
  children: ReactNode
}) {
  return (
    <section className={`surface rounded-2xl p-6 ${className}`} data-testid={testId}>
      <h2 className="text-sm uppercase tracking-wide text-content/50 font-semibold">{label}</h2>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  )
}

/**
 * `/account` — the one place a person's account, preferences and data are
 * looked after.
 *
 * It used to hold two cards: the plan, and an email address with a sign-out
 * button under it. Everything else that belongs on a page like this was
 * scattered — the language in the nav bar, the sound in the nav bar and again
 * in the top bar, the dealing speed and the ambience volume inside the casino
 * HUD where they can only be reached mid-session.
 *
 * The shape follows what every account page people already know does: a
 * profile header with the name, the address and the numbers that describe the
 * account, then the settings in cards beneath it. The name was collected at
 * sign-up and never shown again anywhere; it is shown and editable here.
 *
 * Deliberately not here: changing the password. The reset flow already covers
 * it, and a security control does not belong between a volume slider and a
 * delete button.
 *
 * The preferences here are the device's, not the account's: they live in
 * `localStorage` and survive a sign-out on purpose (see `local-reset.ts`).
 * The page says so, because a person who sets the volume here and then finds
 * it different on their phone deserves to know why.
 */
export function AccountPage() {
  const { t } = useTranslation()
  usePageMeta('account', '/account')
  const navigate = useNavigate()
  const isPro = useIsPro()
  const status = useEntitlementStore(s => s.status)
  const loaded = useEntitlementStore(s => s.loaded)
  const currentPeriodEnd = useEntitlementStore(s => s.currentPeriodEnd)
  const cancelAtPeriodEnd = useEntitlementStore(s => s.cancelAtPeriodEnd)
  const loadEntitlement = useEntitlementStore(s => s.loadEntitlement)
  const [busy, setBusy] = useState<null | 'portal'>(null)
  /**
   * Why a failure here needs saying out loud.
   *
   * Both actions call an Edge Function and only then redirect, so a failure
   * leaves the page looking exactly as it did before: the button spun, stopped,
   * and nothing else happened. That is bad on the upgrade path and worse on the
   * *cancel* path — someone trying to stop paying, told nothing, reasonably
   * concludes the product will not let them, and the next step is their bank
   * rather than support.
   */
  const [billingError, setBillingError] = useState<string | null>(null)
  const showUpgrade = useUpgradePrompt(s => s.show)

  useEffect(() => {
    if (isSupabaseConfigured && !loaded) void loadEntitlement()
  }, [loaded, loadEntitlement])

  /**
   * Which plan and what it costs, from Stripe (`get-subscription`).
   *
   * The card said "Pro — active" and a date, and nothing about the money: a
   * customer asking themselves "am I on yearly? what am I paying?" had to open
   * the Stripe portal to find out. A failure says nothing — the card stands
   * as before and the portal is one click away — rather than show a guess.
   */
  const [subscription, setSubscription] = useState<MySubscription | null>(null)
  useEffect(() => {
    if (!isSupabaseConfigured || !loaded || !isPro) return
    let alive = true
    fetchMySubscription()
      .then(s => { if (alive) setSubscription(s) })
      .catch(e => console.warn('could not load the subscription summary', e))
    return () => { alive = false }
  }, [loaded, isPro])

  const plan = planLabel(status, isPro, cancelAtPeriodEnd)
  const periodEnd = formatDate(currentPeriodEnd)
  const renewLabel =
    status === 'past_due' ? t('account.paymentDueBy')
    // "Access ends on", not "Renews on". Same date, opposite promise.
    : cancelAtPeriodEnd ? t('account.accessEndsOn')
    : status === 'trialing' ? t('account.trialEnds')
    : t('account.renewsOn')

  // Leaves `busy` set on the success path on purpose: the browser is on its
  // way to Stripe, and re-enabling would offer a second session mid-redirect.
  async function manage() {
    setBillingError(null)
    setBusy('portal')
    try {
      await openBillingPortal()
    } catch (e) {
      logFailure('billing-portal', e)
      setBillingError(t('errors.portal', { email: LEGAL_META.contactEmail }))
      setBusy(null)
    }
  }

  return (
    <div className="app-canvas min-h-screen text-content">
      <main className="max-w-4xl mx-auto px-6 py-14">
        <Link to="/app" className={`inline-flex items-center gap-2 text-sm text-content/60 hover:text-content ${TEXT_HIT}`}>
          <ArrowLeft size={16} /> {t('account.backToApp')}
        </Link>
        <h1 className="mt-6 text-3xl font-extrabold tracking-tight">{t('account.title')}</h1>

        <OperatorLink />
        <ProfileHeader onSignOut={() => void navigate('/')} />

        <div className="mt-4 grid gap-4 lg:grid-cols-2 lg:items-start">
          <div className="space-y-4">
            {/* Plan card */}
            <div className="surface rounded-2xl p-6" data-testid="account-plan">
              {!loaded && isSupabaseConfigured ? (
                <div className="flex items-center gap-2 text-content/50 py-4"><Loader2 size={18} className="animate-spin" /> {t('account.loadingPlan')}</div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-4 flex-wrap">
                    <div className="flex items-center gap-3">
                      <span className={`w-10 h-10 shrink-0 rounded-xl grid place-items-center ${plan.tone === 'gold' ? 'bg-gold/12 border border-gold/25 text-gold' : plan.tone === 'warn' ? 'bg-warning/12 border border-warning/25 text-warning' : 'bg-white/5 border border-white/10 text-content/60'}`}>
                        <Crown size={20} />
                      </span>
                      <div>
                        <div className="font-bold text-lg">{t(plan.titleKey)}</div>
                        {isPro && subscription && (
                          <div className="text-sm text-content/70" data-testid="account-plan-price">
                            {subscription.plan ? `${t(`pricing.${subscription.plan}`)} · ` : ''}
                            {formatMoney(subscription.amount, subscription.currency, activeLocale())}
                            {subscription.plan === 'yearly' ? t('pricing.perYear') : subscription.plan === 'monthly' ? t('pricing.perMonth') : ''}
                          </div>
                        )}
                        {isPro && periodEnd && <div className="text-sm text-content/50">{renewLabel} {periodEnd}</div>}
                        {!isPro && <div className="text-sm text-content/50">{t('account.upgradeHintShort')}</div>}
                        {cancelAtPeriodEnd && (
                          /**
                           * The part of cancelling nobody thinks about.
                           *
                           * The Casino Session, Bet Spread, Deck Estimation and the
                           * Bankroll tools are Pro. A paused session is kept alive
                           * in the browser, which makes it easy to assume it will
                           * still be there afterwards — it will not. Access ends
                           * with the period, and the mode goes behind the paywall
                           * with whatever is in it. Better said here than
                           * discovered on the day it happens.
                           */
                          <div className="mt-2 text-sm text-warning" data-testid="pro-ends-notice">
                            {t('account.proEndsNotice')}
                          </div>
                        )}
                      </div>
                    </div>
                    {isPro ? (
                      <button onClick={manage} disabled={busy !== null} className="rounded-xl px-5 py-3 font-semibold border border-white/12 text-content hover:border-gold/55 transition-colors cursor-pointer inline-flex items-center gap-2 disabled:opacity-60">
                        {busy === 'portal' ? <Loader2 size={16} className="animate-spin" /> : <ExternalLink size={16} />} {t('account.manageSubscription')}
                      </button>
                    ) : (
                      /*
                        Opens the paywall rather than starting a checkout.

                        This button used to call `startCheckout('yearly')` directly:
                        one click, straight to a 69 CHF annual subscription, with no
                        price, no term and no choice shown anywhere on this page —
                        while the landing page advertises a monthly plan this route
                        could not reach. Stripe does show the amount before payment,
                        so nothing was ever charged unseen, but "Go Pro" meant
                        something different here than everywhere else in the product.

                        The paywall already answers all of it — both plans, both
                        prices, the VAT note and the same `already-subscribed`
                        recovery this page used to duplicate — so there is no reason
                        for a second way to buy.
                      */
                      <button onClick={() => showUpgrade(t('account.upgradeHintShort'))} data-testid="account-go-pro" className="rounded-xl px-5 py-3 font-semibold bg-gradient-to-b from-gold-bright to-gold text-on-gold cursor-pointer inline-flex items-center gap-2">
                        {t('pricing.goPro')}
                      </button>
                    )}
                  </div>
                  {/* `role="alert"` so it is announced rather than merely drawn —
                      the person who most needs this is not necessarily looking at
                      the button they just pressed. */}
                  {billingError && (
                    <p className="mt-4 text-sm text-error" role="alert">{billingError}</p>
                  )}
                  {!isPro && (
                    <Link to="/#pricing" className={`inline-block mt-4 text-sm text-gold hover:text-gold-bright ${TEXT_HIT}`}>{t('account.comparePlans')}</Link>
                  )}
                </>
              )}
            </div>

            <WithdrawalSection />

            <DataSection />
          </div>

          <PreferencesSection />
        </div>

        {/* The withdrawal function must be easy to reach for the whole
            withdrawal period, whatever the client guesses about the period:
            this link always opens it (§ 356a BGB). */}
        <footer className="mt-10 pt-4 border-t border-white/8 flex flex-wrap gap-x-5 text-sm text-content/55">
          <Link to={{ hash: WITHDRAW_ANCHOR }} data-testid="account-footer-withdraw" className="inline-flex items-center min-h-10 hover:text-content">
            {t('account.withdrawal.button')}
          </Link>
          <Link to="/terms" className="inline-flex items-center min-h-10 hover:text-content">{t('contact.terms')}</Link>
          <Link to="/privacy" className="inline-flex items-center min-h-10 hover:text-content">{t('contact.privacy')}</Link>
        </footer>
      </main>

      {/* Mounted here because `/account` is its own route, outside the app
          shell that hosts this everywhere else. Without it the paywall has
          nowhere to render — which is how this page ended up with a checkout
          call of its own in the first place. */}
      <UpgradeModalHost />
    </div>
  )
}

/**
 * Who this account belongs to, and the numbers that describe it.
 *
 * The name is the one collected at sign-up, editable in place. Level, XP,
 * sessions and achievements are read from the same stores the rest of the app
 * draws them from, so the header agrees with the awards page and the
 * analytics to the number.
 */
function ProfileHeader({ onSignOut }: { onSignOut: () => void }) {
  const { t } = useTranslation()
  const user = useAuthStore(s => s.user)
  const email = user?.email ?? null
  const memberSince = formatDate(user?.created_at ? Date.parse(user.created_at) : null)
  const name = displayNameOf(user)
  const level = useLevelStore(s => s.level)
  const totalXP = useLevelStore(s => s.totalXP)
  const sessionCount = useStatsStore(s => s.lifetimeStats?.totalSessions ?? s.sessions.length)
  const statsLoaded = useStatsStore(s => s.lifetimeStats != null)
  const loadStats = useStatsStore(s => s.loadStats)
  /*
    `/account` is its own route, outside the app shell, and the stats store is
    filled by the screens that show statistics. Opened directly or refreshed,
    nothing had loaded it, and the header read "Sessions 0" for a learner with
    forty. Loaded here the way the home screen's header does it: once, when
    nothing is there yet.
  */
  useEffect(() => {
    if (!statsLoaded) void loadStats()
  }, [statsLoaded, loadStats])
  const unlocked = useAchievementStore(s => s.totalUnlocked)
  const unlockedIds = useAchievementStore(s => s.unlockedIds)
  const progress: AvatarProgress = { level: level.level, unlockedAchievementIds: unlockedIds }
  const [pictureOpen, setPictureOpen] = useState(false)
  const [nameOpen, setNameOpen] = useState(false)
  /**
   * The same sign-out the nav bar performs, and it was not before.
   *
   * This page called the auth store's bare `signOut`, which revokes the session
   * and leaves every local cache in place — training history, achievements,
   * level and the real-money bankroll log. `handleSignedIn` then treats all of
   * it as belonging to whoever signs in next on this machine. Two ways out of
   * the app, two different behaviours, and this was the wrong one.
   *
   * Shared as a hook now, with the question it can raise: sessions that could
   * not be uploaded are not deleted without asking.
   */
  const guardedSignOut = useGuardedSignOut(onSignOut)
  const signingOut = guardedSignOut.busy
  const handleSignOut = () => void guardedSignOut.signOut()

  const letter = (name ?? email ?? '').trim().charAt(0).toUpperCase()
  const initial = letter || '?'
  const editable = isSupabaseConfigured && !!user
  const chosen = resolveAvatar(avatarOf(user), progress)
  // With no name and no address there is no letter to draw, and the profile
  // tile showed a "?". It shows the learner's own level picture instead.
  const shown = chosen ?? (letter === '' ? fallbackAvatar(level.level) : null)

  return (
    <section className="surface rounded-2xl p-6 mt-6" data-testid="account-profile">
      <div className="flex items-start gap-5 flex-wrap">
        <AvatarPicker current={chosen} shown={shown} progress={progress} initial={initial} editable={editable} open={pictureOpen} setOpen={setPictureOpen} />
        <div className="min-w-0 flex-1">
          <NameEditor current={name} editable={editable} editing={nameOpen} setEditing={setNameOpen} />
          {email && <div className="text-sm text-content/60 truncate">{email}</div>}
          {memberSince && (
            <div className="text-sm text-content/50" data-testid="account-member-since">
              {t('account.memberSince')} {memberSince}
            </div>
          )}
        </div>
        <button
          onClick={handleSignOut}
          disabled={signingOut}
          data-testid="account-sign-out"
          className={`inline-flex items-center gap-2 text-sm text-content/60 hover:text-error transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-default ${TEXT_HIT}`}
        >
          {signingOut ? <Loader2 size={16} className="animate-spin" /> : <LogOut size={16} />} {t('nav.signOut')}
        </button>
      </div>

      {/* Under the picture and the name, in line with the name where there is
          room: beside "Sign out" on a phone they were 97px wide. */}
      {editable && !nameOpen && (
        <div className="mt-4 sm:mt-3 sm:ml-[calc(64px+1.25rem)] grid grid-cols-2 sm:flex gap-2">
          <button type="button" onClick={() => setNameOpen(true)} data-testid="account-edit-name" className={PROFILE_BUTTON}>
            <Pencil size={14} aria-hidden className="text-gold shrink-0" /> {t('account.changeName')}
          </button>
          <button type="button" onClick={() => setPictureOpen(true)} aria-haspopup="dialog" data-testid="account-change-picture" className={PROFILE_BUTTON}>
            <ImageIcon size={14} aria-hidden className="text-gold shrink-0" /> {t('account.changePicture')}
          </button>
        </div>
      )}

      <dl className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3" data-testid="account-stats">
        <Stat label={t('awards.level')} value={String(level.level)} sub={t(level.titleKey)} accent />
        <Stat label={t('account.xp')} value={totalXP.toLocaleString(activeLocale())} />
        <Stat label={t('account.sessions')} value={sessionCount.toLocaleString(activeLocale())} />
        <Stat label={t('account.achievements')} value={`${unlocked} / ${ALL_ACHIEVEMENTS.length}`} />
      </dl>
      <ModalPresence open={guardedSignOut.unsavedCount !== null}>
        <UnsavedSignOutDialog
          count={guardedSignOut.unsavedCount ?? 0}
          busy={guardedSignOut.busy}
          onStay={guardedSignOut.stay}
          onSignOut={() => void guardedSignOut.signOutAnyway()}
        />
      </ModalPresence>
    </section>
  )
}

/**
 * The profile picture, and the catalogue it is chosen from.
 *
 * The tile itself is the button — the thing you want to change is the thing
 * you press — and it opens the catalogue: the twelve everyone has, one per
 * level, and one for each of the hardest awards. Locked pictures are shown,
 * greyed and with a lock, each saying what earns it: a picture you cannot
 * see is not something to aim for. Choosing writes to the auth metadata, and
 * the header redraws from the `USER_UPDATED` event like the name does.
 */
function AvatarPicker({ current, shown, progress, initial, editable, open, setOpen }: {
  /** The picture chosen and earned, or null for the initial — what the catalogue marks as selected. */
  current: AvatarId | null
  /** What the tile draws: the choice, or a picture in place of a missing initial. */
  shown: AvatarId | null
  progress: AvatarProgress
  initial: string
  editable: boolean
  /** The catalogue is open: held by the header, whose own button opens it too. */
  open: boolean
  setOpen: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState<AvatarId | null | 'idle'>('idle')
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const choose = async (id: AvatarId | null) => {
    if (busy !== 'idle' || id === current) { setOpen(false); return }
    setBusy(id)
    setProblem(null)
    setSaved(false)
    try {
      await updateAvatar(id)
      setSaved(true)
      setOpen(false)
    } catch (err) {
      logFailure('profile-avatar', err)
      setProblem(t('account.pictureSaveFailed'))
    } finally {
      setBusy('idle')
    }
  }

  if (!editable) return <Avatar id={shown} initial={initial} size={64} className="rounded-2xl" />

  /** What a picture is called, and — if locked — what earns it. */
  const describe = (def: AvatarDef | null): { name: string; lockedBy: string | null } => {
    if (def === null) return { name: t('account.avatar.initial'), lockedBy: null }
    const locked = !isAvatarUnlocked(def.id, progress)
    switch (def.unlock.kind) {
      case 'base':
        return { name: t(avatarLabelKey(def.id as Parameters<typeof avatarLabelKey>[0])), lockedBy: null }
      case 'level':
        return {
          name: t('account.avatarLevel', { level: def.unlock.level }),
          lockedBy: locked ? t('account.avatarLockedLevel', { level: def.unlock.level }) : null,
        }
      case 'achievement': {
        const a = getAchievementById(def.unlock.achievementId)
        const name = a ? achievementName(a, t) : def.unlock.achievementId
        return { name, lockedBy: locked ? t('account.avatarLockedAchievement', { name }) : null }
      }
    }
  }

  const groups: { label: string; items: (AvatarDef | null)[] }[] = [
    { label: t('account.avatarGroupBase'), items: [null, ...AVATAR_CATALOG.filter(d => d.unlock.kind === 'base')] },
    { label: t('account.avatarGroupLevels'), items: AVATAR_CATALOG.filter(d => d.unlock.kind === 'level') },
    { label: t('account.avatarGroupAchievements'), items: AVATAR_CATALOG.filter(d => d.unlock.kind === 'achievement') },
  ]
  const unlockedCount = countUnlocked(progress)

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t('account.changePicture')}
        title={t('account.changePicture')}
        data-testid="account-avatar-button"
        className="group relative block rounded-2xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
      >
        <Avatar id={shown} initial={initial} size={64} className="rounded-2xl" />
        <span
          aria-hidden
          className="absolute -bottom-1 -right-1 grid place-items-center w-6 h-6 rounded-lg bg-surface border border-contrast/15 text-content/60
            group-hover:text-gold group-hover:border-gold/45 transition-colors"
        >
          <Pencil size={12} />
        </span>
      </button>
      {saved && !open && (
        <span role="status" className="sr-only" data-testid="account-picture-saved">{t('account.pictureSaved')}</span>
      )}
      <ModalPresence open={open}>
        <ModalBackdrop onClose={() => setOpen(false)} z="z-50" scroll testId="account-avatar-backdrop">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('account.changePicture')}
            data-testid="account-avatar-tray"
            // The backdrop closes on any click that reaches it; a click on a
            // picture must stop here, or choosing one would shut the dialog
            // before the save.
            onClick={e => e.stopPropagation()}
            className="surface rounded-2xl p-6 w-[min(92vw,44rem)] max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold">{t('account.changePicture')}</h2>
                <p className="text-sm text-content/50" data-testid="account-avatar-count">
                  {t('account.avatarUnlockedCount', { n: unlockedCount, total: AVATAR_CATALOG.length })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t('common.close')}
                className="relative after:absolute after:-inset-1 grid place-items-center w-8 h-8 rounded-lg text-content/50 hover:text-content hover:bg-contrast/5 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            {groups.map(group => (
              <section key={group.label} className="mt-5">
                <h3 className="text-xs uppercase tracking-wide text-content/45 font-semibold mb-2.5">{group.label}</h3>
                <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-9 gap-2">
                  {group.items.map(def => {
                    const id = def?.id ?? null
                    const selected = id === current
                    const { name, lockedBy } = describe(def)
                    const locked = lockedBy !== null
                    const title = lockedBy ?? name
                    return (
                      <button
                        key={id ?? 'initial'}
                        type="button"
                        onClick={() => void choose(id)}
                        aria-pressed={selected}
                        aria-label={title}
                        aria-disabled={locked || undefined}
                        title={title}
                        disabled={busy !== 'idle' || locked}
                        data-testid={`account-avatar-${id ?? 'initial'}`}
                        data-locked={locked || undefined}
                        className={`relative grid place-items-center rounded-xl p-0.5 transition-[box-shadow,transform]
                          ${locked
                            ? 'opacity-40 grayscale cursor-not-allowed ring-1 ring-contrast/10'
                            : `cursor-pointer motion-safe:hover:-translate-y-0.5 ${selected ? 'ring-2 ring-gold' : 'ring-1 ring-contrast/10 hover:ring-gold/50'}`}
                          disabled:opacity-40`}
                      >
                        {busy === id
                          ? <span className="grid place-items-center w-11 h-11"><Loader2 size={16} className="animate-spin text-gold" /></span>
                          : <Avatar id={id} initial={initial} size={44} className="rounded-[10px]" />}
                        {locked && (
                          <span aria-hidden className="absolute -bottom-1 -right-1 grid place-items-center w-5 h-5 rounded-md bg-surface border border-contrast/15 text-content">
                            <Lock size={10} />
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </section>
            ))}
            {problem && <p role="alert" className="mt-4 text-sm text-error">{problem}</p>}
          </div>
        </ModalBackdrop>
      </ModalPresence>
    </div>
  )
}

/** One figure in the profile header. */
function Stat({ label, value, sub, accent = false }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className="rounded-xl px-4 py-3 bg-contrast/5 border border-contrast/10">
      <dt className="text-xs text-content/50">{label}</dt>
      <dd className={`text-xl font-bold tabular-nums ${accent ? 'text-gold' : 'text-content'}`}>{value}</dd>
      {/* Two lines before anything is cut: "Chercheur de fortune" lost its
          last word to an ellipsis with a free line under it. */}
      {sub && <dd className="text-xs text-content/50 line-clamp-2 break-words">{sub}</dd>}
    </div>
  )
}

/**
 * The display name, shown as a heading and edited in place.
 *
 * A button that says so turns the heading into a field — a 14px pencil in
 * grey was easy to miss (outside review, 28 Dec 2026) — and stands beside the
 * one for the picture, under the account's lines. Save writes both places the
 * name is kept and the auth store picks the change up from Supabase's own
 * `USER_UPDATED` event, so the heading updates without a reload.
 */
function NameEditor({ current, editable, editing, setEditing }: {
  current: string | null
  editable: boolean
  /** The heading is a field: held by the header, whose button opens it. */
  editing: boolean
  setEditing: (editing: boolean) => void
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  // Every opening starts from the name as it stands, adjusted during render.
  const [wasEditing, setWasEditing] = useState(editing)
  if (editing !== wasEditing) {
    setWasEditing(editing)
    if (editing) {
      setDraft(current ?? '')
      setProblem(null)
      setSaved(false)
    }
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    const name = normalizeDisplayName(draft)
    if (!name) {
      setProblem(t('account.nameInvalid', { min: DISPLAY_NAME_MIN, max: DISPLAY_NAME_MAX }))
      return
    }
    setBusy(true)
    setProblem(null)
    try {
      await updateDisplayName(name)
      setSaved(true)
      setEditing(false)
    } catch (err) {
      logFailure('profile-name', err)
      setProblem(t('account.nameSaveFailed'))
    } finally {
      setBusy(false)
    }
  }

  // No backend, no account, no name — nothing to show or edit.
  if (!current && !editable) return null

  if (!editing) {
    return (
      <div className="flex items-center gap-2 flex-wrap">
        {current && <h2 className="text-xl font-bold truncate" data-testid="account-display-name">{current}</h2>}
        {saved && <span role="status" className="text-xs text-success" data-testid="account-name-saved">{t('account.nameSaved')}</span>}
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="flex items-center gap-2 flex-wrap">
      <Input
        aria-label={t('account.displayName')}
        value={draft}
        onChange={e => setDraft(e.target.value)}
        maxLength={DISPLAY_NAME_MAX}
        autoFocus
        data-testid="account-name-input"
        invalid={problem !== null}
        className="w-56"
      />
      <button
        type="submit"
        disabled={busy}
        data-testid="account-name-save"
        className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold bg-gold text-on-gold cursor-pointer disabled:opacity-60"
      >
        {busy && <Loader2 size={14} className="animate-spin" />}
        {t('account.saveName')}
      </button>
      <button
        type="button"
        onClick={() => setEditing(false)}
        className={`text-sm text-content/60 hover:text-content cursor-pointer ${TEXT_HIT}`}
      >
        {t('common.cancel')}
      </button>
      {problem && <p role="alert" className="basis-full text-sm text-error">{problem}</p>}
    </form>
  )
}

/**
 * The device preferences, gathered from the four places they were.
 *
 * Every control here writes to the same store or singleton the scattered
 * originals write to, so the nav bar's mute button and the HUD's speed toggle
 * stay in step with this page — there is one setting, shown twice, not two
 * settings that drift.
 */
function PreferencesSection() {
  const { t } = useTranslation()
  const soundEnabled = useAppStore(s => s.soundEnabled)
  const toggleSound = useAppStore(s => s.toggleSound)
  const soundVolume = useAppStore(s => s.soundVolume)
  const setSoundVolume = useAppStore(s => s.setSoundVolume)
  const dealingSpeed = useAppStore(s => s.dealingSpeed)
  const setDealingSpeed = useAppStore(s => s.setDealingSpeed)
  // The ambience volume lives on a singleton rather than in a store — it only
  // ever had one reader, the casino HUD. Mirrored into state so the slider
  // moves; the singleton stays the owner and does the persisting.
  const [ambientVolume, setAmbientVolume] = useState(() => casinoAmbient.volume)

  const speeds = DEALING_SPEEDS

  return (
    <Section label={t('account.sectionPreferences')} testId="account-preferences">
      <Field label={t('account.language')}>
        <span data-testid="account-language"><LanguageSwitcher /></span>
      </Field>
      <Toggle
        label={t('account.sounds')}
        checked={soundEnabled}
        onChange={() => toggleSound()}
        testId="account-sound-toggle"
      />
      {soundEnabled && (
        <Slider
          label={t('account.soundVolume')}
          value={soundVolume}
          onChange={setSoundVolume}
          testId="account-sound-volume"
        />
      )}
      <Field label={t('account.dealingSpeed')}>
        <span data-testid="account-speed">
          <Segmented
            ariaLabel={t('account.dealingSpeed')}
            value={dealingSpeed}
            onChange={setDealingSpeed}
            options={speeds.map(s => ({ value: s, label: t(DEALING_SPEED_LABEL[s]) }))}
          />
        </span>
      </Field>
      <Slider
        label={t('account.ambientVolume')}
        value={ambientVolume}
        onChange={v => { casinoAmbient.volume = v; setAmbientVolume(v) }}
        testId="account-ambient-volume"
      />
      <p className="text-xs text-content/40">{t('account.devicePrefsHint')}</p>
      {/* Below the hint on purpose: this one belongs to the account, not the device. */}
      <ReminderToggle />
      {/* Nothing at all unless the browser is offering the install. */}
      <InstallAppButton />
    </Section>
  )
}

/**
 * What can be taken away, and what can be deleted.
 *
 * The export is the data-portability right, served as a file. The history
 * reset is the same action the analytics page offers, reached from the place
 * a person looks for it. Account deletion is not self-service: it needs a
 * server-side call with the service role, and there is none yet — so the page
 * says how it is done rather than showing a button that cannot do it.
 */
/**
 * The four ways to take the data away. PDF, Word and Excel are the account
 * overview a person reads — it used to be the raw JSON only, "code nobody
 * wants to read"; JSON stays, as the complete machine-readable record the
 * portability right is about.
 */
const DATA_FORMATS: { format: DataFormat; labelKey: string; icon: typeof FileText }[] = [
  { format: 'pdf', labelKey: 'account.downloadFormat.pdf', icon: FileText },
  { format: 'docx', labelKey: 'account.downloadFormat.word', icon: FileType2 },
  { format: 'xlsx', labelKey: 'account.downloadFormat.excel', icon: FileSpreadsheet },
  { format: 'json', labelKey: 'account.downloadFormat.json', icon: FileBraces },
]

function DataSection() {
  const { t, i18n } = useTranslation()
  const email = useAuthStore(s => s.user?.email ?? null)
  const resetAllStats = useStatsStore(s => s.resetAllStats)
  const [resetError, setResetError] = useState<string | null>(null)
  const [resetAsk, setResetAsk] = useState(false)
  const [resetBusy, setResetBusy] = useState(false)
  const [resetDone, setResetDone] = useState(false)
  const [busy, setBusy] = useState<DataFormat | null>(null)
  const [exportError, setExportError] = useState(false)

  async function exportData(format: DataFormat) {
    setBusy(format)
    setExportError(false)
    try {
      await downloadAccountData(format, email, i18n.language, (k, o) => t(k, o) as string)
    } catch (e) {
      logFailure('data-export', e)
      setExportError(true)
    } finally {
      setBusy(null)
    }
  }

  /**
   * Runs the deletion the dialog confirmed and says how it ended. It used to
   * end in silence: only "Sessions 34" turning into 0 further up the page
   * showed that anything had happened.
   */
  async function deleteHistory() {
    setResetError(null)
    setResetBusy(true)
    try {
      await resetAllStats()
      setResetDone(true)
    } catch (e) {
      logFailure('data-reset', e)
      setResetError(t('errors.reset'))
    } finally {
      setResetBusy(false)
      setResetAsk(false)
    }
  }

  return (
    <Section label={t('account.sectionData')} testId="account-data">
      <div data-testid="account-export-data">
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-content">
          <Download size={15} /> {t('account.downloadData')}
        </div>
        <p className="mt-1 text-sm text-content/50">{t('account.downloadDataHint')}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {DATA_FORMATS.map(({ format, labelKey, icon: Icon }) => (
            <button
              key={format}
              onClick={() => exportData(format)}
              disabled={busy !== null}
              data-testid={`account-export-${format}`}
              className="inline-flex items-center gap-2 px-3.5 py-2 [@media(pointer:coarse)]:min-h-10 rounded-lg text-sm font-semibold border border-contrast/15
                text-content hover:border-gold/55 hover:text-gold cursor-pointer transition-colors
                disabled:opacity-50 disabled:cursor-wait"
            >
              {busy === format ? <Loader2 size={15} className="animate-spin" /> : <Icon size={15} />}
              {busy === format ? t('account.downloadPreparing') : t(labelKey)}
            </button>
          ))}
        </div>
        {exportError && <p role="alert" className="mt-2 text-sm text-error">{t('account.downloadError')}</p>}
      </div>
      <div className="border-t border-contrast/10 pt-4">
        <button
          onClick={() => { setResetDone(false); setResetAsk(true) }}
          data-testid="account-delete-history"
          className={`text-sm font-semibold text-error hover:underline cursor-pointer ${TEXT_HIT}`}
        >
          {t('analytics.deleteHistory')}
        </button>
        <p className="mt-1 text-sm text-content/50">{t('account.deleteHistoryHint')}</p>
        {resetError && <p role="alert" className="mt-2 text-sm text-error">{resetError}</p>}
        {resetDone && <p role="status" className="mt-2 text-sm text-content/70" data-testid="account-history-deleted">{t('analytics.resetDialog.done')}</p>}
        <ModalPresence open={resetAsk}>
          <ConfirmDeleteHistoryDialog
            busy={resetBusy}
            onKeep={() => setResetAsk(false)}
            onDelete={() => void deleteHistory()}
          />
        </ModalPresence>
      </div>
      <div className="border-t border-contrast/10 pt-4">
        <div className="text-sm font-semibold">{t('account.deleteAccount')}</div>
        <p className="mt-1 text-sm text-content/50">
          {t('account.deleteAccountHint', { email: LEGAL_META.contactEmail })}
        </p>
        <a
          href={`mailto:${LEGAL_META.contactEmail}`}
          data-testid="account-delete-account"
          className={`inline-block mt-2 text-sm text-gold hover:text-gold-bright ${TEXT_HIT}`}
        >
          {LEGAL_META.contactEmail}
        </a>
      </div>
    </Section>
  )
}
