import { describe, it, expect, beforeEach } from 'vitest'
import i18next from 'i18next'
import { setLocale } from '../../i18n'
import { CountingSystemId } from '../../engine/counting/types'
import type { TrainingSessionResult, SessionDetails, TrainingMode } from '../../services/stats-types'
import {
  filterByRange,
  filterPreviousRange,
  accuracyOf,
  buildKpis,
  buildTrend,
  buildHeatmap,
  buildModeAccuracy,
  buildSkillRadar,
  buildEdge,
  buildWeakestHands,
  deriveInsight,
  insightSentence,
  longestDayStreak,
  trendScale,
  WEAK_HAND_RULE,
  formatDuration,
  splitHoursMinutes,
  formatWhen,
  formatPercent,
  percentMarked,
  handLabel,
} from './analytics-derive'

const NOW = new Date('2026-07-08T12:00:00.000Z')
const DAY = 86_400_000

/** Build a session `daysAgo` before NOW at noon UTC. */
function makeSession(overrides: Partial<TrainingSessionResult> & { daysAgo?: number } = {}): TrainingSessionResult {
  const { daysAgo = 0, ...rest } = overrides
  const ts = new Date(NOW.getTime() - daysAgo * DAY).toISOString()
  const defaultDetails: SessionDetails = { type: 'speedDrill', cardsPerRound: 10, speedMs: 1000, rcErrors: [] }
  return {
    id: crypto.randomUUID(),
    mode: 'speedDrill',
    timestamp: ts,
    countingSystem: CountingSystemId.HiLo,
    durationSeconds: 120,
    totalQuestions: 10,
    correctAnswers: 8,
    accuracy: 0.8,
    bestStreak: 5,
    details: defaultDetails,
    ...rest,
  }
}

describe('formatting helpers', () => {
  it('formatDuration', () => {
    expect(formatDuration(30)).toBe('< 1m')
    expect(formatDuration(90)).toBe('1m')
    expect(formatDuration(3600)).toBe('1h 0m')
    expect(formatDuration(7500)).toBe('2h 5m')
  })

  it('splitHoursMinutes', () => {
    expect(splitHoursMinutes(7500)).toEqual({ hours: 2, minutes: 5 })
    expect(splitHoursMinutes(45)).toEqual({ hours: 0, minutes: 0 })
  })

  it('formatWhen labels today/yesterday/date', () => {
    // Echo the key back, so the assertions show *which* label was chosen rather
    // than what English happens to say — the point of the change was that the
    // two relative labels are no longer English at all.
    const t = (key: string): string => key
    expect(formatWhen(NOW.toISOString(), NOW, t)).toBe('analytics.today')
    expect(formatWhen(new Date(NOW.getTime() - DAY).toISOString(), NOW, t)).toBe('analytics.yesterday')
    // The absolute fallback still formats a real date; the locale comes from
    // the active i18n instance, which is `en` in the test setup.
    expect(formatWhen(new Date(NOW.getTime() - 5 * DAY).toISOString(), NOW, t)).toBe('Jul 3')
  })
})

describe('range filtering', () => {
  const sessions = [
    makeSession({ daysAgo: 2 }),
    makeSession({ daysAgo: 10 }),
    makeSession({ daysAgo: 40 }),
    makeSession({ daysAgo: 100 }),
  ]

  it('filterByRange respects the window', () => {
    expect(filterByRange(sessions, '7d', NOW)).toHaveLength(1)
    expect(filterByRange(sessions, '30d', NOW)).toHaveLength(2)
    expect(filterByRange(sessions, '90d', NOW)).toHaveLength(3)
    expect(filterByRange(sessions, 'all', NOW)).toHaveLength(4)
  })

  it('filterPreviousRange returns the preceding equal window; empty for all', () => {
    // 7d previous window = 14..7 days ago → the 10-days-ago session
    expect(filterPreviousRange(sessions, '7d', NOW)).toHaveLength(1)
    expect(filterPreviousRange(sessions, 'all', NOW)).toHaveLength(0)
  })
})

