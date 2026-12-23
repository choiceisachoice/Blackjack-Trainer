import { EXISTING_PASSWORD_MIN, NEW_PASSWORD_MIN } from '../../services/password-rule'
import { Trans, useTranslation } from 'react-i18next'
import { localizedPath, resolveLocale } from '../../i18n/locales'
import { useEffect, useState } from 'react'
import { AUTH_FIELD } from './auth-field'
import { PasswordInput } from './PasswordInput'
import { Spade, Loader2 } from 'lucide-react'
import { useAuthStore } from '../../store/auth-store'
import { Input } from '../common/ui'
import { Turnstile } from './Turnstile'
import { isCaptchaConfigured } from '../../services/captcha'
import { trackEvent } from '../../services/analytics/events'

/**
 * `reset` is a third mode rather than a separate route.
 *
 * Someone who has just failed to sign in is already looking at this card; a
 * route change would throw away the email they have typed and the place they
 * are in. The mode toggle stays a two-way switch — reset is reached from a link
 * under the form, because it is a recovery path, not a way to use the product.
 */
type Mode = 'signin' | 'signup' | 'reset'

/**
 * Login / registration screen shown when Supabase is configured and no user is
 * signed in. Dark-luxury styling to match the app shell.
 */
export function AuthPage({ notice: initialNotice, initialMode = 'signin', aside }: {
  notice?: string
  /**
   * What the form is for, shown beside it from `lg` up and above it below
   * (the caller renders both forms — see `SignupContext`). Optional: a
   * plain sign-in has nothing to explain.
   */
  aside?: React.ReactNode
  /**
   * Which side of the toggle the form opens on. A visitor who pressed "create
   * a free account" should not have to find the register tab first.
   */
  initialMode?: 'signin' | 'signup'
} = {}) {
  const { t, i18n } = useTranslation()
  const signIn = useAuthStore(s => s.signIn)
  const signUp = useAuthStore(s => s.signUp)
  const requestPasswordReset = useAuthStore(s => s.requestPasswordReset)
  const error = useAuthStore(s => s.error)
  const clearError = useAuthStore(s => s.clearError)

  const [mode, setMode] = useState<Mode>(initialMode)
  // Opened on the register side by a link: that is a view of the sign-up form
  // like one reached through the toggle, and is counted as the same event.
  useEffect(() => {
    if (initialMode === 'signup') void trackEvent('signup_view')
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- the arrival, once
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [busy, setBusy] = useState(false)
  // One toggle for the screen, not per field: there is only ever one password
  // box here, and the state resets with the component rather than persisting —
  // nobody wants their password left visible from a previous visit.
  const [passwordShown, setPasswordShown] = useState(false)
  // Seeded from the caller so an arrival can explain itself — e.g. landing
  // here straight after a password change, which would otherwise look like
  // an unexplained logout.
  const [notice, setNotice] = useState<string | null>(initialNotice ?? null)
  /*
    The bot check. With the captcha configured the form will not submit
    without a token, and a token is single-use — so every attempt, whatever
    its outcome, bumps `captchaRound` and the widget fetches a fresh one.
    Without a site key the widget renders nothing and the form is what it
    always was.
  */
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaRound, setCaptchaRound] = useState(0)
  const [captchaFailed, setCaptchaFailed] = useState(false)
  const captchaBlocks = isCaptchaConfigured && !captchaToken

  const switchMode = (m: Mode) => {
    setMode(m)
    if (m === 'signup') void trackEvent('signup_view')
    clearError()
    setNotice(null)
  }

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy || captchaBlocks) return
    setBusy(true)
    setNotice(null)
    const token = captchaToken ?? undefined
    try {
      if (mode === 'reset') {
        const err = await requestPasswordReset(email.trim(), token)
        /*
          The same message whether or not that address has an account.

          Anything else turns this form into an account checker: type addresses,
          read the replies, learn who is registered. The store already declines
          to report an unknown address; this is the other half of it, and the
          two have to agree or the wording gives away what the code refused to.
        */
        if (!err) setNotice(t('auth.resetSent'))
      } else if (mode === 'signup') {
        const { error, needsConfirmation } = await signUp(email.trim(), password, username.trim() || undefined, token)
        // Only mention email when an email is actually coming. With email
        // confirmation off — which is how the project is configured — the
        // account is live immediately and the auth listener takes the learner
        // into the app, so a t('auth.checkInbox') notice would send them looking
        // for a message that will never arrive.
        if (!error) void trackEvent('signup_done')
        if (!error && needsConfirmation) {
          setNotice(t('auth.accountCreated'))
        }
      } else {
        await signIn(email.trim(), password, token)
      }
    } finally {
      setBusy(false)
      if (isCaptchaConfigured) setCaptchaRound(r => r + 1)
    }
  }

  return (
    <main className="relative flex-1 flex items-center justify-center p-4">
      <div className="w-full flex flex-col lg:flex-row items-center justify-center gap-4 lg:gap-14">
      {aside}
      <div className="surface w-full max-w-sm p-7 [@media(max-height:800px)]:p-6">
        {/* brand — the mark gives way on a short screen (a 720px desktop
            with the cookie bar open), the form does not. There the name
            goes too, for the eye only: the page's header (`LoginPage`)
            already carries it and takes the height it had. */}
        <div className="flex flex-col items-center text-center mb-6 [@media(max-height:800px)]:mb-5">
          <span className="grid place-items-center w-12 h-12 rounded-xl text-gold bg-gold/10 border border-gold/20 mb-3 [@media(max-height:800px)]:hidden">
            <Spade size={22} className="fill-current" />
          </span>
          <h1 className="text-2xl font-extrabold text-gold-gradient leading-[1.15] pb-0.5 [@media(max-height:800px)]:sr-only">Blackjack Trainer</h1>
          <p className="text-sm text-content/50 mt-1">
            {mode === 'reset' ? t('auth.subReset')
              : mode === 'signin' ? t('auth.subSignIn')
              : t('auth.subSignUp')}
          </p>
        </div>

        {/* mode toggle */}
        <div className="inline-flex w-full p-0.5 rounded-lg bg-contrast/5 border border-contrast/10 mb-5" role="group" aria-label={t('auth.authMode')}>
          {(['signin', 'signup'] as const).map(m => (
            <button
              key={m}
              type="button"
              onClick={() => switchMode(m)}
              aria-pressed={mode === m}
              className={`flex-1 px-3 py-1.5 rounded-md text-sm font-semibold cursor-pointer transition-colors
                ${(mode === 'reset' ? 'signin' : mode) === m ? 'bg-gold text-on-gold' : 'text-content/60 hover:text-content'}`}
            >
              {m === 'signin' ? t('auth.signIn') : t('auth.register')}
            </button>
          ))}
        </div>

        <form onSubmit={onSubmit} className="space-y-3">
          {mode === 'signup' && (
            <Field label={t('auth.username')}>
              <Input
                type="text"
                autoComplete="username"
                value={username}
                onChange={e => setUsername(e.target.value)}
                className={AUTH_FIELD}
                placeholder={t('auth.usernamePlaceholder')}
              />
            </Field>
          )}

          <Field label={t('auth.email')}>
            <Input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className={AUTH_FIELD}
              placeholder="you@example.com"
              data-testid="auth-email"
            />
          </Field>

          {/* No password field when asking for a link — there is nothing to
              type yet, and a required field they cannot fill would block the
              form. */}
          {mode !== 'reset' && (
            <Field label={t('auth.password')}>
              <PasswordInput
                minLength={mode === 'signup' ? NEW_PASSWORD_MIN : EXISTING_PASSWORD_MIN}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={setPassword}
                placeholder="••••••••"
                testId="auth-password"
                shown={passwordShown}
                onToggle={() => setPasswordShown(v => !v)}
              />
            </Field>
          )}

          {/* Keyed on the mode so a switch remounts the widget with the right
              action name; the round counter refreshes the token after a submit. */}
          <Turnstile
            key={mode}
            action={mode === 'signin' ? 'login' : mode}
            resetKey={captchaRound}
            onToken={token => {
              setCaptchaToken(token)
              // A null after a token means it expired or the check failed;
              // a null before any token is just the widget starting up.
              if (token === null && captchaToken !== null) setCaptchaFailed(true)
              if (token) setCaptchaFailed(false)
            }}
          />
          {captchaFailed && (
            <p className="text-sm text-error bg-error/10 border border-error/20 rounded-lg px-3 py-2" role="alert" data-testid="auth-captcha-error">
              {t('auth.captchaFailed')}
            </p>
          )}

          {error && (
            <p className="text-sm text-error bg-error/10 border border-error/20 rounded-lg px-3 py-2" role="alert" data-testid="auth-error">
              {t(error)}
            </p>
          )}
          {notice && (
            <p className="text-sm text-success bg-success/10 border border-success/20 rounded-lg px-3 py-2" role="status" data-testid="auth-notice">
              {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={busy || captchaBlocks}
            data-testid="auth-submit"
            className="w-full py-2.5 rounded-xl font-semibold text-on-gold bg-gradient-to-b from-gold-bright to-gold
              border border-gold/50 cursor-pointer flex items-center justify-center gap-2
              shadow-[0_10px_30px_-12px_var(--color-gold)] disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {busy && <Loader2 size={16} className="animate-spin" />}
            {mode === 'reset' ? t('auth.sendResetLink') : mode === 'signin' ? t('auth.signIn') : t('auth.createAccount')}
          </button>

          {/* The Terms require 18+ (§3); say so where the account is made, with
              the documents one tap away. */}
          {mode === 'signup' && (
            <p className="text-sm text-content/70 text-center" data-testid="signup-legal">
              <Trans
                i18nKey="auth.signupLegal"
                components={[
                  <a key="0" href={localizedPath('/terms', resolveLocale(i18n.language))} className="underline hover:text-content" />,
                  <a key="1" href={localizedPath('/privacy', resolveLocale(i18n.language))} className="underline hover:text-content" />,
                ]}
              />
            </p>
          )}

          {/* Recovery lives under the form, not in the mode toggle: it is a way
              back in when something has gone wrong, not a way to use the app. */}
          {mode === 'signin' && (
            <button
              type="button"
              onClick={() => switchMode('reset')}
              data-testid="auth-forgot"
              className="w-full text-center text-sm text-content/45 hover:text-content
                cursor-pointer transition-colors"
            >
              {t('auth.forgot')}
            </button>
          )}
          {mode === 'reset' && (
            <button
              type="button"
              onClick={() => switchMode('signin')}
              data-testid="auth-back-to-signin"
              className="w-full text-center text-sm text-content/45 hover:text-content
                cursor-pointer transition-colors"
            >
              {t('auth.backToSignIn')}
            </button>
          )}
        </form>
      </div>
      </div>
    </main>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold tracking-wide uppercase text-content/40 mb-1.5">{label}</span>
      {children}
    </label>
  )
}
