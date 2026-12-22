import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Calculator, Play, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { SIGNUP_LINK } from '../common/signup-link'
import { Button, Segmented } from '../common/ui'
import { preloadCardImages } from '../cards/card-suits'
import { formatTC } from '../strategy-chart/chart-primitives'
import { DrillCard, SpeedFelt, SpeedRunStage } from '../training/SpeedFelt'
import { SpeedCountEntry } from '../training/SpeedCountEntry'
import { SpeedReview } from '../training/SpeedReview'
import { HiLoLegend, SpeedHint, SpeedProgress, SpeedVerdict } from '../training/SpeedPanel'
import { SPEED_OPTIONS, cardTags, hasCount, missHint, parseCount, quickPicks, secondsPerCard } from '../training/speed-drill-model'
import {
  PRACTICE_CARD_COUNTS, PRACTICE_DEFAULT_CARDS, PRACTICE_SAMPLE, dealPracticeRound, gradePracticeAnswer, practiceDraft,
  type PracticeRound,
} from '../../services/count-practice'
import { useAuthStore, isSupabaseConfigured } from '../../store/auth-store'

/** Where the drill is: before a round, cards running, the answer, the review. */
export type PracticePhase = 'ready' | 'drill' | 'input' | 'result'

/*
 * A wide window too low for the answered side column — a 1280 × 720 or
 * 1024 × 768 laptop. From `lg` the page is one screen high and the column
 * scrolls inside itself as a last resort; after a wrong answer it held 535px
 * in 478 and the way into the trainer was cut through its second link, with
 * nothing to say the column scrolls. There the answered screen drops what
 * has been read already (the "free" line over the heading, the paragraph of
 * the card) and keeps the verdict, the hint and the links. Written out where
 * it is used — `lg:[@media(max-height:820px)]:` — because Tailwind only
 * generates classes it can read whole.
 */

/** Scroll an element into view only if part of it is off screen (a phone). */
function revealIfHidden(el: HTMLElement | null): void {
  if (!el || typeof el.scrollIntoView !== 'function' || typeof window === 'undefined') return
  const box = el.getBoundingClientRect()
  if (box.top >= 64 && box.bottom <= window.innerHeight) return
  const calm = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
}

/** Props of {@link CountingPractice}. */
export interface CountingPracticeProps {
  /** The page's heading and intro, placed above the felt on a phone and beside it on a wide screen. */
  header: ReactNode
}

/**
 * The public running-count drill: a short round of cards on the felt, one
 * at a time; the visitor keeps the Hi-Lo count and enters it at the end,
 * then sees the round again with the count under every card.
 *
 * Built from the Speed Drill's own pieces — the felt, the running card and
 * its countdown, the answer pad, the review, the verdict and the pointer —
 * so the free page and the trainer look and grade alike. What it leaves out
 * is everything that belongs to an account: no session, no XP, no personal
 * best, no sound, nothing sent anywhere. The cards and the count come from
 * `services/count-practice`, which deals them from the engine's shoe.
 *
 * Wide screens: the felt on the left at the full height of the screen, the
 * heading, the settings and — once answered — the verdict and the way into
 * the trainer on the right. Phones: one column, the felt on the first screen.
 */