describe('accuracyOf', () => {
  it('weights by questions, not by session', () => {
    const s = [
      makeSession({ totalQuestions: 10, correctAnswers: 10 }),
      makeSession({ totalQuestions: 90, correctAnswers: 45 }),
    ]
    // 55 / 100 = 0.55
    expect(accuracyOf(s)).toBeCloseTo(0.55, 5)
  })

  it('returns 0 for no questions', () => {
    expect(accuracyOf([])).toBe(0)
  })
})

describe('buildKpis', () => {
  it('computes range-scoped values and deltas vs previous window', () => {
    const sessions = [
      // current 7d window: 2 sessions, 20 questions, 18 correct → 90%
      makeSession({ daysAgo: 1, totalQuestions: 10, correctAnswers: 9, durationSeconds: 300 }),
      makeSession({ daysAgo: 3, totalQuestions: 10, correctAnswers: 9, durationSeconds: 300 }),
      // previous 7d window (7..14 days ago): 1 session, 10 q, 7 correct → 70%
      makeSession({ daysAgo: 9, totalQuestions: 10, correctAnswers: 7, durationSeconds: 120 }),
    ]
    const kpis = buildKpis(sessions, '7d', 4, NOW)
    const byKey = Object.fromEntries(kpis.map(k => [k.key, k]))

    expect(byKey.accuracy.display).toBe('90~%')
    expect(byKey.accuracy.delta).toBeCloseTo(20, 5) // 90 - 70
    expect(byKey.sessions.display).toBe('2')
    expect(byKey.sessions.delta).toBe(1) // 2 - 1
    expect(byKey.hands.display).toBe('20')
    expect(byKey.hands.delta).toBe(10) // 20 - 10
    // The number alone: "days" is a translated plural, so it travels as a
    // key and a count, not as English inside the display string.
    expect(byKey.streak.display).toBe('4')
    expect(byKey.streak.unit).toEqual({ key: 'analytics.streakUnit', count: 4 })
    expect(byKey.accuracy.deltaDisplay).toBe('+20.0')
    expect(byKey.accuracy.deltaKey).toBe('analytics.deltaPoints')
    expect(byKey.time.delta).toBe(600 - 120)
  })

  it('shows no change for a history that starts inside the window', () => {
    // "34 ▲ +34": with nothing before the window, the value was repeated as
    // a gain on sessions, hands and time. Accuracy already kept quiet.
    const sessions = [makeSession({ daysAgo: 1 }), makeSession({ daysAgo: 3 }), makeSession({ daysAgo: 20 })]
    const kpis = buildKpis(sessions, '30d', 1, NOW)
    for (const k of kpis) {
      expect(k.delta, k.key).toBeNull()
      expect(k.deltaDisplay, k.key).toBe('')
    }
  })

  it('keeps the change for someone who trained earlier and skipped the previous window', () => {
    const sessions = [makeSession({ daysAgo: 1 }), makeSession({ daysAgo: 40 })]
    const byKey = Object.fromEntries(buildKpis(sessions, '7d', 1, NOW).map(k => [k.key, k]))
    expect(byKey.sessions.delta).toBe(1)
    expect(byKey.hands.delta).toBe(10)
    // No accuracy to compare with in an empty window.
    expect(byKey.accuracy.delta).toBeNull()
  })

  it('has null deltas for the all range', () => {
    const kpis = buildKpis([makeSession()], 'all', 1, NOW)
    for (const k of kpis) expect(k.delta).toBeNull()
  })
})

describe('buildTrend', () => {
  it('produces one chronological accuracy point per active day', () => {
    const sessions = [
      makeSession({ daysAgo: 0, totalQuestions: 10, correctAnswers: 8 }),
      makeSession({ daysAgo: 1, totalQuestions: 10, correctAnswers: 6 }),
      makeSession({ daysAgo: 1, totalQuestions: 10, correctAnswers: 4 }), // same day → merges
    ]
    const trend = buildTrend(sessions, '7d', NOW)
    expect(trend).toHaveLength(2)
    // oldest first
    expect(trend[0].accuracy).toBe(50) // (6+4)/20
    expect(trend[1].accuracy).toBe(80)
  })
})

