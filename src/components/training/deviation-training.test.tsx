import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { DeviationTraining } from './DeviationTraining'
import { useAppStore } from '../../store/app-store'
import { useStatsStore } from '../../store/stats-store'
import { DEFAULT_RULES } from '../../engine/rules/types'
import { Action } from '../../engine/rules/types'
import { lookupBasicAction } from '../../engine/strategy/flashcards'
import { S17_STRATEGY } from '../../engine/strategy/basic-strategy-tables'
import type { DeviationDetails } from '../../services/stats-types'

/** Correct basic action for the currently-shown hand (S17 forced in beforeEach). */
function correctForShownHand(): Action {
  const hand = screen.getByTestId('player-hand').textContent ?? ''
  const dealer = screen.getByTestId('dealer-card').textContent ?? ''
  return lookupBasicAction(hand, dealer, S17_STRATEGY)
}

/**
 * The shown spot as the felt's attributes carry it ("16", "A,7", "8,8"; "*"
 * for insurance) — the hand is drawn as cards, so this is what the new tests read.
 */
function shownSpot(): { hand: string; dealer: string } {
  return {
    hand: screen.getByTestId('player-hand').getAttribute('data-hand') ?? '',
    dealer: screen.getByTestId('dealer-card').getAttribute('data-dealer') ?? '',
  }
}

/** The store's own `recordSession`: several tests put a spy in its place. */
const realRecordSession = useStatsStore.getState().recordSession

