import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Mail, X } from 'lucide-react'
import { useStatsStore } from '../../store/stats-store'
import { fetchReminderOn, setReminderOn } from '../../services/supabase/practice-reminder'
import { logFailure } from '../../services/failure-log'

/** Set once the offer was answered, either way. */
export const REMINDER_OFFER_KEY = 'bjt_reminder_offer_seen'

/** Sessions before it is offered: somebody who has come back, not a first visit. */
const MIN_SESSIONS = 3

const answered = (): boolean => {
  try { return localStorage.getItem(REMINDER_OFFER_KEY) !== null } catch { return true }
}

/**
 * The practice reminder, offered once under today's training.
 *
 * The switch lives on the account page, where nobody looks for something they
 * do not know exists. So it is offered here, after three sessions, one time:
 * yes switches it on, the cross puts it away, and either answer is final.
 * Nothing is switched on by ignoring it.
 */
export function ReminderOffer() {
  const { t } = useTranslation()
  const enough = useStatsStore(s => s.sessions.length >= MIN_SESSIONS)
  const [state, setState] = useState<'hidden' | 'asking' | 'busy' | 'on'>('hidden')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!enough || answered()) return
    let gone = false
    void fetchReminderOn().then(on => { if (!gone && on === false) setState('asking') })
    return () => { gone = true }
  }, [enough])

  if (state === 'hidden') return null

  const remember = () => {
    try { localStorage.setItem(REMINDER_OFFER_KEY, '1') } catch { /* asked again next time */ }
  }

  async function accept() {
    setState('busy')
    setFailed(false)
    try {
      await setReminderOn(true)
      remember()
      setState('on')
    } catch (e) {
      logFailure('practice-reminder', e)
      setFailed(true)
      setState('asking')
    }
  }

  return (
    <aside className="surface rounded-2xl p-4 mb-8 w-full flex flex-wrap items-center gap-x-4 gap-y-3" data-testid="reminder-offer">
      <span className="grid place-items-center w-9 h-9 rounded-lg text-gold bg-gold/10 border border-gold/20 shrink-0">
        <Mail size={17} aria-hidden />
      </span>
      {state === 'on' ? (
        <p role="status" className="flex-1 text-sm text-content/80">{t('reminder.offerDone')}</p>
      ) : (
        <>
          <div className="flex-1 min-w-[14rem]">
            <p className="text-sm font-semibold text-content">{t('reminder.offerTitle')}</p>
            <p className="text-xs text-content/55">{t('reminder.hint')}</p>
            {failed && <p role="alert" className="mt-1 text-sm text-error">{t('reminder.failed')}</p>}
          </div>
          <div className="flex items-center gap-1 ml-auto">
            <button
              type="button"
              onClick={() => void accept()}
              disabled={state === 'busy'}
              data-testid="reminder-offer-yes"
              className="rounded-xl px-4 min-h-11 text-sm font-semibold border border-gold/40 text-gold hover:bg-gold/10 cursor-pointer disabled:opacity-60"
            >
              {t('reminder.offerYes')}
            </button>
            <button
              type="button"
              onClick={() => { remember(); setState('hidden') }}
              aria-label={t('reminder.offerNo')}
              title={t('reminder.offerNo')}
              data-testid="reminder-offer-no"
              className="grid place-items-center w-11 h-11 rounded-lg text-content/45 hover:text-content cursor-pointer"
            >
              <X size={17} aria-hidden />
            </button>
          </div>
        </>
      )}
    </aside>
  )
}