describe('buildHeatmap', () => {
  it('returns a 12×7 grid ending today', () => {
    const { cells } = buildHeatmap([makeSession({ daysAgo: 0, durationSeconds: 600 })], NOW)
    expect(cells).toHaveLength(12)
    expect(cells[0]).toHaveLength(7)
    // last cell is today
    expect(cells[11][6].day).toBe(NOW.toISOString().slice(0, 10))
    expect(cells[11][6].level).toBeGreaterThan(0)
  })

  it('marks empty days at level 0', () => {
    const { cells } = buildHeatmap([], NOW)
    expect(cells.flat().every(c => c.level === 0)).toBe(true)
    expect(cells.flat().every(c => c.minutes === 0)).toBe(true)
  })

  it('carries the minutes of each day, and never calls a short session zero', () => {
    const { cells } = buildHeatmap([
      makeSession({ daysAgo: 0, durationSeconds: 600 }),
      makeSession({ daysAgo: 0, durationSeconds: 240 }),
      makeSession({ daysAgo: 1, durationSeconds: 20 }),
    ], NOW)
    expect(cells[11][6].minutes).toBe(14)
    expect(cells[11][5].minutes).toBe(1)
  })
})

describe('longestDayStreak', () => {
  it('is the longest run of consecutive practice days in the whole history', () => {
    const days = [0, 1, 10, 11, 12, 13, 20]
    expect(longestDayStreak(days.map(daysAgo => makeSession({ daysAgo })))).toBe(4)
  })

  it('counts a day once however many sessions it had', () => {
    expect(longestDayStreak([makeSession({ daysAgo: 2 }), makeSession({ daysAgo: 2 }), makeSession({ daysAgo: 1 })])).toBe(2)
  })

  it('has nothing to do with the answer streak inside a session', () => {
    expect(longestDayStreak([makeSession({ bestStreak: 40 })])).toBe(1)
    expect(longestDayStreak([])).toBe(0)
  })
})

describe('trendScale', () => {
  it('keeps the 40–100 axis while every day is above 40', () => {
    expect(trendScale([62, 88, 100])).toEqual({ lo: 40, ticks: [50, 60, 70, 80, 90] })
    expect(trendScale([41])).toEqual({ lo: 40, ticks: [50, 60, 70, 80, 90] })
  })

  it('starts below the lowest day, so the line cannot leave the chart', () => {
    for (const min of [40, 39, 25, 11, 3, 0]) {
      const { lo, ticks } = trendScale([min, 100])
      expect(lo, `min ${min}`).toBeLessThanOrEqual(min)
      expect(lo).toBeGreaterThanOrEqual(0)
      expect(lo % 10).toBe(0)
      expect(ticks).toContain(90)
      expect(ticks.every(g => g > lo && g < 100)).toBe(true)
      expect([...ticks].sort((a, b) => a - b)).toEqual(ticks)
    }
    expect(trendScale([25, 30, 100]).lo).toBe(20)
  })
})

describe('buildModeAccuracy', () => {
  it('sorts strongest-first and tags best/focus', () => {
    const sessions = [
      makeSession({ mode: 'deviationFlashCards', totalQuestions: 10, correctAnswers: 9, details: dev({ '16 vs 10': [9, 1] }) }),
      makeSession({ mode: 'deckEstimation', totalQuestions: 10, correctAnswers: 5, details: { type: 'deckEstimation', deckCount: 6, accuracyMode: 'half', quickFire: false, estimations: [] } }),
    ]
    const rows = buildModeAccuracy(sessions, '30d', NOW)
    expect(rows[0].mode).toBe('deviationFlashCards')
    expect(rows[0].tag).toBe('best')
    expect(rows[rows.length - 1].tag).toBe('focus')
  })
})

describe('buildSkillRadar', () => {
  it('maps each area to its mode accuracy (null when untrained, not 0)', () => {
    const sessions = [makeSession({ mode: 'speedDrill', totalQuestions: 10, correctAnswers: 9 })]
    const radar = buildSkillRadar(sessions, 'all', NOW)
    // Keys now, not words: the five axes were the last English in the Pro
    // analytics, and asserting on the copy would put the test back in the way
    // of translating them.
    const counting = radar.find(a => a.axis === 'analytics.axisCounting')!
    const betting = radar.find(a => a.axis === 'analytics.axisBetting')!
    expect(counting.value).toBe(90)
    expect(betting.value).toBeNull()
    expect(radar).toHaveLength(5)
  })
})