export function CountingPractice({ header }: CountingPracticeProps) {
  const { t, i18n } = useTranslation()
  const status = useAuthStore(s => s.status)
  const signedIn = isSupabaseConfigured && status === 'signedIn'

  const [phase, setPhase] = useState<PracticePhase>('ready')
  const [cardCount, setCardCount] = useState<number>(PRACTICE_DEFAULT_CARDS)
  const [speedMs, setSpeedMs] = useState(1000)
  const [round, setRound] = useState<PracticeRound | null>(null)
  const [index, setIndex] = useState(0)
  const [draft, setDraft] = useState('')
  const [answer, setAnswer] = useState(0)

  const indexRef = useRef(0)
  const startedAt = useRef(0)
  const countdownRef = useRef<HTMLDivElement | null>(null)
  const feltRef = useRef<HTMLElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => { preloadCardImages() }, [])

  const start = useCallback(() => {
    setRound(dealPracticeRound(cardCount))
    setIndex(0)
    setDraft('')
    setPhase('drill')
    // On a phone the felt sits under the heading; bring it whole on screen.
    requestAnimationFrame(() => revealIfHidden(feltRef.current))
  }, [cardCount])

  const stop = useCallback(() => {
    setPhase('ready')
    setRound(null)
  }, [])

  // The deal: one card per `speedMs`, on the interval's own schedule.
  useEffect(() => {
    if (phase !== 'drill' || !round) return
    indexRef.current = 0
    startedAt.current = performance.now()
    const timer = setInterval(() => {
      const prev = indexRef.current
      if (prev >= round.cards.length - 1) {
        clearInterval(timer)
        setPhase('input')
        return
      }
      indexRef.current = prev + 1
      setIndex(prev + 1)
    }, speedMs)
    return () => clearInterval(timer)
  }, [phase, round, speedMs])

  // The countdown under the card, read off the same schedule (see SpeedDrill).
  useEffect(() => {
    if (phase !== 'drill') return
    let raf = 0
    const frame = (now: number) => {
      const left = (startedAt.current + (indexRef.current + 1) * speedMs - now) / speedMs
      if (countdownRef.current) countdownRef.current.style.transform = `scaleX(${left < 0 ? 0 : left > 1 ? 1 : left})`
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [phase, speedMs])

  const submit = useCallback(() => {
    // An empty field is no answer: Enter pressed once too often was graded as 0.
    if (!round || !hasCount(draft)) return
    setAnswer(parseCount(draft))
    setPhase('result')
    requestAnimationFrame(() => revealIfHidden(panelRef.current))
  }, [draft, round])

  // Enter answers, and on the result deals again; Escape stops a running round.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && phase === 'drill') { stop(); return }
      if (e.key !== 'Enter' || e.repeat) return
      if (phase === 'input') {
        e.preventDefault()
        submit()
      } else if (phase === 'result') {
        if (e.target instanceof Element && e.target.closest('button, a')) return
        e.preventDefault()
        start()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, submit, start, stop])

  const answered = phase === 'result' && round !== null
  const grade = answered ? gradePracticeAnswer(answer, round) : null
  const hint = answered
    ? missHint({ runningAfter: round.runningAfter, startCount: round.startCount, answer, tolerance: 0, hiLo: true })
    : null
  const tags = answered ? cardTags(round.runningAfter, round.startCount) : []

  // Phone: heading, felt, panel — answered, the verdict goes above the review.
  // Wide: the felt left over every row, the rest stacked on the right.
  const areas = answered
    ? `[grid-template-areas:'head'_'panel'_'felt'_'cta']`
    : `[grid-template-areas:'head'_'felt'_'panel']`

  return (
    <div
      data-testid="counting-practice"
      data-phase={phase}
      className={`mx-auto w-full max-w-[100rem] px-4 sm:px-6 lg:px-8 grid gap-4 sm:gap-5 ${areas}
        lg:-mt-8 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,min(32rem,34vw))] lg:gap-x-8 lg:gap-y-5
        lg:grid-rows-[auto_minmax(0,1fr)] lg:[grid-template-areas:'felt_head'_'felt_side']
        lg:h-[clamp(24rem,calc(100dvh_-_6rem_-_1px_-_var(--cookie-bar,0px)),54rem)]`}
    >
      {/* Once a round is under way the intro has been read, and on a wide
          screen its lines are worth more to the verdict and the way on. */}
      <div
        className={`[grid-area:head] min-w-0 ${phase === 'ready' ? '' : 'lg:[&_[data-tool-intro]]:hidden'}
          ${answered ? 'lg:[@media(max-height:820px)]:[&_[data-tool-eyebrow]]:hidden' : ''}`}
      >
        {header}
      </div>

      <section
        ref={feltRef}
        className={`[grid-area:felt] min-w-0 min-h-0 scroll-mt-20 -mx-1 sm:mx-0
          ${phase === 'ready' ? '' : 'h-[min(32rem,68svh)]'} lg:h-auto`}
        aria-label={t('tools.practice.title')}
      >
        <SpeedFelt verdict={grade ? grade.correct : null} testId="practice-felt">
          {phase === 'ready' && (
            <ReadyStage cardCount={cardCount} onStart={start} />
          )}
          {phase === 'drill' && round && round.cards[index] && (
            <SpeedRunStage card={round.cards[index]} index={index} countdownRef={countdownRef} />
          )}
          {phase === 'input' && round && (
            <div className="relative flex-1 min-h-0 min-h-[20rem]">
              <SpeedCountEntry
                draft={draft}
                onDraft={text => setDraft(practiceDraft(text))}
                onSubmit={submit}
                picks={quickPicks(round.cards.length, round.startCount)}
              />
            </div>
          )}
          {answered && <SpeedReview cards={round.cards} runningAfter={round.runningAfter} marked={hint?.marked} />}
        </SpeedFelt>
      </section>

      {/* The side column on a wide screen: one flex column under the heading,
          scrolling inside itself if a short window cannot hold it, so the
          felt keeps the screen's height. Below lg it is `display: contents`
          and its parts are placed by area name around the felt. */}
      <div className="contents lg:flex lg:flex-col lg:gap-5 lg:[grid-area:side] lg:min-h-0 lg:overflow-y-auto">
      <div ref={panelRef} className="[grid-area:panel] min-w-0 scroll-mt-20 flex flex-col gap-4" data-testid="practice-panel">
        {phase === 'ready' && (
          <>
            <div className="grid sm:grid-cols-2 lg:grid-cols-1 gap-3 lg:gap-4">
              <div>
                <span className="block text-[0.6875rem] font-semibold tracking-[0.14em] uppercase text-content/50 mb-1.5">{t('training.speed.numberOfCards')}</span>
                <Segmented
                  fluid
                  size="lg"
                  ariaLabel={t('training.speed.numberOfCards')}
                  value={cardCount}
                  onChange={setCardCount}
                  options={PRACTICE_CARD_COUNTS.map(n => ({ label: String(n), value: n }))}
                />
              </div>
              <div>
                <span className="block text-[0.6875rem] font-semibold tracking-[0.14em] uppercase text-content/50 mb-1.5">{t('training.speed.speed')}</span>
                <Segmented
                  fluid
                  size="lg"
                  ariaLabel={t('training.speed.speed')}
                  value={speedMs}
                  onChange={setSpeedMs}
                  options={SPEED_OPTIONS.map(s => ({ label: t(s.labelKey), value: s.ms }))}
                />
              </div>
            </div>
            <p className="-mt-1 text-xs text-content/50" data-testid="practice-speed-help">
              {t('training.speed.speedHelp', { s: secondsPerCard(speedMs, i18n.language) })}
            </p>
            <HiLoLegend className="hidden lg:block" />
          </>
        )}

        {(phase === 'drill' || phase === 'input') && round && (
          <>
            <SpeedProgress index={index} total={round.cards.length} done={phase === 'input'} onStop={phase === 'drill' ? stop : undefined} />
            <HiLoLegend className="hidden lg:block" />
            {phase === 'drill' && (
              <button
                type="button"
                onClick={stop}
                data-testid="practice-stop"
                className="hidden lg:block w-full min-h-10 rounded-xl text-sm text-content/55 hover:text-content border border-contrast/12 hover:border-contrast/25 transition-colors duration-150 cursor-pointer"
              >
                {t('training.speed.stopEsc')}
              </button>
            )}
          </>
        )}

        {answered && grade && hint && (
          <>
            <SpeedVerdict correct={grade.correct} count={round.finalCount} answer={answer} />
            {!grade.correct && (
              <SpeedHint hint={hint} lastCard={round.cards[round.cards.length - 1] ?? null} lastTag={tags[tags.length - 1] ?? 0} />
            )}
            <div className="flex flex-wrap gap-2">
              <Button size="lg" className="flex-1 min-w-[10rem]" onClick={start} data-testid="practice-again" autoFocus>
                <RotateCcw size={17} aria-hidden />
                {t('tools.practice.again')}
              </Button>
              <Button variant="secondary" size="lg" onClick={stop} data-testid="practice-settings" aria-label={t('tools.practice.settings')} title={t('tools.practice.settings')}>
                <SlidersHorizontal size={17} aria-hidden />
              </Button>
            </div>
          </>
        )}
      </div>

      {answered && (
        <aside className="[grid-area:cta] min-w-0 rounded-2xl border border-gold/25 bg-gold/[.05] p-4 lg:p-5 lg:[@media(max-height:820px)]:p-4" data-testid="practice-cta">
          <h2 className="text-base font-bold text-content leading-snug">{t('tools.practice.ctaTitle')}</h2>
          <p className="mt-1.5 text-sm text-content/65 leading-relaxed lg:[@media(max-height:820px)]:hidden" data-testid="practice-cta-body">{t('tools.practice.ctaBody')}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link
              to={signedIn ? '/app' : SIGNUP_LINK}
              data-testid="practice-signup"
              className="inline-flex items-center justify-center min-h-11 rounded-xl px-5 font-semibold bg-gradient-to-b from-gold-bright to-gold text-on-gold"
            >
              {signedIn ? t('tools.practice.ctaApp') : t('tools.practice.ctaButton')}
            </Link>
            <Link to="/true-count-calculator" className="inline-flex items-center gap-1.5 min-h-10 text-sm font-semibold text-gold hover:text-gold-bright" data-testid="practice-to-calculator">
              <Calculator size={15} aria-hidden />
              {t('tools.links.calculator')}
            </Link>
          </div>
        </aside>
      )}
      </div>
    </div>
  )
}