describe('DeviationTraining (Flashcards)', () => {
  beforeEach(() => {
    // The default level follows the plan stored on the device; another test may
    // have left one at Deviations.
    localStorage.clear()
    useStatsStore.setState({ sessions: [], recordSession: realRecordSession })
    // Force S17 so the test can compute the expected basic action deterministically.
    useAppStore.setState({ selectedRules: { ...DEFAULT_RULES, dealerHitsSoft17: false }, flashFocus: null })
  })

  it('renders the settings screen with level and question count', () => {
    render(<DeviationTraining />)
    expect(screen.getByText('Flashcards')).toBeInTheDocument()
    expect(screen.getByText('Basic Strategy')).toBeInTheDocument()
    expect(screen.getByText('Deviations')).toBeInTheDocument()
    expect(screen.getByText('Mixed')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Number of questions' })).toBeInTheDocument()
    expect(screen.getByTestId('start-training')).toBeInTheDocument()
  })

  it('Basic Strategy questions show a hand + dealer but no True Count', () => {
    render(<DeviationTraining />)
    fireEvent.click(screen.getByTestId('start-training')) // default level = Basic Strategy

    expect(screen.getByTestId('player-hand')).toBeInTheDocument()
    expect(screen.getByTestId('dealer-card')).toBeInTheDocument()
    expect(screen.queryByTestId('true-count')).not.toBeInTheDocument()
  })

  it('Deviations level shows a True Count', () => {
    render(<DeviationTraining />)
    fireEvent.click(screen.getByText('Deviations'))
    fireEvent.click(screen.getByTestId('start-training'))
    expect(screen.getByTestId('true-count')).toBeInTheDocument()
  })

  it('the correct basic action is graded Correct', () => {
    render(<DeviationTraining />)
    fireEvent.click(screen.getByTestId('start-training'))

    const correct = correctForShownHand()
    fireEvent.click(screen.getByTestId(`action-${String(correct).toLowerCase()}`))
    expect(screen.getByTestId('feedback-result')).toHaveTextContent('Correct!')
  })

  it('a wrong action is graded Wrong with an explanation', () => {
    render(<DeviationTraining />)
    fireEvent.click(screen.getByTestId('start-training'))

    const correct = correctForShownHand()
    const wrong = correct === Action.Hit ? Action.Stand : Action.Hit
    fireEvent.click(screen.getByTestId(`action-${String(wrong).toLowerCase()}`))
    expect(screen.getByTestId('feedback-result')).toHaveTextContent('Wrong!')
    expect(screen.getByTestId('feedback-explanation')).toBeInTheDocument()
  })

  it('answers with the casino table’s keys and goes on with Enter', () => {
    render(<DeviationTraining />)
    fireEvent.click(within(screen.getByRole('group', { name: 'Number of questions' })).getByText('10'))
    fireEvent.click(screen.getByTestId('start-training'))

    const correct = correctForShownHand()
    const key = { Hit: 'h', Stand: 's', Double: 'd', Split: 'p', Surrender: 'r', Insurance: 'i' }[correct]
    fireEvent.keyDown(window, { key })
    expect(screen.getByTestId('feedback-result')).toHaveTextContent('Correct!')

    fireEvent.keyDown(window, { key: 'Enter' })
    expect(screen.getByTestId('question-progress')).toHaveTextContent('Question 2/10')
    expect(screen.queryByTestId('feedback-result')).not.toBeInTheDocument()
  })

  it('ignores the key of a play the hand does not offer', () => {
    render(<DeviationTraining />)
    fireEvent.click(screen.getByTestId('start-training'))
    // A basic question at a dealer other than an ace never offers insurance.
    for (let i = 0; i < 20 && shownSpot().dealer === 'A'; i++) {
      fireEvent.click(screen.getByTestId('action-stand'))
      fireEvent.click(screen.getByTestId('next-question'))
    }
    if (shownSpot().dealer === 'A') return
    fireEvent.keyDown(window, { key: 'i' })
    expect(screen.queryByTestId('feedback-result')).not.toBeInTheDocument()
  })

  it('after an answer, shows the hand’s row of the strategy chart', () => {
    render(<DeviationTraining />)
    fireEvent.click(screen.getByTestId('start-training'))
    expect(screen.getByTestId('chart-row')).toHaveAttribute('data-revealed', 'false')
    fireEvent.click(screen.getByTestId('action-stand'))
    expect(screen.getByTestId('chart-row')).toHaveAttribute('data-revealed', 'true')
  })

  it('runs a finite session and ends in a summary', () => {
    render(<DeviationTraining />)
    fireEvent.click(screen.getByText('10')) // shortest session
    fireEvent.click(screen.getByTestId('start-training'))

    for (let i = 0; i < 10; i++) {
      expect(screen.getByTestId('question-progress')).toHaveTextContent(`Question ${i + 1}/10`)
      fireEvent.click(screen.getByTestId('action-hit')) // any answer; correctness irrelevant
      fireEvent.click(screen.getByTestId('next-question'))
    }

    expect(screen.getByTestId('summary-title')).toBeInTheDocument()
  })

  it('records per-deviation results so the weakest-hands panel has real data', () => {
    const recordSpy = vi.fn()
    useStatsStore.setState({ recordSession: recordSpy })

    const { unmount } = render(<DeviationTraining />)
    // Scope to the labelled groups (the async backdrop rails can also render digits).
    fireEvent.click(within(screen.getByRole('group', { name: 'Level' })).getByText('Deviations'))
    fireEvent.click(within(screen.getByRole('group', { name: 'Number of questions' })).getByText('10'))
    fireEvent.click(screen.getByTestId('start-training'))

    // Answer four deviation questions: Stand, or "No insurance" on the insurance card.
    for (let i = 0; i < 4; i++) {
      fireEvent.click(screen.queryByTestId('action-stand') ?? screen.getByTestId('action-noinsurance'))
      fireEvent.click(screen.getByTestId('next-question'))
    }

    unmount() // useSessionSave persists on unmount

    expect(recordSpy).toHaveBeenCalledTimes(1)
    const details = recordSpy.mock.calls[0][0].details as DeviationDetails
    expect(details.type).toBe('deviationFlashCards')
    // perDeviation is now populated (previously always {})
    const entries = Object.values(details.perDeviation)
    expect(entries.length).toBeGreaterThan(0)
    const totalRecorded = entries.reduce((s, e) => s + e.correct + e.incorrect, 0)
    expect(totalRecorded).toBe(4)
  })

  it('ends on the round summary: misses with the right play, Again, and "Drill these" for the misses', () => {
    render(<DeviationTraining />)
    fireEvent.click(within(screen.getByRole('group', { name: 'Level' })).getByText('Deviations'))
    fireEvent.click(within(screen.getByRole('group', { name: 'Number of questions' })).getByText('10'))
    fireEvent.click(screen.getByTestId('start-training'))

    let wrong = 0
    for (let i = 0; i < 10; i++) {
      fireEvent.click(screen.queryByTestId('action-stand') ?? screen.getByTestId('action-noinsurance'))
      if (screen.getByTestId('feedback-result').textContent === 'Wrong!') wrong++
      fireEvent.click(screen.getByTestId('next-question'))
    }

    expect(screen.getByTestId('round-summary')).toBeInTheDocument()
    expect(screen.getByTestId('summary-score')).toHaveTextContent(`${(10 - wrong) * 10}%`)
    if (wrong === 0) {
      expect(screen.getByTestId('summary-no-misses')).toBeInTheDocument()
      expect(screen.queryByTestId('drill-misses')).toBeNull()
    } else {
      expect(screen.getAllByTestId('summary-miss').length).toBe(Math.min(wrong, 6))
      // The round it starts is the misses, not another ten. A hand missed
      // twice is asked once, so the button's own number is the length.
      const n = Number(/\d+/.exec(screen.getByTestId('drill-misses').textContent ?? '')?.[0] ?? 1)
      expect(n).toBeLessThanOrEqual(wrong)
      fireEvent.click(screen.getByTestId('drill-misses'))
      expect(screen.getByTestId('question-progress')).toHaveTextContent(`Question 1/${n}`)
      return
    }
    fireEvent.click(screen.getByTestId('summary-again'))
    expect(screen.getByTestId('question-progress')).toHaveTextContent('Question 1/10')
  })

  /** Answers the hand on screen: wrongly when asked to, otherwise by the chart. */
  function answerShownHand(wrongly: boolean): void {
    const right = correctForShownHand()
    const wrong = right === Action.Hit ? Action.Stand : Action.Hit
    fireEvent.click(screen.getByTestId(`action-${String(wrongly ? wrong : right).toLowerCase()}`))
  }

  describe('"Drill these hands" on the summary', () => {
    /** Plays a basic-strategy round of ten, missing the hands at these positions. */
    function playTenMissing(missAt: readonly number[]): { hand: string; dealer: string }[] {
      render(<DeviationTraining />)
      fireEvent.click(within(screen.getByRole('group', { name: 'Number of questions' })).getByText('10'))
      fireEvent.click(screen.getByTestId('start-training'))
      const missed: { hand: string; dealer: string }[] = []
      for (let i = 0; i < 10; i++) {
        const wrongly = missAt.includes(i)
        if (wrongly) missed.push(shownSpot())
        answerShownHand(wrongly)
        fireEvent.click(screen.getByTestId('next-question'))
      }
      return missed
    }
    const spotKey = (s: { hand: string; dealer: string }) => `${s.hand}|${s.dealer}`

    it('deals the misses and nothing else — four misses are a round of four, not another ten', () => {
      // The report this is for: twenty questions, four wrong, and the button
      // started twenty more.
      const missed = playTenMissing([1, 4, 6, 9])
      const unique = new Set(missed.map(spotKey))
      expect(screen.getByTestId('drill-misses')).toHaveTextContent(`Drill these ${unique.size} hands`)

      fireEvent.click(screen.getByTestId('drill-misses'))
      const asked = new Set<string>()
      for (let i = 0; i < unique.size; i++) {
        expect(screen.getByTestId('question-progress')).toHaveTextContent(`Question ${i + 1}/${unique.size}`)
        asked.add(spotKey(shownSpot()))
        answerShownHand(false)
        fireEvent.click(screen.getByTestId('next-question'))
      }
      expect(asked).toEqual(unique)
      // All put right: the round is over and there is nothing left to drill.
      expect(screen.getByTestId('round-summary')).toBeInTheDocument()
      expect(screen.getByTestId('summary-score')).toHaveTextContent('100%')
      expect(screen.queryByTestId('drill-misses')).toBeNull()
    })

    it('is there for basic-strategy misses too', () => {
      playTenMissing([0])
      expect(screen.getByTestId('drill-misses')).toHaveTextContent('Drill this hand again')
    })

    it('offers what is still wrong after the round of misses, and "Again" goes back to a full round', () => {
      const missed = playTenMissing([2, 7])
      const unique = new Set(missed.map(spotKey))
      fireEvent.click(screen.getByTestId('drill-misses'))
      // Miss the first again, get the rest right.
      for (let i = 0; i < unique.size; i++) {
        answerShownHand(i === 0)
        fireEvent.click(screen.getByTestId('next-question'))
      }
      expect(screen.getByTestId('drill-misses')).toHaveTextContent('Drill this hand again')
      fireEvent.click(screen.getByTestId('summary-again'))
      expect(screen.getByTestId('question-progress')).toHaveTextContent('Question 1/10')
    })

    it('records a round of one or two misses, so its right answers are paid', () => {
      const recordSpy = vi.fn()
      useStatsStore.setState({ recordSession: recordSpy })
      playTenMissing([3])
      expect(recordSpy).toHaveBeenCalledTimes(1)
      fireEvent.click(screen.getByTestId('drill-misses'))
      answerShownHand(false)
      fireEvent.click(screen.getByTestId('next-question'))
      expect(recordSpy).toHaveBeenCalledTimes(2)
      expect(recordSpy.mock.calls[1][0]).toMatchObject({ totalQuestions: 1, correctAnswers: 1 })
    })

    it('marks the round of misses in what it records, so its score is not taken for a result', () => {
      const recordSpy = vi.fn()
      useStatsStore.setState({ recordSession: recordSpy })
      playTenMissing([3])
      fireEvent.click(screen.getByTestId('drill-misses'))
      answerShownHand(false)
      fireEvent.click(screen.getByTestId('next-question'))
      // "Again" from that summary is an ordinary round of ten once more.
      fireEvent.click(screen.getByTestId('summary-again'))
      for (let i = 0; i < 10; i++) {
        answerShownHand(false)
        fireEvent.click(screen.getByTestId('next-question'))
      }
      expect(recordSpy).toHaveBeenCalledTimes(3)
      const details = recordSpy.mock.calls.map(c => c[0].details as DeviationDetails)
      expect(details[0].redo).toBeUndefined()
      expect(details[1].redo).toBe(true)
      expect(details[2].redo).toBeUndefined()
    })

    it('leaves a focus round from Analytics a focus round', () => {
      useAppStore.setState({ flashFocus: ['16 vs 10'] })
      render(<DeviationTraining />)
      fireEvent.click(within(screen.getByRole('group', { name: 'Number of questions' })).getByText('10'))
      fireEvent.click(screen.getByTestId('start-training'))
      for (let i = 0; i < 10; i++) {
        // Hit is wrong for some counts and right for others; either way the round ends.
        fireEvent.click(screen.getByTestId('action-hit'))
        fireEvent.click(screen.getByTestId('next-question'))
      }
      const drill = screen.queryByTestId('drill-misses')
      if (!drill) return
      fireEvent.click(drill)
      // The per-hand tally belongs to the focus round, not to the misses.
      while (!screen.queryByTestId('round-summary')) {
        fireEvent.click(screen.getByTestId('action-hit'))
        fireEvent.click(screen.getByTestId('next-question'))
      }
      expect(screen.queryByTestId('focus-results')).toBeNull()
      fireEvent.click(screen.getByTestId('focus-again'))
      expect(screen.getByTestId('question-progress')).toHaveTextContent('Question 1/10')
    })
  })

  describe('focus drill from Analytics', () => {
    const FOCUS = ['16 vs 10', 'Insurance']

    it('opens on the named hands instead of the level picker', () => {
      useAppStore.setState({ flashFocus: FOCUS })
      render(<DeviationTraining />)
      expect(screen.getByText('Focus: your weakest hands')).toBeInTheDocument()
      const hands = screen.getByTestId('focus-hands')
      expect(within(hands).getByText('16 vs 10')).toBeInTheDocument()
      expect(within(hands).getByText('Insurance')).toBeInTheDocument()
      expect(screen.queryByRole('group', { name: 'Level' })).not.toBeInTheDocument()
      expect(screen.getByTestId('start-training')).toHaveTextContent('Drill these hands')
    })

    it('asks only those hands, records them, and reports per hand', () => {
      const recordSpy = vi.fn()
      useStatsStore.setState({ recordSession: recordSpy })
      useAppStore.setState({ flashFocus: FOCUS })
      render(<DeviationTraining />)
      fireEvent.click(within(screen.getByRole('group', { name: 'Number of questions' })).getByText('10'))
      fireEvent.click(screen.getByTestId('start-training'))

      for (let i = 0; i < 10; i++) {
        const hand = screen.getByTestId('player-hand').textContent
        const dealer = screen.getByTestId('dealer-card').textContent
        // "16 vs 10" or Insurance ("Any" vs A) — nothing else.
        expect(`${hand} vs ${dealer}`).toMatch(/^(16 vs 10|Any vs A)$/)
        expect(screen.getByTestId('true-count')).toBeInTheDocument()
        // The insurance card has its own two answers and no play among them.
        const insurance = hand === 'Any'
        expect(screen.queryByTestId('action-hit') === null).toBe(insurance)
        fireEvent.click(screen.getByTestId(insurance ? 'action-noinsurance' : 'action-stand'))
        if (insurance) {
          const tc = Number(screen.getByTestId('true-count').textContent)
          expect(screen.getByTestId('feedback-result')).toHaveTextContent(tc >= 3 ? 'Wrong!' : 'Correct!')
          expect(screen.getByTestId('right-play')).toHaveTextContent(tc >= 3 ? 'Insurance' : 'No insurance')
        }
        fireEvent.click(screen.getByTestId('next-question'))
      }

      // Paid and recorded at the summary, like every other round.
      expect(screen.getByTestId('summary-title')).toBeInTheDocument()
      expect(recordSpy).toHaveBeenCalledTimes(1)
      const details = recordSpy.mock.calls[0][0].details as DeviationDetails
      expect(Object.keys(details.perDeviation).sort()).toEqual([...FOCUS].sort())
      expect(details.perDeviation['16 vs 10'].correct + details.perDeviation['16 vs 10'].incorrect).toBe(5)

      const results = screen.getByTestId('focus-results')
      expect(within(results).getByText('16 vs 10')).toBeInTheDocument()
      expect(within(results).getByText('Insurance')).toBeInTheDocument()
      expect(screen.getByTestId('focus-again')).toBeInTheDocument()
    })

    it('sets the 16 vs 10 stand index at a no-surrender table and says so', () => {
      useAppStore.setState({ flashFocus: ['16 vs 10'] })
      render(<DeviationTraining />)
      fireEvent.click(screen.getByTestId('start-training'))
      expect(screen.getByTestId('no-surrender')).toHaveTextContent('No surrender at this table')
      expect(screen.getByTestId('action-surrender')).toBeDisabled()
    })

    it('can be dropped for the ordinary drill', () => {
      useAppStore.setState({ flashFocus: FOCUS })
      render(<DeviationTraining />)
      fireEvent.click(screen.getByTestId('focus-clear'))
      expect(screen.getByRole('group', { name: 'Level' })).toBeInTheDocument()
      expect(useAppStore.getState().flashFocus).toBeNull()
    })

    it('ignores names that are not drillable and falls back when none are', () => {
      useAppStore.setState({ flashFocus: ['no such hand'] })
      render(<DeviationTraining />)
      expect(screen.getByRole('group', { name: 'Level' })).toBeInTheDocument()
    })

    it('clears the hand-off when the screen is left', () => {
      useAppStore.setState({ flashFocus: FOCUS })
      const { unmount } = render(<DeviationTraining />)
      unmount()
      expect(useAppStore.getState().flashFocus).toBeNull()
    })
  })
})

/**
 * The level the setup opens on follows the plan. A learner on the Deviations
 * stage used to be dropped on Basic Strategy, score 100% three times and see
 * the plan still at 0 of 3 — basic sessions do not count for that stage.
 */
describe('the level Flashcards opens on', () => {
  const pressed = (name: string) => screen.getByRole('button', { name }).getAttribute('aria-pressed')

  beforeEach(() => {
    localStorage.clear()
    useStatsStore.setState({ sessions: [] })
    useAppStore.setState({ selectedRules: { ...DEFAULT_RULES, dealerHitsSoft17: false }, flashFocus: null })
  })

  it('is Basic Strategy for a learner who is still on it', () => {
    localStorage.setItem('bjt_placement', 'basic-strategy')
    render(<DeviationTraining />)
    expect(pressed('Basic Strategy')).toBe('true')
  })

  it('is Basic Strategy when there is no plan yet', () => {
    render(<DeviationTraining />)
    expect(pressed('Basic Strategy')).toBe('true')
  })

  it('is Deviations once the plan has reached the Deviations stage', () => {
    localStorage.setItem('bjt_placement', 'deviations')
    render(<DeviationTraining />)
    expect(pressed('Deviations')).toBe('true')
    expect(pressed('Basic Strategy')).toBe('false')
  })

  it('stays the learner’s to change', () => {
    localStorage.setItem('bjt_placement', 'deviations')
    render(<DeviationTraining />)
    fireEvent.click(screen.getByRole('button', { name: 'Basic Strategy' }))
    expect(pressed('Basic Strategy')).toBe('true')
  })
})

/**
 * `data-drill-run` is what tells the back bar to give up its row on a phone
 * held sideways (see `BackToMenu`). It has to be there for the whole run and
 * must not be there on the setup screen, which keeps the arrow home.
 */
describe('DeviationTraining — marks a running drill for the sideways-phone layout', () => {
  it('is unmarked on the setup screen and marked on question and feedback', () => {
    const { container } = render(<DeviationTraining />)
    expect(container.querySelector('[data-drill-run]')).toBeNull()

    fireEvent.click(screen.getByTestId('start-training'))
    expect(container.querySelector('[data-drill-run]')).not.toBeNull()

    fireEvent.click(container.querySelector('button[data-testid^="action-"]:not([disabled])')!)
    expect(screen.getByTestId('next-question')).toBeInTheDocument()
    expect(container.querySelector('[data-drill-run]')).not.toBeNull()
  })
})

describe('DeviationTraining — the setup screen can always reach its start button', () => {
  it('puts the panel in its own scrolling box inside a frame that may shrink', () => {
    useAppStore.setState({ flashFocus: null })
    render(<DeviationTraining />)
    const scroller = screen.getByTestId('flash-settings-scroller')
    expect(scroller.className).toContain('overflow-y-auto')
    expect(scroller.className).toContain('min-h-0')
    expect(scroller.parentElement?.className).toContain('min-h-0')
    expect(scroller.contains(screen.getByTestId('start-training'))).toBe(true)
    // Centred by its own margin, not by the frame: a centred child that is
    // taller than the frame has its top cut off with nothing to scroll to.
    expect(scroller.className).not.toContain('justify-center')
  })
})

describe('DeviationTraining — names and rules that used to get lost', () => {
  beforeEach(() => {
    useAppStore.setState({ selectedRules: { ...DEFAULT_RULES, dealerHitsSoft17: false }, flashFocus: null })
  })

  it('shows the focus hands through the same label as Analytics', () => {
    useAppStore.setState({ flashFocus: ['15 vs 10 (surrender)', 'Insurance'] })
    render(<DeviationTraining />)
    const hands = screen.getByTestId('focus-hands')
    // The bracket is the translated play ("Surrender" in English), not the stored "(surrender)".
    expect(within(hands).getByText('15 vs 10 (Surrender)')).toBeInTheDocument()
  })

  it('the summary says which missed hands were asked at a no-surrender table', () => {
    useAppStore.setState({ flashFocus: ['16 vs 10'] })
    render(<DeviationTraining />)
    fireEvent.click(within(screen.getByRole('group', { name: 'Number of questions' })).getByText('10'))
    fireEvent.click(screen.getByTestId('start-training'))
    for (let i = 0; i < 10; i++) {
      // Double is never right for 16 v 10: ten misses.
      fireEvent.click(screen.getByTestId('action-double'))
      fireEvent.click(screen.getByTestId('next-question'))
    }
    expect(screen.getByTestId('round-summary')).toHaveTextContent(/TC [+−-]\d+ · no surrender/)
  })
})