describe('buildEdge', () => {
  it('accumulates real Casino Session net profit', () => {
    const casino = (daysAgo: number, netProfit: number, hands: number): TrainingSessionResult =>
      makeSession({
        mode: 'casinoSession',
        daysAgo,
        details: {
          type: 'casinoSession', handsPlayed: hands, netProfit, overallScore: 80, grade: 'B',
          betAccuracy: 80, playAccuracy: 85, countAccuracy: 90, deviationAccuracy: 75,
          numBots: 2, hadBlackjack: true, longestWinStreak: 3, splitAces: false, maxSplitHands: 2,
        },
      })
    const sessions = [casino(5, 200, 40), casino(2, -50, 30), casino(1, 280, 35)]
    const edge = buildEdge(sessions, '30d', NOW)
    expect(edge.sessions).toBe(3)
    expect(edge.net).toBe(430)
    expect(edge.handsPlayed).toBe(105)
    // points include the 0 origin + one per session
    expect(edge.points).toHaveLength(4)
    expect(edge.points[0].cumulative).toBe(0)
    expect(edge.points[3].cumulative).toBe(430)
  })

  it('is empty when no casino sessions exist', () => {
    expect(buildEdge([makeSession()], '30d', NOW).sessions).toBe(0)
  })
})

describe('buildWeakestHands', () => {
  it('aggregates per-deviation accuracy across sessions, weakest first', () => {
    const sessions = [
      makeSession({ mode: 'deviationFlashCards', details: dev({ '16 vs 10': [8, 2], '15 vs 10': [3, 7] }) }),
      makeSession({ mode: 'deviationFlashCards', details: dev({ '16 vs 10': [6, 4] }) }),
    ]
    const weak = buildWeakestHands(sessions, 'all', NOW)
    expect(weak[0].name).toBe('15 vs 10')
    expect(weak[0].accuracy).toBeCloseTo(0.3, 5)
    const sixteen = weak.find(w => w.name === '16 vs 10')!
    expect(sixteen.accuracy).toBeCloseTo(0.7, 5) // (8+6)/20
  })

  it('with the list rule, names only hands that are actually weak', () => {
    // The list was the five lowest accuracies, whatever they were: a hand
    // played right 96 times in 100 stood under "most misplayed".
    const sessions = [makeSession({
      mode: 'deviationFlashCards',
      details: dev({
        '16 vs 10': [2, 8],   // missed 80 %
        '12 vs 3': [17, 3],   // missed exactly 15 %
        '15 vs 10': [24, 1],  // missed 4 %
        '11 vs A': [9, 1],    // missed 10 %
        '10 vs A': [0, 2],    // missed every time, but only twice
      }),
    })]
    const weak = buildWeakestHands(sessions, 'all', NOW, 5, WEAK_HAND_RULE)
    expect(weak.map(w => w.name)).toEqual(['16 vs 10', '12 vs 3'])
    // Without the rule every attempted hand is still ranked.
    expect(buildWeakestHands(sessions, 'all', NOW)).toHaveLength(5)
  })

  it('excludes deviations with no attempts', () => {
    const sessions = [makeSession({ mode: 'deviationFlashCards', details: dev({ Empty: [0, 0], '16 vs 10': [5, 5] }) })]
    const weak = buildWeakestHands(sessions, 'all', NOW)
    expect(weak.map(w => w.name)).toEqual(['16 vs 10'])
  })
})

