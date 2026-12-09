import type { CasinoSessionConfig } from '../engine/casino-session/types'
import { parseConfig } from '../engine/casino-session/session-snapshot'

/**
 * The casino table's setup screen remembers what the player chose last.
 *
 * It did not: every visit opened on the defaults — counting, a count check
 * every five hands, the review after every hand. Someone who had switched the
 * review off met it again at the next table and reasonably concluded the
 * switch did nothing (Darius, 9 Dec 2026).
 *
 * Under a `bjt_` key, so the sign-out wipe takes it with the rest of the
 * account. The trial table is never remembered — it is a fixed table, not a
 * choice — and neither is the counting system, which is the app's own setting.
 */

/** localStorage key of the last setup. Under `bjt_`: wiped on sign-out. */
export const CASINO_SETUP_KEY = 'bjt_casino_setup'

/**
 * Keep the setup a session was started with.
 *
 * @param config - The table as it was started
 */
export function saveCasinoSetup(config: CasinoSessionConfig): void {
  if (config.trial) return
  try {
    localStorage.setItem(CASINO_SETUP_KEY, JSON.stringify(config))
  } catch {
    // Storage full or blocked: the next visit opens on the defaults, as before.
  }
}

/**
 * The last setup, laid over the defaults, with the app's counting system.
 *
 * @param defaults - What the screen opens on when nothing was kept
 * @returns The kept setup, or the defaults when there is none or it is unreadable
 */
export function loadCasinoSetup(defaults: CasinoSessionConfig): CasinoSessionConfig {
  try {
    const raw = localStorage.getItem(CASINO_SETUP_KEY)
    if (!raw) return defaults
    const kept = parseConfig({ ...defaults, ...JSON.parse(raw), countingSystem: defaults.countingSystem })
    return kept && !kept.trial ? kept : defaults
  } catch {
    return defaults
  }
}
