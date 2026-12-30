import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAchievementStore } from '../../store/achievement-store'
import { useStatsStore } from '../../store/stats-store'
import { useLevelStore } from '../../store/level-store'
import { achievementEngine } from '../../services/achievements/achievement-engine'
import { ALL_ACHIEVEMENTS, achievementName, achievementDescription } from '../../services/achievements/achievement-list'
import { LEVELS } from '../../services/level-system'
import type { Achievement, AchievementCategory, AchievementTier } from '../../services/achievements/achievement-types'
import { ProgressBar, EmptyState } from '../common/ui'
import { LevelMedal } from '../common/LevelMedal'
import { medalProgress } from './medal-progress'
import { wholeRungs, reachedLength, ROADMAP_FADE } from './roadmap-window'
import { AwardMedal } from './AwardMedal'
import { AwardDetail } from './AwardDetail'
import { ModalPresence } from '../common/ModalPresence'
import {
  BadgeCheck, Calculator, CalendarDays, CircleCheck, ClipboardList, Coins, Dices, Flame, Hash, Landmark,
  Lock, Spade, Star, Target, Trophy, Zap, type LucideIcon,
} from 'lucide-react'

/** Filter options for the collection. */
type FilterMode = 'all' | 'unlocked' | 'locked'

/** Category display config. */
// Only the icons live here now; every label is `awards.cat.<category>`.
/** Category marks: line icons in gold, like the medals, not emoji. */
const CATEGORY_ICON: Record<AchievementCategory, LucideIcon> = {
  getting_started:  Dices,
  dedication:       Flame,
  mastery:          CircleCheck,
  speed:            Zap,
  counting:         Hash,
  deviations:       ClipboardList,
  simulation:       Landmark,
  casino_session:   Spade,
  challenges:       CalendarDays,
  level_system:     Star,
  milestones:       Target,
  extreme:          BadgeCheck,
  counting_mastery: Calculator,
  bankrollTracker:  Coins,
}

/** A category's mark, in gold. */
function CategoryIcon({ cat }: { cat: AchievementCategory }) {
  const Icon = CATEGORY_ICON[cat]
  return <Icon size={18} aria-hidden className="text-gold shrink-0" />
}

const CATEGORY_ORDER: AchievementCategory[] = [
  'getting_started', 'dedication', 'mastery', 'speed',
  'counting', 'deviations', 'simulation', 'casino_session',
  'challenges', 'level_system', 'milestones', 'extreme', 'counting_mastery',
  'bankrollTracker',
]

/**
 * Metallic tier colours, as authored for the dark theme.
 *
 * They used to be labelled "theme-independent", which is the same assumption
 * that left `--color-success` unreadable on white: a colour that gleams on
 * near-black is not the same colour on paper, it is barely a colour at all.
 * Measured in the browser before this changed — diamond as text on the light
 * surface read **1.24:1** and gold's "95% complete" label 1.44:1.
 *
 * Read them through `tierInk` rather than directly.
 */
const TIER_HEX: Record<AchievementTier, string> = {
  bronze: '#cd7f32',
  silver: '#c9c9c9',
  gold: '#ffd23f',
  diamond: '#9fe9ff',
}

/**
 * Format a timestamp to a readable date, in the reader's language.
 *
 * The locale used to be pinned to `en-US`, so a German reader was shown
 * "Aug 11, 2026" on a page that was otherwise entirely in German.
 */
function formatDate(ts: number, locale: string): string {
  return new Date(ts).toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric' })
}

/** A circular progress ring (SVG). Optionally renders centered content. */
function ProgressRing({ percent, size, color, track = 'var(--color-contrast)', width = 4, children }: {
  percent: number
  size: number
  color: string
  track?: string
  width?: number
  children?: React.ReactNode
}) {
  const r = size / 2 - width
  const c = 2 * Math.PI * r
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeOpacity={0.12} strokeWidth={width} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={width}
          strokeLinecap="round" strokeDasharray={`${(c * Math.max(0, Math.min(100, percent))) / 100} ${c}`}
        />
      </svg>
      {children != null && <span className="absolute inset-0 grid place-items-center">{children}</span>}
    </div>
  )
}

