import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { BellOff, Loader2 } from 'lucide-react'
import { PublicHeader } from '../components/common/PublicHeader'
import { reminderTokenFrom, stopReminder } from '../services/supabase/practice-reminder'
import { logFailure } from '../services/failure-log'

/**
 * `/reminder-off#<token>` — where the link at the foot of a reminder lands.
 *
 * No sign-in: whoever wants fewer mails must not have to find a password
 * first. One button instead of switching off on arrival, because mail
 * scanners open links too and would switch people off unasked. The token is
 * in the hash, which the browser sends to no server.
 */
export function ReminderOffPage() {
  const { t } = useTranslation()
  const [token] = useState(() => reminderTokenFrom(window.location.hash))
  const [state, setState] = useState<'ask' | 'busy' | 'done' | 'failed'>('ask')

  const title = t('reminder.offTitle')
  useEffect(() => { document.title = title }, [title])

  async function stop() {
    if (!token) return
    setState('busy')
    try {
      await stopReminder(token)
      setState('done')
    } catch (e) {
      logFailure('practice-reminder', e)
      setState('failed')
    }
  }

  const done = state === 'done'
  return (
    <div className="app-canvas min-h-[100dvh] flex flex-col" style={{ paddingBottom: 'var(--cookie-bar, 0px)' }}>
      <PublicHeader minimal sticky={false} />
      <main className="flex-1 flex items-center justify-center p-4">
        <div className="surface w-full max-w-sm p-7 text-center" data-testid="reminder-off">
          <span className="grid place-items-center w-12 h-12 mx-auto rounded-xl text-gold bg-gold/10 border border-gold/20 mb-3">
            <BellOff size={22} aria-hidden />
          </span>
          <h1 className="text-lg font-bold tracking-tight">{done ? t('reminder.offDoneTitle') : title}</h1>
          <p role="status" className="mt-2 text-sm text-content/60 leading-relaxed">
            {done ? t('reminder.offDoneBody') : token ? t('reminder.offBody') : t('reminder.offBadLink')}
          </p>
          {state === 'failed' && <p role="alert" className="mt-2 text-sm text-error">{t('reminder.failed')}</p>}
          {token && !done && (
            <button
              type="button"
              onClick={() => void stop()}
              disabled={state === 'busy'}
              data-testid="reminder-off-button"
              className="mt-5 w-full inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 font-semibold bg-gradient-to-b from-gold-bright to-gold text-on-gold cursor-pointer disabled:opacity-60"
            >
              {state === 'busy' && <Loader2 size={16} className="animate-spin" />}
              {t('reminder.offButton')}
            </button>
          )}
          {(done || !token) && (
            <Link to={token ? '/app' : '/account'} className="mt-5 inline-flex items-center min-h-11 text-sm font-semibold text-gold hover:underline">
              {token ? t('account.backToApp') : t('account.title')}
            </Link>
          )}
        </div>
      </main>
    </div>
  )
}
