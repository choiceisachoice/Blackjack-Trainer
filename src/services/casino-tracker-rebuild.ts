import type { TrainingSessionResult } from './stats-types'
import type { TrackedCasinoSession } from '../store/casino-session-tracker-store'

/**
 * Rebuild the Casino Session Tracker from sessions that came back from the cloud.
 *
 * ## Why this exists
 *
 * Four things sync: `training_sessions`, `user_achievements`, `bankroll_sessions`
 * and `profiles`. The Casino Session Tracker was not among them — it lived only
 * in `localStorage` under `bjt_casino_session_tracker`, and `clearLocalAppData`
 * wipes every `bjt_*` key on sign-out. That wipe is a **security boundary** and
 * has to stay: without it the next person to sign in on this machine inherits
 * the previous one's data. But everything else it wipes comes back from the
 * cloud, and this did not. Signing out destroyed a log of real-money bankroll
 * figures, silently and for good.
 *
 * The honest fix would be a fifth synced table, which is a schema change on a
 * production database. It turns out not to be needed: `training_sessions.details`
 * is `jsonb`, so the three figures the tracker needs and the session record did
 * not carry — the opening and closing bankroll, and the table configuration —
 * cost nothing but three optional fields. Everything else the tracker shows is
 * already in the synced row.
 *
 * ## What cannot be rebuilt
 *
 * Sessions recorded before those fields existed have no bankroll figures, and
 * this **skips** them rather than filling in zeros. A tracker chart is a money
 * chart; a fabricated starting balance would be worse than a shorter history,
 * because it would look exactly as authoritative as a real one.
 */

/** A synced session that carries everything the tracker needs. */
function isRebuildable(
  result: TrainingSessionResult
): result is TrainingSessionResult & {
  details: Extract<TrainingSessionResult['details'], { type: 'casinoSession' }> & {
    startingBankroll: number
    finalBankroll: number
  }
} {
  const d = result.details
  return (
    d?.type === 'casinoSession' &&
    typeof d.startingBankroll === 'number' &&
    typeof d.finalBankroll === 'number'
  )
}

/** `YYYY-MM-DD` in local time, the format the tracker groups by. */
function localDateKey(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * Tracker rows for every casino session in `results` that carries bankroll data.
 *
 * Pure, and sorted oldest first so the bankroll curve reads left to right.
 *
 * @param results - Session results, typically straight from the cloud
 * @param hidden - Ids the learner deleted from the Table history (`mergeHiddenIds`); never rebuilt
 */
export function rebuildTrackedSessions(
  results: readonly TrainingSessionResult[],
  hidden: readonly string[] = []
): TrackedCasinoSession[] {
  const hide = new Set(hidden)
  return results
    .filter(isRebuildable)
    .filter(r => !hide.has(r.id))
    .map(r => ({
      id: r.id,
      date: localDateKey(r.timestamp),
      timestamp: Date.parse(r.timestamp),
      handsPlayed: r.details.handsPlayed,
      duration: r.durationSeconds,
      startingBankroll: r.details.startingBankroll,
      finalBankroll: r.details.finalBankroll,
      profit: r.details.netProfit,
      betAccuracy: r.details.betAccuracy,
      playAccuracy: r.details.playAccuracy,
      countAccuracy: r.details.countAccuracy,
      overallScore: r.details.overallScore,
      grade: r.details.grade,
      numBots: r.details.numBots,
      config: r.details.tableConfig ?? { numDecks: 6, minBet: 0, blackjackPays: 1.5 },
    }))
    .sort((a, b) => a.timestamp - b.timestamp)
}

/**
 * Merge rebuilt rows into whatever is already tracked locally, by id.
 *
 * Local wins on a conflict, the same rule the bankroll sync uses: an edit made
 * on this device is the newer fact, and the rebuilt row is only a reconstruction
 * of what the cloud saw.
 *
 * @param local - Rows currently in the tracker
 * @param rebuilt - Rows derived from cloud sessions
 */
export function mergeTrackedSessions(
  local: readonly TrackedCasinoSession[],
  rebuilt: readonly TrackedCasinoSession[],
  hidden: readonly string[] = []
): TrackedCasinoSession[] {
  const hide = new Set(hidden)
  const byId = new Map<string, TrackedCasinoSession>()
  for (const s of rebuilt) byId.set(s.id, s)
  for (const s of local) byId.set(s.id, s)
  return [...byId.values()]
    .filter(s => !hide.has(s.id))
    .sort((a, b) => a.timestamp - b.timestamp)
}

/*
  ## Deleting an entry from the Table history

  The tracker is rebuilt from `training_sessions` at every sign-in, so a delete
  that only removed the local row came back after the next sign-in, and on
  every other device at once. What a delete means here is "do not show this
  table in my log" — it hides the entry, it does not delete the training
  session. That session stays in the history and keeps counting for the
  statistics, the XP and the plan: removing a line from a money log must not
  take progress away, nor hand it out again when it is re-earned.

  The hidden ids travel in `profiles.settings.table_history_hidden` (no
  migration) and merge as a union, like the paid stages: hidden on either
  device is hidden. Ids are never reused (`crypto.randomUUID()` or `cs-<ms>`),
  so a stale one costs only its bytes, and the list is capped at
  `MAX_HIDDEN_IDS`; past the cap the oldest hide is dropped, which would let
  that one entry reappear — at two thousand deletes, an accepted cost against
  a settings value read and written on every profile push. Ids whose session
  has left the history are not pruned: the sign-in path cannot tell a complete
  history read from the device-copy fallback, and pruning against a partial
  one would bring hidden entries back.
*/

/** At most this many hidden Table history ids are kept (about 80 kB of jsonb at worst). */
export const MAX_HIDDEN_IDS = 2000

/**
 * The union of two hidden-id lists, oldest first, bounded to `MAX_HIDDEN_IDS`.
 *
 * Accepts `unknown` entries because one side usually comes straight out of the
 * `settings` jsonb: anything that is not a non-empty string is dropped. When
 * over the cap, the oldest ids (the front of `a`) go first.
 *
 * @param a - One device's (or the cloud's) list, oldest first
 * @param b - The other list; ids not already in `a` are appended in order
 */
export function mergeHiddenIds(a: readonly unknown[], b: readonly unknown[]): string[] {
  const out = new Set<string>()
  for (const id of [...a, ...b]) {
    if (typeof id === 'string' && id.length > 0) out.add(id)
  }
  const all = [...out]
  return all.length > MAX_HIDDEN_IDS ? all.slice(all.length - MAX_HIDDEN_IDS) : all
}