describe('deriveInsight', () => {
  // These read the resolved English text. Another test file in the same
  // worker may leave i18next on another language (or one without resources),
  // which turned the text into raw keys on CI depending on file order.
  beforeEach(async () => { await i18next.changeLanguage('en') })

  it('prioritizes a clearly weak hand', () => {
    const sessions = [makeSession({ mode: 'deviationFlashCards', details: dev({ '16 vs 10': [2, 8] }) })]
    const insight = deriveInsight(sessions, 'all', 1, NOW)
    // Resolved: the insight carries a key and its values now.
    expect(i18next.t(insight.textKey, insight.values)).toContain('16 vs 10')
    expect(insight.highlights).toContain('16 vs 10')
  })

  it('falls back to an empty-state prompt with no sessions', () => {
    const insight = deriveInsight([], '7d', 0, NOW)
    expect(i18next.t(insight.textKey, insight.values)).toMatch(/insights will show up/i)
  })

  it('reports an improving trend', () => {
    const sessions = [
      makeSession({ daysAgo: 1, totalQuestions: 10, correctAnswers: 9 }),
      makeSession({ daysAgo: 9, totalQuestions: 10, correctAnswers: 6 }),
    ]
    const insight = deriveInsight(sessions, '7d', 1, NOW)
    const { text, highlights } = insightSentence(insight, i18next.t)
    expect(text).toMatch(/climbed/i)
    // 60 % → 90 % is thirty percentage points, as the tile beside it says —
    // not "+30.0%".
    expect(text).toContain('+30.0 pts')
    expect(text).not.toContain('%')
    expect(highlights).toContain('+30.0 pts')
  })

  it('reports a falling trend in points, without a second minus', () => {
    const sessions = [
      makeSession({ daysAgo: 1, totalQuestions: 10, correctAnswers: 6 }),
      makeSession({ daysAgo: 9, totalQuestions: 10, correctAnswers: 9 }),
    ]
    const { text, highlights } = insightSentence(deriveInsight(sessions, '7d', 1, NOW), i18next.t)
    expect(text).toContain('slipped 30.0 pts')
    expect(highlights).toEqual(['30.0 pts'])
  })

  it('writes a streak as a phrase, not as a bare number', () => {
    // "You're on a 6 — consistency is…"
    const sessions = [makeSession({ daysAgo: 0 })]
    const insight = deriveInsight(sessions, '7d', 6, NOW)
    const { text, highlights } = insightSentence(insight, i18next.t)
    expect(text).toContain('on a 6-day streak —')
    expect(highlights).toEqual(['6-day streak'])
  })

  it('names the weakest mode, and only where one is really weak', () => {
    const strong = makeSession({ mode: 'speedDrill', totalQuestions: 20, correctAnswers: 20 })
    const said = (...list: TrainingSessionResult[]) => insightSentence(deriveInsight(list, 'all', 0, NOW), i18next.t).text

    const weak = said(strong, makeSession({ mode: 'deckEstimation', totalQuestions: 20, correctAnswers: 12 }))
    expect(weak).toContain('Your lowest mode is Deck Estimation at 60%')
    // One mode, a mode asked three times, and two good ones: nothing to push.
    expect(said(strong)).not.toMatch(/lowest|weak/i)
    expect(said(strong, makeSession({ mode: 'deckEstimation', totalQuestions: 3, correctAnswers: 1 }))).not.toMatch(/lowest|weak/i)
    expect(said(strong, makeSession({ mode: 'deckEstimation', totalQuestions: 25, correctAnswers: 24 }))).not.toMatch(/lowest|weak/i)
  })

  it('leaves no placeholder unfilled in any language', async () => {
    const cases = [
      deriveInsight([makeSession({ daysAgo: 0 })], '7d', 6, NOW),
      deriveInsight([makeSession({ daysAgo: 0 })], '7d', 0, NOW),
      deriveInsight([makeSession({ daysAgo: 1, correctAnswers: 9 }), makeSession({ daysAgo: 9, correctAnswers: 6 })], '7d', 0, NOW),
      deriveInsight([makeSession({ daysAgo: 1, correctAnswers: 6 }), makeSession({ daysAgo: 9, correctAnswers: 9 })], '7d', 0, NOW),
      deriveInsight([makeSession({ mode: 'deviationFlashCards', details: dev({ Insurance: [2, 8] }) })], 'all', 0, NOW),
      deriveInsight([makeSession({ totalQuestions: 20, correctAnswers: 20 }), makeSession({ mode: 'deckEstimation', totalQuestions: 20, correctAnswers: 12 })], 'all', 0, NOW),
    ]
    try {
      for (const lang of ['en', 'de', 'es', 'fr', 'it', 'pt', 'tr'] as const) {
        await setLocale(lang)
        expect(i18next.t('analytics.insight'), lang).not.toBe(lang === 'en' ? '' : 'This period’s insight')
        for (const insight of cases) {
          const { text, highlights } = insightSentence(insight, i18next.t)
          expect(text, `${lang} ${insight.textKey}`).not.toMatch(/[{}]/)
          // Every gold segment is really in the sentence.
          const present = highlights.filter(h => text.includes(h))
          if (insight.phrases) expect(present.length, `${lang} ${insight.textKey}`).toBeGreaterThan(0)
        }
      }
    } finally {
      await setLocale('en')
    }
  })
})

