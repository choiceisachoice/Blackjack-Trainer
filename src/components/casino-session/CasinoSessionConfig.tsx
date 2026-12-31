import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Timer, Users, Wallet, Scale, GraduationCap, Volume2, Play, type LucideIcon } from 'lucide-react'
import type { CasinoSessionConfig } from '../../engine/casino-session/types'
import { TrainingBackdrop } from '../training/TrainingBackdrop'
import { Field, Segmented, Toggle, Input, Slider } from '../common/ui'
import { useAppStore } from '../../store/app-store'
import { casinoAmbient } from '../../services/casino-ambient'
import { DEFAULT_CONFIG, formatDollar, playableLimits } from './helpers'
import type { Translate } from '../../i18n/translate'

interface CasinoSessionConfigProps {
  initialConfig: CasinoSessionConfig
  onStart: (config: CasinoSessionConfig) => void
  /** Shown above the form: the offer to continue a saved session, when there is one. */
  notice?: React.ReactNode
}

/*
 * Two local primitives, and only two.
 *
 * `Field`, `Segmented` and `Toggle` used to be defined here as well — `Toggle`
 * character for character identical to the one in `common/ui.tsx`, `Field` the
 * same, `Segmented` the same minus its `fluid` option, which nothing on this
 * screen passes. Fifty lines of a second copy that could drift from the first
 * without anything failing. They now come from the shared module.
 *
 * `Panel` stays, and it is **not** the duplicate it looks like: this one draws a
 * 32px icon tile with `rounded-lg`, the shared one draws a 40px `rounded-xl`
 * tile through `IconTile`. Swapping it would change how this screen looks, which
 * is a design decision and not a cleanup. `NumberField` has no shared
 * equivalent at all.
 */

/** Collapsible-free titled panel with an icon. */
function Panel({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: React.ReactNode }) {
  return (
    <section className="surface p-5">
      <div className="flex items-center gap-2.5 mb-4">
        <span className="grid place-items-center w-8 h-8 rounded-lg text-gold bg-gold/10 border border-gold/20">
          <Icon size={16} />
        </span>
        <h3 className="text-sm font-semibold tracking-wide text-content">{title}</h3>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  )
}

/**
 * Styled numeric input that can be typed into as well as stepped.
 *
 * What is typed is held as a draft and only clamped when the field is left
 * (or Enter is pressed). Clamping on every keystroke made typing impossible:
 * clearing the field put `min` straight back, and so did the first digit of
 * any number below it — "250" for a bankroll with a minimum of 100 could only
 * be reached with the arrows. A draft that is already a valid amount is passed
 * on at once, so the arrows and a click on Start both see it without a blur.
 */
