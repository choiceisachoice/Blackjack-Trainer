import { requireSupabase, isSupabaseConfigured } from './client'
import { activeLocale } from '../../i18n'

/**
 * The practice reminder — the client half: is it on, and the switch.
 *
 * Off for everybody until they switch it on. The database keeps one row per
 * person who did (migration 20261214120000); the mails themselves go out from
 * the `practice-reminder` Edge Function, once a day.
 */

/** Development only: `'off'` or `'on'` shows the switch without Supabase. */
export const DEV_REMINDER_KEY = 'dev_reminder'

/**
 * The pretend state for looking at the switch locally, or null.
 *
 * Unreachable in production: `import.meta.env.DEV` is the literal `false`
 * there and the branch is removed from the bundle.
 */
function devState(): boolean | null {
  if (!import.meta.env.DEV || isSupabaseConfigured) return null
  const v = localStorage.getItem(DEV_REMINDER_KEY)
  return v === null ? null : v === 'on'
}

/**
 * Whether the signed-in person's reminder is on.
 *
 * @returns null when it cannot be known: no Supabase, no connection, or the
 *   migration not applied yet. The caller then shows no switch at all, rather
 *   than one that might be wrong or could not be moved.
 */
export async function fetchReminderOn(): Promise<boolean | null> {
  const dev = devState()
  if (dev !== null) return dev
  if (!isSupabaseConfigured) return null
  try {
    const { data, error } = await requireSupabase().from('practice_reminders').select('user_id').limit(1)
    if (error) return null
    return (data?.length ?? 0) > 0
  } catch {
    return null
  }
}

/**
 * Switch the signed-in person's reminder. The mails follow the language the
 * app is in at that moment.
 *
 * @throws When the change was not saved
 */
export async function setReminderOn(on: boolean): Promise<void> {
  if (devState() !== null) {
    localStorage.setItem(DEV_REMINDER_KEY, on ? 'on' : 'off')
    return
  }
  const { error } = await requireSupabase().rpc('set_practice_reminder', { p_on: on, p_locale: activeLocale() })
  if (error) throw error
}

/** The token from the mail's link (`/reminder-off#<token>`), or null if it is not one. */
export function reminderTokenFrom(hash: string): string | null {
  const t = hash.replace(/^#/, '')
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(t) ? t : null
}

/**
 * Switch a reminder off with the token from the mail. Needs no sign-in, and
 * works a second time.
 *
 * @throws When the change was not saved
 */
export async function stopReminder(token: string): Promise<void> {
  if (devState() !== null) return
  const { error } = await requireSupabase().rpc('stop_practice_reminder', { p_token: token })
  if (error) throw error
}
