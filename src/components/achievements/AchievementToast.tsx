import { useEffect, useRef, useState } from 'react'
import { AwardMedal } from './AwardMedal'
import { useTranslation } from 'react-i18next'
import { achievementName, achievementDescription } from '../../services/achievements/achievement-list'
import { useAchievementStore } from '../../store/achievement-store'
import { useLevelStore } from '../../store/level-store'
import { soundEngine } from '../../services/sound-engine'
import { AWARD_METAL } from './award-metal'
import { TOAST_EXIT_MS } from '../navigation/XpToast'

/** Auto-dismiss delay in milliseconds. */
const DISMISS_DELAY = 4000

/**
 * Global toast notification for newly unlocked achievements.
 *
 * Drops into place and leaves upward exactly as the XP toast beside it does
 * (`.drop-in` / `.drop-out`), auto-dismisses after four seconds, queues
 * multiples, and plays the streak sound on each. It wears the same frame as
 * that toast too — one pixel of border on the surface, a soft glow — tinted
 * with the tier's metal from `award-metal.ts`, the one the medal is drawn in.
 * It used to have a 2px border in literal #FFD700 / #C0C0C0 and end in an OS
 * emoji medal repeating the tier the drawn medal already shows. Positioning belongs to
 * the shared toast layer (`ToastLayer`, under the header) — this used to place
 * itself on exactly the same coordinates as `XpToast`, and the two fire on the
 * same event.
 *
 * ## Why it waits for the level-up popup
 *
 * That popup covers the screen at `z-[9999]`, and the three announcements
 * arrive together: a session ends, pays XP, unlocks an award, and sometimes
 * takes the player up a level. The toast used to run its whole four seconds
 * behind the overlay and be gone by the time it was closed — an unlocked
 * achievement announced to nobody, and the queue drained with it.
 *
 * `XpToast` already held back for the same reason. Now both do, so the popup
 * owns that moment and the toasts get theirs afterwards.
 */
export function AchievementToast() {
  const { t } = useTranslation()
  const newlyUnlocked = useAchievementStore(s => s.newlyUnlocked)
  const dismissNewAchievement = useAchievementStore(s => s.dismissNewAchievement)
  const levelUpOpen = useLevelStore(s => s.showLevelUp)
  // The round summary names the awards the round unlocked: no toast over it.
  const inPlace = useAchievementStore(s => s.unlocksInPlace)
  /** The award that is on its way out; keyed on the id so the next one in the queue arrives fresh. */
  const [leavingId, setLeavingId] = useState<string | null>(null)
  /** The post-exit-animation dismissal timer, tracked so it can be cancelled. */
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Nothing is current while the popup has the screen, so the timers below
  // never start and the queue is still intact when it closes.
  const current = levelUpOpen || inPlace ? null : (newlyUnlocked[0] ?? null)

  // Animate in when a new achievement appears
  useEffect(() => {
    if (!current) return

    // Play sound
    soundEngine.streak()

    // Auto-dismiss
    const dismissTimer = setTimeout(() => {
      setLeavingId(current.id)
      // Wait for exit animation before removing from queue
      exitTimerRef.current = setTimeout(() => dismissNewAchievement(), TOAST_EXIT_MS)
    }, DISMISS_DELAY)

    return () => {
      clearTimeout(dismissTimer)
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current)
    }
  }, [current, dismissNewAchievement])

  if (!current) return null

  const metal = AWARD_METAL[current.tier].base

  return (
    <div
      // Keyed, so the next award of a queue replays the entrance.
      key={current.id}
      data-testid="achievement-toast"
      onClick={() => {
        setLeavingId(current.id)
        if (exitTimerRef.current) clearTimeout(exitTimerRef.current)
        exitTimerRef.current = setTimeout(() => dismissNewAchievement(), TOAST_EXIT_MS)
      }}
      className={`
        ${leavingId === current.id ? 'drop-out' : 'drop-in'}
        pointer-events-auto
        flex items-center gap-3.5 pl-3.5 pr-4 py-3 rounded-xl
        border bg-surface/95 backdrop-blur-sm
        cursor-pointer select-none
      `}
      style={{
        borderColor: `color-mix(in srgb, ${metal} 45%, transparent)`,
        boxShadow: `0 14px 40px -16px ${metal}`,
      }}
    >
      {/* Icon */}
      <AwardMedal icon={current.icon} tier={current.tier} size={48} />

      {/* Text */}
      <div className="flex-1 min-w-0">
        {/* `text-gold`, not a literal #FFD700: the token darkens to #a8801f in
            light mode, which is what keeps this readable on a light card. The
            tier metal of the frame is deliberately literal — bronze is bronze
            in both themes. */}
        <p className="text-xs font-semibold text-gold uppercase tracking-wider">
          {t('awards.unlockedBang')}
        </p>
        <p className="text-base font-bold text-content truncate">{achievementName(current, t)}</p>
        {/* Two lines rather than one cut short: on a phone the toast is the
            screen's width, and "90 %+ accuracy in Flashcards" lost its end. */}
        <p className="text-xs text-content/60 line-clamp-2">{achievementDescription(current, t)}</p>
      </div>
    </div>
  )
}
