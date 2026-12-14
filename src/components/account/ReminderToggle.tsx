import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Toggle } from '../common/ui'
import { useAuthStore } from '../../store/auth-store'
import { fetchReminderOn, setReminderOn } from '../../services/supabase/practice-reminder'
import { logFailure } from '../../services/failure-log'

/**
 * The practice reminder's switch on the account page.
 *
 * Off until somebody moves it: the switch is the consent to be mailed, so it
 * says what comes, how often and to which address before it is moved. Renders
 * nothing while the state is unknown.
 */
export function ReminderToggle() {
  const { t } = useTranslation()
  const email = useAuthStore(s => s.user?.email)
  const [on, setOn] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let gone = false
    void fetchReminderOn().then(v => { if (!gone) setOn(v) })
    return () => { gone = true }
  }, [])

  if (on === null) return null

  async function change(next: boolean) {
    if (busy) return
    setBusy(true)
    setFailed(false)
    setOn(next)
    try {
      await setReminderOn(next)
    } catch (e) {
      logFailure('practice-reminder', e)
      setOn(!next)
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div data-testid="account-reminder">
      <Toggle label={t('reminder.toggle')} checked={on} onChange={v => void change(v)} testId="account-reminder-toggle" />
      <p className="mt-1 text-xs text-content/50">
        {t('reminder.hint')}{email ? ` ${t('reminder.to', { email })}` : ''}
      </p>
      {failed && <p role="alert" className="mt-1 text-sm text-error">{t('reminder.failed')}</p>}
    </div>
  )
}
