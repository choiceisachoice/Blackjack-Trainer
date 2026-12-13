import { achievementEngine } from '../achievements/achievement-engine'
import { levelSystem } from '../level-system'
import { dailyChallengeEngine } from '../challenges/daily-challenge'
import { weeklyChallengeEngine } from '../challenges/weekly-challenge'
import { forgetHistory } from '../../store/stats-store'
import { useAchievementStore } from '../../store/achievement-store'
import { useLevelStore } from '../../store/level-store'
import { useBankrollTrackerStore } from '../../store/bankroll-tracker-store'
import { useCasinoSessionTrackerStore } from '../../store/casino-session-tracker-store'
import { useChallengeStore } from '../../store/challenge-store'
import { useWeeklyChallengeStore } from '../../store/weekly-challenge-store'
import { useEntitlementStore } from '../../store/entitlement-store'
import { useCasinoTrialStore } from '../../store/casino-trial-store'
import { resetPendingSessions } from './pending-sessions'

/** Every app-owned localStorage key starts with this. */
const APP_PREFIX = 'bjt_'

/**
 * Keys that describe the *device*, not the *person*. These survive a wipe so a
 * user isn't thrown back to light mode with the sound on after signing out.
 *
 * The language is one of them, and was not: `bjt_locale` matched the prefix
 * and fell to the wipe, so signing out flipped the interface back to whatever
 * the browser reports — a German reader on an English-locale browser landed on
 * an English sign-in screen every time. Nothing about the choice belongs to an
 * account; it belongs to whoever reads this screen.
 */
const DEVICE_PREF_KEYS = new Set([
  'bjt_sound_settings',
  'bjt_dealing_speed',
  'bjt_ambient_volume',
  'bjt_locale',
  // The answer to the cookie question: asked once per device, not once per
  // sign-in. Wiping it would put the banner back in front of everyone who
  // signs out.
  'bjt_cookie_consent',
])

// The owner record lives in a leaf module so the storage facade can read it
// without importing this file (which imports every store).
export { LOCAL_OWNER_KEY, getLocalOwner, setLocalOwner } from './local-owner'

/**
 * Wipe every trace of the current user's progress from this device: the
 * `bjt_*` localStorage keys (except device preferences), the in-memory engine
 * singletons, and the Zustand stores that mirror them.
 *
 * This is a **security boundary**, not a convenience. Without it, the sync layer
 * would treat the previous user's local data as belonging to whoever signs in
 * next and push their training history, achievements, level and real-money
 * bankroll log into a foreign cloud account.
 *
 * It never touches the cloud — signing back in re-hydrates everything.
 */
export function clearLocalAppData(): void {
  // 1. localStorage — drop all app keys except device preferences.
  try {
    const doomed: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith(APP_PREFIX) && !DEVICE_PREF_KEYS.has(key)) {
        doomed.push(key)
      }
    }
    doomed.forEach(key => localStorage.removeItem(key))
  } catch { /* ignore */ }
  // The list of sessions awaiting upload went with the keys above; tell its
  // subscribers, or the offline notice would keep announcing an upload for
  // sessions that no longer exist on this device.
  resetPendingSessions()

  // 2. In-memory singletons — they cached the old user's data at construction.
  achievementEngine.reloadFromStorage()
  levelSystem.reload()
  dailyChallengeEngine.reloadFromStorage()
  weeklyChallengeEngine.reloadFromStorage()

  // 3. Zustand stores mirroring the above. Note: we deliberately do NOT call
  //    stats-store.resetAllStats() or achievement-store.resetAchievements() —
  //    those clear the *cloud* too, which would delete the signed-out user's data.
  //    `loaded` goes back too: the next account's history has not been read yet,
  //    and the plan would otherwise be drawn for a stranger first (`PlanGate`).
  forgetHistory()
  useAchievementStore.setState({ unlockedIds: [], newlyUnlocked: [], totalUnlocked: 0 })
  useLevelStore.getState().refresh()
  useBankrollTrackerStore.setState({ sessions: [], startingBankroll: 0 })
  useCasinoSessionTrackerStore.getState().reset()
  useChallengeStore.getState().refresh()
  useWeeklyChallengeStore.getState().refresh()
  useEntitlementStore.getState().reset()
  // The trial count went with the keys: it is unknown again until the next
  // account's merge lands, and nothing is offered meanwhile.
  useCasinoTrialStore.getState().refresh()
}