describe('the message files', () => {
  it('hold no replacement character and no lone surrogate, in any language', () => {
    // A mangled character (U+FFFD) or half of an emoji is what a bad encoding
    // round-trip or a slice through a pair leaves behind, and it prints as a
    // box in the middle of a sentence.
    const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/
    const files = import.meta.glob('../../i18n/messages/*.json', { eager: true, import: 'default' }) as Record<string, unknown>
    expect(Object.keys(files)).toHaveLength(7)
    const walk = (node: unknown, path: string, bad: string[]) => {
      if (typeof node === 'string') {
        if (node.includes('\uFFFD') || LONE_SURROGATE.test(node)) bad.push(path)
      } else if (node && typeof node === 'object') {
        for (const [k, v] of Object.entries(node)) walk(v, `${path}.${k}`, bad)
      }
    }
    for (const [file, messages] of Object.entries(files)) {
      const bad: string[] = []
      walk(messages, file.split('/').pop() ?? file, bad)
      expect(bad).toEqual([])
    }
  })
})

/** Helper: build DeviationDetails from name → [correct, incorrect] pairs. */
function dev(perDeviation: Record<string, [number, number]>): SessionDetails {
  const per: Record<string, { correct: number; incorrect: number }> = {}
  for (const [name, [correct, incorrect]] of Object.entries(perDeviation)) {
    per[name] = { correct, incorrect }
  }
  return { type: 'deviationFlashCards', deviationSet: 'all', perDeviation: per }
}

describe('formatPercent', () => {
  it('writes the decimal separator and the sign position of the active language', async () => {
    expect(formatPercent(0.103)).toBe('10.3%')
    await i18next.changeLanguage('de')
    try {
      // A comma, and a no-break space before the sign — "10.3%" on a German
      // page was the finding.
      expect(formatPercent(0.103)).toBe('10,3\u00a0%')
    } finally {
      await i18next.changeLanguage('en')
    }
  })
})

describe('handLabel', () => {
  it('translates the side bet and leaves the hands as they are', () => {
    // A stand-in translator: the point is which name goes through it.
    const t = ((key: string) => `<${key}>`) as Parameters<typeof handLabel>[1]
    expect(handLabel('16 vs 10', t)).toBe('16 vs 10')
    expect(handLabel('Insurance', t)).toBe('<actions.insurance>')
    // The Fab 4 name carries an English word in its bracket.
    expect(handLabel('15 vs 10 (surrender)', t)).toBe('15 vs 10 (<actions.surrender>)')
  })
})

// Type guard sanity: modes referenced above are valid TrainingMode values.
const _modes: TrainingMode[] = ['speedDrill', 'deviationFlashCards', 'deckEstimation', 'casinoSession']
void _modes

/** The KPI tile's figure, as each language writes a percentage (18 Nov 2026). */
describe('percentMarked', () => {
  it('marks the sign as the small part where it follows the number', async () => {
    expect(percentMarked(0.9)).toBe('90~%')
    await i18next.changeLanguage('de')
    try {
      expect(percentMarked(0.9)).toBe('90~ %')
    } finally {
      await i18next.changeLanguage('en')
    }
  })

  it('leaves the figure whole where the sign comes first', async () => {
    await i18next.changeLanguage('tr')
    try {
      expect(percentMarked(0.9)).toBe('%90')
    } finally {
      await i18next.changeLanguage('en')
    }
  })
})
