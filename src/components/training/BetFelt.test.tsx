import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { BetFelt, type BetFeltProps } from './BetFelt'
import type { BetQuestion } from './bet-model'

const RC_Q: BetQuestion = { type: 'C', tableMin: 25, rc: 6, remainingDecks: 2, shoeDecks: 2, tc: 3, correctBet: 100 }
const TC_Q: BetQuestion = { type: 'B', tableMin: 15, rc: 0, remainingDecks: 1, shoeDecks: 3, tc: 2, correctBet: 30 }

function props(over: Partial<BetFeltProps> = {}): BetFeltProps {
  return {
    question: RC_Q, bet: 0, placed: [],
    onChip: vi.fn(), onUndo: vi.fn(), onClear: vi.fn(), onPlace: vi.fn(),
    tcAnswer: null, onTcAnswer: vi.fn(), answer: null, onNext: vi.fn(), last: false,
    ...over,
  }
}

describe('BetFelt — the open question', () => {
  it('shows what the question gives, the table minimum and the shoe', () => {
    render(<BetFelt {...props()} />)
    expect(screen.getByTestId('running-count')).toHaveTextContent('+6')
    expect(screen.getByTestId('remaining-decks')).toHaveTextContent('~2')
    expect(screen.queryByTestId('true-count')).toBeNull()
    expect(screen.getByTestId('table-min')).toHaveTextContent('$25')
    expect(screen.getByTestId('discard-stack')).toBeInTheDocument()
    expect(screen.getByTestId('bet-felt')).toBeInTheDocument()
  })

  it('asks for the true count on a type-C question, and only there', () => {
    const onTc = vi.fn()
    const { rerender } = render(<BetFelt {...props({ onTcAnswer: onTc })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Increase true count' }))
    expect(onTc).toHaveBeenCalledWith(0.5)
    rerender(<BetFelt {...props({ question: TC_Q })} />)
    expect(screen.queryByTestId('tc-input')).toBeNull()
    expect(screen.getByTestId('true-count')).toHaveTextContent('+2')
  })

  it('hands chips, undo, clear and the bet to its owner', () => {
    const p = props({ bet: 125, placed: [100, 25] })
    render(<BetFelt {...p} />)
    fireEvent.click(screen.getByTestId('chip-500'))
    expect(p.onChip).toHaveBeenCalledWith(500)
    fireEvent.click(screen.getByTestId('undo-chip'))
    fireEvent.click(screen.getByTestId('clear-bet'))
    fireEvent.click(screen.getByTestId('place-bet'))
    expect(p.onUndo).toHaveBeenCalled()
    expect(p.onClear).toHaveBeenCalled()
    expect(p.onPlace).toHaveBeenCalled()
    expect(screen.getByTestId('your-bet')).toHaveTextContent('$125')
  })

  it('has nothing to undo or place before a chip is down', () => {
    render(<BetFelt {...props()} />)
    expect(screen.getByTestId('undo-chip')).toBeDisabled()
    expect(screen.getByTestId('clear-bet')).toBeDisabled()
    expect(screen.getByTestId('place-bet')).toBeDisabled()
  })
})

describe('BetFelt — the answer', () => {
  it('a right bet: one circle, the reason, the way on; the felt is outlined green', () => {
    const onNext = vi.fn()
    render(<BetFelt {...props({ answer: { question: RC_Q, bet: 100, tcAnswer: 3, correct: true }, onNext })} />)
    expect(screen.getByTestId('feedback-result')).toHaveTextContent('Correct!')
    expect(screen.queryByTestId('right-bet')).toBeNull()
    expect(screen.getByTestId('tc-revealed')).toHaveTextContent('+3')
    expect(screen.getByTestId('feedback-explanation')).toHaveTextContent('TC +3: 4 units × $25 = $100')
    expect(screen.queryByTestId('bet-rack')).toBeNull()
    fireEvent.click(screen.getByTestId('next-question'))
    expect(onNext).toHaveBeenCalled()
  })

  it('a wrong bet: the bet and the right one side by side, the miscounted true count worked out', () => {
    render(<BetFelt {...props({ answer: { question: RC_Q, bet: 400, tcAnswer: 2, correct: false } })} />)
    expect(screen.getByTestId('feedback-result')).toHaveTextContent('Wrong!')
    expect(screen.getByTestId('your-bet')).toHaveTextContent('$400')
    expect(screen.getByTestId('right-bet')).toHaveTextContent('$100')
    expect(screen.getByTestId('tc-result')).toHaveTextContent('You said +2 · RC +6 ÷ 2 decks = +3')
  })
})

describe('BetFelt — the true-count field (type C)', () => {
  /** Types text the way a keyboard does: one character at a time, each through the field. */
  function type(text: string) {
    const input = screen.getByTestId('tc-input') as HTMLInputElement
    for (let i = 1; i <= text.length; i++) fireEvent.change(input, { target: { value: text.slice(0, i) } })
    return input
  }

  it('starts empty, so a count of 0 is not answered by itself', () => {
    render(<BetFelt {...props()} />)
    expect((screen.getByTestId('tc-input') as HTMLInputElement).value).toBe('')
  })

  it('takes a typed negative count: "-1" stays "-1" and is reported as -1', () => {
    // It became "01" and was graded as +1: the field wrote 0 back for the lone minus.
    const onTcAnswer = vi.fn()
    render(<BetFelt {...props({ onTcAnswer })} />)
    const input = type('-1')
    expect(input.value).toBe('-1')
    expect(onTcAnswer).toHaveBeenLastCalledWith(-1)
    // The lone minus on the way there was "no number yet", not 0.
    expect(onTcAnswer).toHaveBeenNthCalledWith(1, null)
  })

  it('takes "-2.5", a decimal comma, a typographic minus and no leading zero', () => {
    const onTcAnswer = vi.fn()
    render(<BetFelt {...props({ onTcAnswer })} />)
    expect(type('-2.5').value).toBe('-2.5')
    expect(onTcAnswer).toHaveBeenLastCalledWith(-2.5)
    fireEvent.change(screen.getByTestId('tc-input'), { target: { value: '−1,5' } })
    expect((screen.getByTestId('tc-input') as HTMLInputElement).value).toBe('-1,5')
    expect(onTcAnswer).toHaveBeenLastCalledWith(-1.5)
    fireEvent.change(screen.getByTestId('tc-input'), { target: { value: '' } })
    expect(type('12').value).toBe('12')
    expect(type('3.5').value).toBe('3.5')
    expect(onTcAnswer).toHaveBeenLastCalledWith(3.5)
  })

  it('is a text field with the decimal keypad, not a number input that eats the sign', () => {
    render(<BetFelt {...props()} />)
    const input = screen.getByTestId('tc-input')
    expect(input).toHaveAttribute('type', 'text')
    expect(input).toHaveAttribute('inputmode', 'decimal')
  })

  it('reaches a negative count without a minus key: the steppers work from the empty field, the sign button turns it', () => {
    const onTcAnswer = vi.fn()
    render(<BetFelt {...props({ onTcAnswer })} />)
    fireEvent.click(screen.getByTestId('tc-minus'))
    expect((screen.getByTestId('tc-input') as HTMLInputElement).value).toBe('-0.5')
    fireEvent.click(screen.getByTestId('tc-minus'))
    expect(onTcAnswer).toHaveBeenLastCalledWith(-1)
    fireEvent.click(screen.getByTestId('tc-plus'))
    fireEvent.click(screen.getByTestId('tc-plus'))
    fireEvent.click(screen.getByTestId('tc-plus'))
    expect(onTcAnswer).toHaveBeenLastCalledWith(0.5)
    // iOS's decimal keypad: type the digits, then turn the sign.
    fireEvent.change(screen.getByTestId('tc-input'), { target: { value: '2' } })
    fireEvent.click(screen.getByTestId('tc-sign'))
    expect((screen.getByTestId('tc-input') as HTMLInputElement).value).toBe('-2')
    expect(onTcAnswer).toHaveBeenLastCalledWith(-2)
    fireEvent.click(screen.getByTestId('tc-sign'))
    expect(onTcAnswer).toHaveBeenLastCalledWith(2)
  })

  it('says how the count is rounded, where it is asked', () => {
    render(<BetFelt {...props()} />)
    expect(screen.getByTestId('tc-rule')).toHaveTextContent('To the nearest half')
  })

  it('keeps the bet button shut until the answer is complete', () => {
    const { rerender } = render(<BetFelt {...props({ bet: 100, placed: [100], canPlace: false })} />)
    expect(screen.getByTestId('place-bet')).toBeDisabled()
    rerender(<BetFelt {...props({ bet: 100, placed: [100], canPlace: true, tcAnswer: 3 })} />)
    expect(screen.getByTestId('place-bet')).toBeEnabled()
  })
})

describe('BetFelt — the bet circle answers for the bet alone', () => {
  it('a right bet on a wrong true count: the circle is green, no second "right bet", the count line says what was wrong', () => {
    // It was ringed red beside a green "Right bet" of the same amount.
    render(<BetFelt {...props({ answer: { question: RC_Q, bet: 100, tcAnswer: 2, correct: false } })} />)
    expect(screen.getByTestId('feedback-result')).toHaveTextContent('Wrong!')
    expect(screen.queryByTestId('right-bet')).toBeNull()
    const mine = screen.getByTestId('your-bet')
    expect(mine.querySelector('b')?.className).toContain('text-success')
    expect(mine.innerHTML).toContain('border-success')
    expect(mine.innerHTML).not.toContain('border-error')
    expect(screen.getByTestId('tc-result')).toHaveTextContent('You said +2')
  })

  it('a wrong bet stays red with the right one beside it', () => {
    render(<BetFelt {...props({ answer: { question: RC_Q, bet: 400, tcAnswer: 3, correct: false } })} />)
    expect(screen.getByTestId('your-bet').querySelector('b')?.className).toContain('text-error')
    expect(screen.getByTestId('right-bet')).toBeInTheDocument()
  })
})

describe('BetFelt — the big stack and the limit sign', () => {
  it('puts the minimum on a sign of its own', () => {
    render(<BetFelt {...props()} />)
    expect(screen.getByTestId('limit-sign')).toHaveTextContent('Table Minimum$25')
  })

  it('builds the bet from its chips, the amount on the top one, six at most', () => {
    const { rerender } = render(<BetFelt {...props({ bet: 130, placed: [100, 25, 5] })} />)
    const stack = () => screen.getByTestId('bet-stack')
    expect(stack().querySelectorAll('svg')).toHaveLength(3)
    expect([...stack().querySelectorAll('text')].map(t => t.textContent)).toEqual(['$130'])
    rerender(<BetFelt {...props({ bet: 24, placed: [5, 5, 5, 5] })} />)
    expect(stack().querySelectorAll('svg')).toHaveLength(6)
    rerender(<BetFelt {...props()} />)
    expect(screen.queryByTestId('bet-stack')).toBeNull()
  })
})

describe('BetFelt — a chip clicked with the mouse', () => {
  it('gives the focus back, so Enter is free for the bet; pressed from the keyboard it keeps it', () => {
    render(<BetFelt {...props()} />)
    const chip = screen.getByTestId('chip-5')
    chip.focus()
    fireEvent.click(chip, { detail: 1 }) // a pointer click
    expect(document.activeElement).not.toBe(chip)
    chip.focus()
    fireEvent.click(chip, { detail: 0 }) // Enter or Space on the focused chip
    expect(document.activeElement).toBe(chip)
  })
})