/**
 * The felt before a round: the rule in three cards — one low, one neutral,
 * one high, each with its value — and the button that deals. Static, so the
 * prerendered page shows exactly this.
 */
function ReadyStage({ cardCount, onStart }: { cardCount: number; onStart: () => void }) {
  const { t } = useTranslation()
  return (
    // `compact` (a small phone held upright, 360 × 640): smaller cards and
    // less air, so the one button of the page is whole on the first screen —
    // it ended 18px below it.
    <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-5 compact:gap-3 lg:gap-7 py-6 compact:py-4 lg:py-4 text-center" data-testid="practice-ready">
      <p className="text-[0.6875rem] sm:text-xs font-bold uppercase tracking-[0.22em] text-gold-bright/80">{t('tools.practice.sampleTitle')}</p>
      <ol className="flex items-end justify-center gap-3 sm:gap-5 lg:gap-8">
        {PRACTICE_SAMPLE.map(({ card, value }) => (
          <li key={`${card.rank}${card.suit}`} className="flex flex-col items-center gap-2">
            <span className="hidden lg:block"><DrillCard card={card} height={168} /></span>
            <span className="lg:hidden compact:hidden"><DrillCard card={card} height={112} /></span>
            <span className="hidden compact:block"><DrillCard card={card} height={88} /></span>
            <span
              className={`inline-grid place-items-center min-w-[2.75rem] h-8 px-2 rounded-full text-lg font-extrabold tabular-nums
                ${value > 0 ? 'bg-success/15 text-success' : value < 0 ? 'bg-error/15 text-error' : 'bg-black/30 text-content/75'}`}
              data-testid="sample-value"
            >
              {formatTC(value)}
            </span>
          </li>
        ))}
      </ol>
      <p className="max-w-[34ch] text-sm text-content/75">{t('tools.practice.ready')}</p>
      <Button size="lg" className="min-w-[15rem]" onClick={onStart} data-testid="practice-start">
        <Play size={18} className="fill-current" aria-hidden />
        {t('tools.practice.start', { n: cardCount })}
      </Button>
    </div>
  )
}