function NumberField({ value, min, max, step = 1, onChange, prefix, label }: {
  value: number; min: number; max: number; step?: number; onChange: (v: number) => void; prefix?: string; label: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = (raw: string) => {
    const n = parseInt(raw, 10)
    onChange(Number.isNaN(n) ? value : Math.max(min, Math.min(max, n)))
    setDraft(null)
  }
  return (
    <div className="relative">
      {prefix && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-content/40">{prefix}</span>}
      <Input
        type="number"
        inputMode="numeric"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={draft ?? value}
        onChange={e => {
          const raw = e.target.value
          setDraft(raw)
          const n = parseInt(raw, 10)
          if (!Number.isNaN(n) && n >= min && n <= max) onChange(n)
        }}
        onBlur={e => commit(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') commit(e.currentTarget.value) }}
        // The digits are right-aligned against the spin arrows, which left the
        // last digit touching them; the margin gives it room, the width keeps
        // a five-digit bankroll on one line.
        className={`w-32 py-1.5 [@media(pointer:coarse)]:min-h-10 text-right pr-2 [&::-webkit-inner-spin-button]:ml-2 ${prefix ? 'pl-7' : 'pl-3'}`}
      />
    </div>
  )
}

/**
 * The chosen table in one line, for the bar beside Start: play style, length,
 * decks, the dealer's soft-17 rule, the blackjack payout, the other players
 * and the betting limits — "Card counting · 20 hands · 6 decks · S17 · 3:2 ·
 * 2 other players · $25–$500".
 */
function setupLine(config: CasinoSessionConfig, t: Translate): string {
  const length = config.sessionMode === 'hands' ? t('casino.setup.lineHands', { count: config.targetHands })
    : config.sessionMode === 'time' ? t('casino.setup.lineMinutes', { count: config.targetMinutes })
    : t('casino.setup.unlimited')
  return [
    config.playStyle === 'basic' ? t('casino.setup.styleBasic') : t('casino.setup.styleCounting'),
    length,
    t('casino.setup.lineDecks', { count: config.numDecks }),
    config.dealerHitsSoft17 ? 'H17' : 'S17',
    config.blackjackPays === 1.2 ? '6:5' : '3:2',
    t('casino.setup.lineBots', { count: config.numBots }),
    `${formatDollar(config.minBet)}–${formatDollar(config.maxBet)}`,
  ].join(' · ')
}

/**
 * Casino Session setup — dark-luxury redesign.
 * Uses segmented controls, toggle switches and styled fields instead of raw
 * native inputs. Card counting is Hi-Lo only, so no system picker is shown.
 */
export function CasinoSessionConfigView({ initialConfig, onStart, notice }: CasinoSessionConfigProps) {
  const { t } = useTranslation()
  const [config, setConfig] = useState<CasinoSessionConfig>(initialConfig)
  const soundEnabled = useAppStore(s => s.soundEnabled)
  const toggleSound = useAppStore(s => s.toggleSound)
  // Mirrored from the singleton so the slider moves; the singleton persists.
  const [ambientVolume, setAmbientVolume] = useState(() => casinoAmbient.volume)
  const basicPlay = config.playStyle === 'basic'
  // The count options as they stood before "Just Blackjack" switched them
  // off, to put back on the way back. A config that opens in basic has none:
  // the defaults then, not a counting table that never asks.
  const countingOptions = useRef<Pick<CasinoSessionConfig, 'countCheckFrequency' | 'showDeviationHints'>>({
    countCheckFrequency: DEFAULT_CONFIG.countCheckFrequency,
    showDeviationHints: DEFAULT_CONFIG.showDeviationHints,
  })
  const choosePlayStyle = (style: NonNullable<CasinoSessionConfig['playStyle']>) => {
    if (style === (config.playStyle ?? 'counting')) return
    if (style === 'basic') {
      countingOptions.current = {
        countCheckFrequency: config.countCheckFrequency,
        showDeviationHints: config.showDeviationHints,
      }
    }
    const options = style === 'basic'
      ? { countCheckFrequency: 'never' as const, showDeviationHints: false }
      : countingOptions.current
    setConfig(c => ({ ...c, playStyle: style, ...options }))
  }

  // Through `playableLimits` on every change, so the three amounts on screen
  // are always ones a hand can be dealt under and the fields show the
  // correction as it happens rather than at Start.
  const update = <K extends keyof CasinoSessionConfig>(key: K, val: CasinoSessionConfig[K]) =>
    setConfig(prev => playableLimits({ ...prev, [key]: val }))

  return (
    // `scroll-pb`: the Start bar is held over the foot of this box, and a
    // switch reached with Tab was scrolled "into view" underneath it.
    <div className="flex-1 overflow-y-auto scroll-pb-28">
      {/* inner wrapper grows to the full settings height so the backdrop spans
          all of it — suit watermark reaches the real bottom, rails centre on
          the whole form rather than just the visible fold */}
      <div className="relative isolate min-h-full px-4 py-8">
      <TrainingBackdrop mode="casinoSession" showRails railBreakpoint="2xl" />
      <div className="max-w-3xl mx-auto">
        {/* `empty:hidden`: the notice renders nothing when there is nothing
            to say, and its margin must go with it. */}
        {notice && <div className="mb-6 empty:hidden">{notice}</div>}
        {/* Header */}
        <div className="text-center mb-8">
          <h2 className="text-2xl md:text-3xl font-extrabold text-gold-gradient">{t('casino.setup.title')}</h2>
          <p className="mt-2 text-sm text-content/50">{t('casino.setup.sub')}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Session length */}
          <Panel icon={Timer} title={t('casino.setup.sessionLength')}>
            <Field label={t('casino.setup.measureBy')}>
              <Segmented
                ariaLabel={t('casino.setup.sessionLength')}
                value={config.sessionMode}
                onChange={v => update('sessionMode', v)}
                options={[
                  { label: t('casino.setup.hands'), value: 'hands' },
                  { label: t('casino.setup.time'), value: 'time' },
                  { label: t('casino.setup.unlimited'), value: 'unlimited' },
                ]}
              />
            </Field>
            {config.sessionMode === 'hands' && (
              <Field label={t('casino.setup.numberOfHands')}>
                <NumberField label={t('casino.setup.numberOfHands')} value={config.targetHands} min={5} max={200} onChange={v => update('targetHands', v)} />
              </Field>
            )}
            {config.sessionMode === 'time' && (
              <Field label={t('casino.setup.minutes')}>
                <NumberField label={t('casino.setup.minutes')} value={config.targetMinutes} min={1} max={120} onChange={v => update('targetMinutes', v)} />
              </Field>
            )}
            {config.sessionMode === 'unlimited' && (
              <p className="text-xs text-content/50 leading-relaxed" data-testid="unlimited-hint">{t('casino.setup.unlimitedHint')}</p>
            )}
          </Panel>

          {/* Table setup */}
          <Panel icon={Users} title={t('casino.setup.tableSetup')}>
            <Field label={t('casino.setup.bots')}>
              <Segmented
                ariaLabel={t('casino.setup.bots')}
                value={config.numBots}
                onChange={v => update('numBots', v)}
                options={[0, 1, 2, 3, 4, 5].map(n => ({ label: String(n), value: n }))}
              />
            </Field>
            <Field label={t('casino.setup.yourSeat')}>
              <Segmented
                ariaLabel={t('casino.setup.yourSeat')}
                value={config.playerSeatIndex}
                onChange={v => update('playerSeatIndex', v)}
                options={[0, 1, 2, 3, 4, 5].map(n => ({ label: String(n + 1), value: n }))}
              />
            </Field>
            <Toggle label={t('casino.setup.multiHand')} checked={config.multiHand ?? false} onChange={v => update('multiHand', v)} testId="toggle-multi-hand" />
            {config.multiHand && (
              <p className="text-xs text-content/50 leading-relaxed" data-testid="multi-hand-hint">
                {t('casino.setup.multiHandHint', { count: 6 - config.numBots })}
              </p>
            )}
          </Panel>

          {/* Bankroll & betting */}
          <Panel icon={Wallet} title={t('casino.setup.bankrollBetting')}>
            <Field label={t('casino.setup.startingBankroll')}>
              <NumberField label={t('casino.setup.startingBankroll')} value={config.startingBankroll} min={100} max={100000} step={100} prefix="$" onChange={v => update('startingBankroll', v)} />
            </Field>
            <Field label={t('casino.setup.minBet')}>
              <NumberField label={t('casino.setup.minBet')} value={config.minBet} min={5} max={500} step={5} prefix="$" onChange={v => update('minBet', v)} />
            </Field>
            <Field label={t('casino.setup.maxBet')}>
              <NumberField label={t('casino.setup.maxBet')} value={config.maxBet} min={50} max={10000} step={50} prefix="$" onChange={v => update('maxBet', v)} />
            </Field>
          </Panel>

          {/* Rules */}
          <Panel icon={Scale} title={t('casino.setup.casinoRules')}>
            <Field label={t('casino.setup.decks')}>
              <Segmented
                ariaLabel={t('casino.setup.decks')}
                value={config.numDecks}
                onChange={v => update('numDecks', v)}
                options={[2, 6, 8].map(n => ({ label: String(n), value: n }))}
              />
            </Field>
            {/* There is no double-deck chart or index set in the engine: the
                table says so instead of marking a right double-deck play wrong
                without a word. */}
            {config.numDecks === 2 && (
              <p className="-mt-1 text-xs text-content/50 leading-relaxed" data-testid="two-deck-hint">{t('casino.setup.twoDeckHint')}</p>
            )}
            <Field label={t('casino.setup.penetration')}>
              <Segmented
                ariaLabel={t('casino.setup.penetration')}
                value={config.penetration}
                onChange={v => update('penetration', v)}
                options={[0.65, 0.70, 0.75, 0.80, 0.85].map(p => ({ label: `${Math.round(p * 100)}%`, value: p }))}
              />
            </Field>
            <Field label={t('casino.setup.blackjackPays')}>
              <Segmented
                ariaLabel={t('casino.setup.blackjackPays')}
                value={config.blackjackPays}
                onChange={v => update('blackjackPays', v)}
                options={[{ label: '3:2', value: 1.5 }, { label: '6:5', value: 1.2 }]}
              />
            </Field>
            <div className="pt-1 space-y-3">
              <Toggle label={t('casino.setup.h17')} checked={config.dealerHitsSoft17} onChange={v => update('dealerHitsSoft17', v)} />
              <Toggle label={t('casino.setup.das')} checked={config.doubleAfterSplit} onChange={v => update('doubleAfterSplit', v)} />
              <Toggle label={t('casino.setup.lateSurrender')} checked={config.surrenderAllowed} onChange={v => update('surrenderAllowed', v)} />
            </div>
          </Panel>

          {/* Training options */}
          <Panel icon={GraduationCap} title={t('casino.setup.trainingOptions')}>
            {/*
              The first question on the table is whether the player is counting
              at all. "Just Blackjack" is the same table without the count: no
              RC/TC prompts, no deviations, bets not graded — basic strategy
              only, still with feedback, still with a grade and XP. Choosing it
              also turns the count-dependent options off underneath, so a stale
              'every5' cannot survive in a config that no longer asks. Back on
              "Counting" they return as they were.
            */}
            <Field label={t('casino.setup.playStyle')}>
              <Segmented
                ariaLabel={t('casino.setup.playStyle')}
                value={config.playStyle ?? 'counting'}
                onChange={choosePlayStyle}
                options={[
                  { label: t('casino.setup.styleCounting'), value: 'counting' as const },
                  { label: t('casino.setup.styleBasic'), value: 'basic' as const },
                ]}
              />
            </Field>
            {basicPlay && (
              <p className="text-xs text-content/50 leading-relaxed" data-testid="basic-play-hint">
                {t('casino.setup.styleBasicHint')}
              </p>
            )}
            {!basicPlay && (
            <Field label={t('casino.setup.countCheck')}>
              <Segmented
                ariaLabel={t('casino.setup.countCheck')}
                value={config.countCheckFrequency}
                onChange={v => update('countCheckFrequency', v)}
                options={[
                  { label: t('casino.setup.every'), value: 'every' },
                  { label: '5', value: 'every5' },
                  { label: '10', value: 'every10' },
                  { label: t('casino.setup.off'), value: 'never' },
                ]}
              />
            </Field>
            )}
            <div className="pt-1 space-y-3">
              <Toggle label={t('casino.setup.showFeedback')} checked={config.trainingMode} onChange={v => update('trainingMode', v)} />
              {!basicPlay && (
                <Toggle label={t('casino.setup.showHints')} checked={config.showDeviationHints} onChange={v => update('showDeviationHints', v)} />
              )}
            </div>
          </Panel>

          {/* Sound */}
          {/*
            The sound panel used to hold one toggle and a lot of air. The
            effects switch is the same one as the nav bar's mute button; the
            ambience volume was only reachable from the HUD mid-session, which
            is the one moment nobody wants to reach for it.
          */}
          <Panel icon={Volume2} title={t('casino.setup.sound')}>
            <Toggle label={t('account.sounds')} checked={soundEnabled} onChange={() => toggleSound()} testId="toggle-sound-effects" />
            <Toggle label={t('casino.setup.ambience')} checked={config.casinoAmbience} onChange={v => update('casinoAmbience', v)} testId="toggle-ambience" />
            {config.casinoAmbience && (
              <Slider
                label={t('casino.hud.ambientVolume')}
                value={ambientVolume}
                onChange={v => { casinoAmbient.volume = v; setAmbientVolume(v) }}
                testId="setup-ambient-volume"
              />
            )}
          </Panel>
        </div>

        {/*
          Start, in a bar held at the foot of the screen on every size. The
          form is two screens tall on a 720px desktop and three on a phone, and
          Start waited under all of it. The bar says in one line what table is
          about to open, so the choice can be checked without scrolling back
          up. It stands above the cookie bar while that is showing.
        */}
        <div
          className="sticky bottom-[calc(0.75rem+var(--cookie-bar,0px))] z-20 mt-6
            flex items-center gap-3 sm:gap-5 p-2.5 sm:p-3 sm:pl-5 rounded-2xl
            bg-surface-2/90 backdrop-blur-md border border-contrast/12 shadow-[0_18px_40px_-16px_rgba(0,0,0,0.9)]"
          data-testid="setup-action-bar"
        >
          <p className="max-sm:hidden min-w-0 flex-1 text-sm leading-snug text-pretty text-content/70 tabular-nums" data-testid="setup-summary">
            {setupLine(config, t)}
          </p>
          <button
            onClick={() => onStart(playableLimits(config))}
            data-testid="start-session"
            className="lift-glow max-sm:flex-1 sm:min-w-[14rem] h-12 px-6 rounded-xl font-semibold text-on-gold shrink-0
              bg-gradient-to-b from-gold-bright to-gold border border-gold/50 cursor-pointer
              flex items-center justify-center gap-2 shadow-[0_10px_30px_-12px_var(--color-gold)]"
          >
            <Play size={18} className="fill-current" />
            {t('casino.setup.start')}
          </button>
        </div>
      </div>
      </div>
    </div>
  )
}