/**
 * Achievements gallery (2.0) — a single scroll that leads with identity and
 * momentum, then the full collection:
 *   1. Rank hero — level badge, title, XP progress, headline counts.
 *   2. Next up — the locked awards closest to unlocking (progress rings).
 *   3. Level roadmap — the 25-level journey with the current position.
 *   4. Collection — every achievement as a medal, grouped by category, filterable.
 *
 * All figures come from real stores (level/XP, stats, unlock state).
 */
export function AchievementsPage() {
  const { t, i18n } = useTranslation()
  const unlockedIds = useAchievementStore(s => s.unlockedIds)
  const totalUnlocked = useAchievementStore(s => s.totalUnlocked)
  const sessions = useStatsStore(s => s.sessions)
  const lifetimeStats = useStatsStore(s => s.lifetimeStats)
  const loadStats = useStatsStore(s => s.loadStats)
  const getTrainingStreak = useStatsStore(s => s.getTrainingStreak)
  // Through the palette: the ladder's colours are authored for the dark
  // theme, where pale reads as brilliant. On the light surface the elite
  // tier fell to about 1.1:1 — see `services/level-palette.ts`.
  const level = useLevelStore(s => s.level)
  const levelProgress = useLevelStore(s => s.progress)
  const refreshLevel = useLevelStore(s => s.refresh)

  const [filter, setFilter] = useState<FilterMode>('all')
  // The award shown large, opened by a tap or a click.
  const [openId, setOpenId] = useState<string | null>(null)

  useEffect(() => {
    void loadStats()
    refreshLevel()
  }, [loadStats, refreshLevel])

  const dayStreak = getTrainingStreak()
  const stats = lifetimeStats ?? {
    totalSessions: 0, totalQuestions: 0, totalCorrect: 0, totalPracticeSeconds: 0,
    overallAccuracy: 0, bestStreak: 0, byMode: {}, dailyStats: [],
  }

  const unlockedMap = useMemo(
    () => new Map(achievementEngine.getUnlocked().map(u => [u.achievementId, u.unlockedAt])),
    // getUnlocked reads the same store slice; recompute when unlock state changes
    [unlockedIds], // eslint-disable-line react-hooks/exhaustive-deps
  )

  const total = ALL_ACHIEVEMENTS.length
  const opened = ALL_ACHIEVEMENTS.find(a => a.id === openId)
  const diamondUnlocked = ALL_ACHIEVEMENTS.filter(a => a.tier === 'diamond' && unlockedIds.includes(a.id)).length
  const overallPercent = total > 0 ? Math.round((totalUnlocked / total) * 100) : 0

  // Progress for every locked achievement (used by Next Up + medal tooltips).
  const progressOf = (a: Achievement) => achievementEngine.getProgress(a, stats, dayStreak, sessions)

  const closest = useMemo(() => {
    return ALL_ACHIEVEMENTS
      .filter(a => !unlockedIds.includes(a.id))
      .map(a => ({ a, p: Math.round(progressOf(a)) }))
      .filter(x => x.p > 0 && x.p < 100)
      .sort((x, y) => y.p - x.p)
      .slice(0, 4)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlockedIds, sessions, lifetimeStats, dayStreak])

  const nextKey = LEVELS.find(l => l.level === level.level + 1)?.titleKey

  // Filtered + grouped collection.
  const filtered = ALL_ACHIEVEMENTS.filter(a => {
    if (filter === 'unlocked') return unlockedIds.includes(a.id)
    if (filter === 'locked') return !unlockedIds.includes(a.id)
    return true
  })
  const grouped = CATEGORY_ORDER
    .map(cat => ({ cat, items: filtered.filter(a => a.category === cat) }))
    .filter(g => g.items.length > 0)

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-6" data-testid="achievements-page">
      <div className="max-w-[1140px] mx-auto space-y-6">

        {/* Header */}
        <div>
          <div className="text-[0.75rem] font-semibold tracking-[0.22em] uppercase text-content/50 flex items-center gap-2 mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-gold" style={{ boxShadow: '0 0 10px var(--color-gold)' }} />
            {t('awards.yourTrophies')}
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-gold-gradient leading-[1.15] pb-0.5">{t('awards.title')}</h1>
          <p className="text-sm text-content/50" data-testid="unlock-count">{t('awards.unlockCount', { n: totalUnlocked, total })}</p>
        </div>

        {/* 1 — Rank hero */}
        <section className="surface relative overflow-hidden p-5 md:p-6 flex flex-wrap items-center gap-5 md:gap-7">
          <div className="absolute inset-0 pointer-events-none"
            style={{ background: `radial-gradient(45% 120% at 12% 50%, ${level.glowColor}, transparent 70%)` }} />
          <ProgressRing percent={levelProgress.required === 0 ? 100 : levelProgress.percent} size={132} width={5} color={level.color}>
            <span className="sr-only">{t('awards.level')} {level.level}</span>
            <LevelMedal level={level.level} size={92} />
          </ProgressRing>
          <div className="relative flex-1 min-w-[220px]">
            <div className="text-xl md:text-2xl font-extrabold tracking-tight" style={{ color: level.color }} data-testid="rank-title">{t(level.titleKey)}</div>
            <div className="text-sm text-content/50 mt-0.5">
              {nextKey
                ? t('levels.tierNext', { tier: t(`levels.tier.${level.tier}`), name: t(nextKey) })
                : t('levels.tierMax', { tier: t(`levels.tier.${level.tier}`) })}
            </div>
            <ProgressBar
              className="mt-3"
              height={10}
              value={levelProgress.required === 0 ? 100 : levelProgress.percent}
              fill={`linear-gradient(90deg, ${level.color}, var(--color-gold-bright))`}
              label={t('awards.levelProgress', { defaultValue: 'Level' })}
            />
            <div className="flex justify-between text-[0.75rem] text-content/40 mt-1.5">
              <span>{t('awards.xpAmount', { xp: levelProgress.current.toLocaleString(i18n.language) })}</span>
              {/* `awards.maxLevel` already existed; this line carried its own
                  English copy of it right next to the translated one. */}
              <span>{levelProgress.required === 0 ? t('awards.maxLevel') : t('awards.xpToNext', { xp: (levelProgress.required - levelProgress.current).toLocaleString(i18n.language), n: level.level + 1 })}</span>
            </div>
          </div>
          <div className="relative flex gap-6 md:gap-7">
            <HeroStat value={totalUnlocked} label={t('awards.unlocked')} color="var(--color-gold-bright)" />
            <HeroStat value={total - totalUnlocked} label={t('awards.locked')} />
            <HeroStat value={diamondUnlocked} label={t('awards.diamond')} color={TIER_HEX.diamond} />
          </div>
        </section>

        {/* 2 — Next up */}
        {closest.length > 0 && (
          <section>
            <SectionTitle>{t('awards.closest')}</SectionTitle>
            <div className="grid gap-3.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))' }}>
              {closest.map(({ a, p }) => (
                <button key={a.id} type="button" onClick={() => setOpenId(a.id)} aria-haspopup="dialog"
                  className="flex items-center gap-3.5 p-4 rounded-2xl border border-contrast/15 bg-surface text-left cursor-pointer transition-colors hover:border-gold/40"
                  data-testid={`next-up-${a.id}`}>
                  <ProgressRing percent={p} size={56} color={TIER_HEX[a.tier]}>
                    <AwardMedal icon={a.icon} tier={a.tier} size={42} />
                  </ProgressRing>
                  <div className="min-w-0 flex-1">
                    {/* May take a second line: "Abweichungs-Virtuose" needed
                        172px of a 165px box and was cut to "Abweichungs-Virtu…"
                        beside a free line. */}
                    <div className="font-semibold text-sm leading-snug break-words hyphens-auto text-content">{achievementName(a, t)}</div>
                    <div className="text-[11.5px] text-content/40 leading-snug mt-0.5">{achievementDescription(a, t)}</div>
                    <div className="text-[0.75rem] font-semibold mt-1" style={{ color: TIER_HEX[a.tier] }}>{t('awards.percentComplete', { pct: p })}</div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 3 — Level roadmap */}
        <section>
          <SectionTitle>{t('awards.yourClimb', { n: level.level, total: LEVELS.length })}</SectionTitle>
          <LevelRoadmap currentLevel={level.level} />
        </section>

        {/* 4 — Collection */}
        <section>
          <div className="flex items-center justify-between flex-wrap gap-3 mb-1">
            <SectionTitle className="mb-0">{t('awards.collection')}</SectionTitle>
            <div className="flex items-center gap-3">
              <span className="text-xs text-content/40">{t('awards.percentComplete', { pct: overallPercent })}</span>
              <div className="flex gap-2">
                {(['all', 'unlocked', 'locked'] as FilterMode[]).map(f => (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    data-testid={`filter-${f}`}
                    // 30px to the eye, 42px to the finger.
                    className={`relative after:absolute after:inset-x-0 after:-inset-y-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer
                      ${filter === f ? 'bg-gold/20 text-gold border border-gold/40' : 'bg-contrast/5 text-content/50 border border-contrast/10 hover:text-content/70'}`}
                  >
                    {t(`awards.${f === 'all' ? 'all' : f === 'unlocked' ? 'unlocked' : 'locked'}`)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {grouped.map(({ cat, items }) => {
            const catTotal = ALL_ACHIEVEMENTS.filter(a => a.category === cat).length
            const catDone = ALL_ACHIEVEMENTS.filter(a => a.category === cat && unlockedIds.includes(a.id)).length
            return (
              <div key={cat} className="mt-6">
                <div className="flex items-center gap-2.5 mb-3">
                  <CategoryIcon cat={cat} />
                  <span className="text-sm font-semibold text-content">{t(`awards.cat.${cat}`)}</span>
                  <ProgressBar
                    value={catDone}
                    max={catTotal}
                    height={4}
                    className="flex-1 max-w-[160px]"
                    label={t(`awards.cat.${cat}`)}
                  />
                  <span className="text-[0.75rem] text-content/40">{catDone}/{catTotal}</span>
                </div>
                <div className="grid gap-2.5 items-stretch" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))' }}>
                  {items.map(a => (
                    <Medal
                      key={a.id}
                      achievement={a}
                      unlocked={unlockedIds.includes(a.id)}
                      unlockedAt={unlockedMap.get(a.id)}
                      progress={progressOf(a)}
                      onOpen={() => setOpenId(a.id)}
                    />
                  ))}
                </div>
              </div>
            )
          })}

          {filtered.length === 0 && (
            <EmptyState
              icon={filter === 'unlocked' ? Lock : Trophy}
              title={filter === 'unlocked' ? t('awards.noneUnlocked') : t('awards.allUnlocked')}
            />
          )}
        </section>
      </div>
      <ModalPresence open={opened !== undefined}>
        {opened && (
          <AwardDetail
            achievement={opened}
            unlocked={unlockedIds.includes(opened.id)}
            date={unlockedMap.has(opened.id) ? formatDate(unlockedMap.get(opened.id)!, i18n.language) : undefined}
            progress={progressOf(opened)}
            color={TIER_HEX[opened.tier]}
            onClose={() => setOpenId(null)}
          />
        )}
      </ModalPresence>
    </div>
  )
}

/** A headline stat in the rank hero. */
function HeroStat({ value, label, color }: { value: number; label: string; color?: string }) {
  return (
    <div className="text-center">
      <div className="text-2xl font-extrabold tracking-tight" style={color ? { color } : undefined}>{value}</div>
      <div className="text-[0.6875rem] tracking-[0.1em] uppercase text-content/40">{label}</div>
    </div>
  )
}

/** Small uppercase section heading. */
function SectionTitle({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <h2 className={`text-xs font-bold tracking-[0.1em] uppercase text-content/50 mb-3 ${className}`}>{children}</h2>
}

/** The 25-level journey as a horizontally scrollable track, scrolled to current. */
function LevelRoadmap({ currentLevel }: { currentLevel: number }) {
  const { t } = useTranslation()
  const scrollRef = useRef<HTMLDivElement>(null)
  const currentRef = useRef<HTMLDivElement>(null)
  const [whole, setWhole] = useState<[number, number]>([0, LEVELS.length - 1])

  useEffect(() => {
    const box = scrollRef.current
    if (!box) return
    // Bring the current level into view horizontally without scrolling the page.
    const cur = currentRef.current
    if (cur) box.scrollLeft = Math.max(0, cur.offsetLeft - box.clientWidth / 2 + cur.clientWidth / 2)
    let frame = 0
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        // jsdom has no layout: a zero width means "unknown", so show every name.
        if (box.clientWidth === 0) return
        const next = wholeRungs(box.scrollLeft, box.clientWidth, LEVELS.length)
        setWhole(prev => (prev[0] === next[0] && prev[1] === next[1] ? prev : next))
      })
    }
    measure()
    box.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      cancelAnimationFrame(frame)
      box.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [currentLevel])

  return (
    // Twenty-five levels do not fit, so the strip opens on the current one —
    // mid-scroll, with a name cut in half at the left edge ("artenfan") and
    // nothing to say there was more. Both edges fade out now, which is what
    // says "this continues", and the row is padded by the width of the fade so
    // the first and the last level can still be scrolled clear of it.
    <div className="surface py-5">
      <div
        className="overflow-x-auto overflow-y-hidden"
        ref={scrollRef}
        data-testid="level-roadmap"
        // Twenty-five levels always overflow; the arrow keys scroll a focused box.
        tabIndex={0}
        style={{
          maskImage: `linear-gradient(90deg, transparent, #000 ${ROADMAP_FADE}px, #000 calc(100% - ${ROADMAP_FADE}px), transparent)`,
          WebkitMaskImage: `linear-gradient(90deg, transparent, #000 ${ROADMAP_FADE}px, #000 calc(100% - ${ROADMAP_FADE}px), transparent)`,
        }}
      >
      <div className="relative min-w-max px-11 pt-2 pb-1">
        {/* The connecting line: gold as far as the learner has come, grey
            from there. It was one gold-to-grey fade across all 25 levels (a
            colour stop left at 0 %), the same at level 2 and at level 20. */}
        <div className="absolute left-0 right-0 h-[3px] rounded-full"
          data-testid="level-roadmap-line"
          style={{ top: 8 + (ROADMAP_MEDAL * (166 / 160)) / 2 + 3, background: `linear-gradient(90deg, var(--color-gold) 0, var(--color-gold) ${reachedLength(currentLevel)}px, var(--color-line-strong, rgba(255,255,255,.14)) ${reachedLength(currentLevel)}px)` }} />
        <div className="relative flex gap-1">
          {LEVELS.map((l, i) => {
            const done = l.level < currentLevel
            const current = l.level === currentLevel
            return (
              <div key={l.level} ref={current ? currentRef : undefined} className="flex flex-col items-center gap-2.5 w-[92px] shrink-0">
                {/* Every rung shows its medal; the ones not reached yet are
                    drained, and the current one carries a ring in its metal. */}
                <span
                  className="relative z-[1] rounded-full"
                  style={current ? { boxShadow: `0 0 0 3px var(--color-surface), 0 0 0 5px color-mix(in srgb, ${l.color} 70%, transparent)` } : undefined}
                >
                  <LevelMedal level={l.level} size={ROADMAP_MEDAL} locked={!done && !current} />
                </span>
                <div className={`text-[0.6875rem] text-center leading-tight transition-opacity duration-150 ${current ? 'font-bold' : done ? 'text-content/70' : 'text-content/50'}`}
                  style={{ ...(current ? { color: l.color } : {}), opacity: i >= whole[0] && i <= whole[1] ? undefined : 0 }}>
                  {t(l.titleKey)}
                </div>
              </div>
            )
          })}
        </div>
      </div>
      </div>
    </div>
  )
}

/** Rendered width of a medal on the level roadmap. */
const ROADMAP_MEDAL = 52

/** Space kept between the description and the edge of the screen. */
const POPOVER_MARGIN = 8

/**
 * A single achievement rendered as a collectible medal.
 *
 * The medal is a button and its description a popover the medal owns. It
 * used to be a hover tooltip — `whitespace-nowrap`, some 440px of it, laid
 * out invisibly beside every medal: on a phone the page scrolled 190px
 * sideways into nothing, and a tap showed nothing at all, because a finger
 * does not hover. Now a tap or a click opens the award large
 * (`AwardDetail`), the mouse and the keyboard's focus ring still show the
 * description in passing, and it is only in the document while it is shown,
 * wrapped to at most 260px and moved sideways until it sits inside the screen.
 *
 * @param onOpen - Show the award large (a tap, a click, Enter)
 */
function Medal({ achievement, unlocked, unlockedAt, progress, onOpen }: {
  achievement: Achievement
  unlocked: boolean
  unlockedAt?: number
  progress: number
  onOpen: () => void
}) {
  const { t, i18n } = useTranslation()
  const tc = TIER_HEX[achievement.tier]
  const name = achievementName(achievement, t)
  const desc = achievementDescription(achievement, t)
  const title = unlocked
    ? t('awards.unlockedOn', { name, desc, date: unlockedAt ? formatDate(unlockedAt, i18n.language) : '' })
    : t('awards.inProgress', { name, desc, pct: Math.round(progress) })

  // How far along a locked award is, where that can be measured at all.
  const ring = unlocked ? null : medalProgress(achievement, progress)

  const popoverId = useId()
  const popoverRef = useRef<HTMLSpanElement>(null)
  // Passing interest: a mouse over the medal, or the keyboard's focus on it.
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const open = hovered || focused

  // Keep it on the screen. Centred over an 84px medal, a 260px box runs off
  // the side for the first and the last medal of every row on a phone.
  useLayoutEffect(() => {
    const pop = popoverRef.current
    if (!open || !pop) return
    pop.style.setProperty('--shift', '0px')
    const box = pop.getBoundingClientRect()
    const width = document.documentElement.clientWidth
    let shift = 0
    if (box.left < POPOVER_MARGIN) shift = POPOVER_MARGIN - box.left
    else if (box.right > width - POPOVER_MARGIN) shift = width - POPOVER_MARGIN - box.right
    pop.style.setProperty('--shift', `${Math.round(shift)}px`)
  }, [open, title])

  return (
    // `relative` is load-bearing, not styling: the sr-only span and the
    // popover below are absolutely positioned, so without a positioned
    // ancestor they resolve against <html> and their static offset (far down a
    // long list) inflates the document's scroll height — the page then scrolls
    // past its own content into empty space, next to the real scrollbar of the
    // app shell.
    <button
      type="button"
      onClick={() => { setHovered(false); setFocused(false); onOpen() }}
      // A finger also fires the mouse-compatible enter, and never the leave:
      // only a real mouse counts as hovering.
      onPointerEnter={e => { if (e.pointerType === 'mouse') setHovered(true) }}
      onPointerLeave={() => setHovered(false)}
      onFocus={e => {
        // Only the keyboard's focus: a click focuses the button too.
        let viaKeyboard = false
        try { viaKeyboard = e.currentTarget.matches(':focus-visible') } catch { /* selector unknown */ }
        setFocused(viaKeyboard)
      }}
      onBlur={() => setFocused(false)}
      aria-haspopup="dialog"
      aria-describedby={open ? popoverId : undefined}
      className={`relative block w-full h-full text-center cursor-pointer rounded-2xl border px-1.5 pt-3.5 pb-3 transition-colors
        focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold
        ${unlocked ? 'hover:brightness-110' : 'border-contrast/10 bg-contrast/[0.025] hover:bg-contrast/[0.06]'}`}
      // A won award sits on a card tinted in its own metal; one still to win
      // on a plain one, so the eye finds the eighteen among the ninety-nine.
      style={unlocked ? {
        borderColor: `color-mix(in srgb, ${tc} 38%, transparent)`,
        background: `linear-gradient(180deg, color-mix(in srgb, ${tc} 16%, transparent), color-mix(in srgb, ${tc} 4%, transparent) 70%)`,
      } : undefined}
      data-testid={`achievement-card-${achievement.id}`}
    >
      <span className="relative grid w-16 h-16 mx-auto place-items-center">
        <AwardMedal icon={achievement.icon} tier={achievement.tier} unlocked={unlocked} size={64} />
        {/* The medal's own rim, filled as far as the award is earned. No
            number: that stays in the description a tap opens. Decorative for
            a screen reader, which is read the percentage below. */}
        {ring != null && ring > 0 && (
          <svg
            aria-hidden="true"
            data-testid={`medal-ring-${achievement.id}`}
            data-percent={Math.round(ring)}
            className="absolute -inset-1.5 -rotate-90 pointer-events-none"
            viewBox="0 0 56 56"
          >
            <circle cx="28" cy="28" r="27" fill="none" stroke={tc} strokeOpacity="0.16" strokeWidth="1.8" />
            <circle
              cx="28" cy="28" r="27" fill="none" stroke={tc} strokeWidth="2" strokeLinecap="round"
              pathLength={100} strokeDasharray={`${ring} 100`} opacity={0.9}
            />
          </svg>
        )}
      </span>
      <span className={`block text-xs mt-2.5 leading-tight break-words hyphens-auto ${unlocked ? 'font-semibold text-content' : 'text-content/75'}`}>
        {name}
      </span>
      {/* The tier in a word: silver and diamond are close as colours, and a
          locked medal is dimmed on top of it. */}
      <span className="block mt-1 text-[0.6875rem] font-semibold leading-tight" style={{ color: tc, opacity: unlocked ? 1 : 0.8 }} data-testid={`tier-${achievement.id}`}>
        {t(`awards.tier.${achievement.tier}`)}
      </span>
      {unlocked
        ? <span className="sr-only" data-testid={`unlocked-date-${achievement.id}`}>{unlockedAt ? formatDate(unlockedAt, i18n.language) : t('awards.unknownDate')}</span>
        : <span className="sr-only" data-testid={`progress-${achievement.id}`}>{Math.round(progress)}%</span>}
      {open && (
        <span
          ref={popoverRef}
          id={popoverId}
          role="tooltip"
          data-testid={`achievement-popover-${achievement.id}`}
          className="pointer-events-none absolute bottom-full left-1/2 mb-1 z-50 block w-max max-w-[min(80vw,260px)]
            whitespace-normal text-left rounded-lg border px-2.5 py-1.5 text-xs font-medium leading-snug text-content shadow-lg"
          style={{
            transform: 'translateX(calc(-50% + var(--shift, 0px)))',
            backgroundColor: 'var(--color-tooltip-bg)',
            borderColor: 'var(--color-tooltip-border)',
          }}
        >
          {title}
        </span>
      )}
    </button>
  )
}
