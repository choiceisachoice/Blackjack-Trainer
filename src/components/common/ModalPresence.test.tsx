import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ModalBackdrop } from './ModalBackdrop'
import { ModalPresence } from './ModalPresence'
import { MODAL_EXIT_MS } from './modal-closing'

const motion = vi.hoisted(() => ({ calm: false }))
vi.mock('framer-motion', async original => ({
  ...(await original<typeof import('framer-motion')>()),
  useReducedMotion: () => motion.calm,
}))

beforeEach(() => { motion.calm = false; vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

function Page({ onAnswer = () => {} }: { onAnswer?: () => void }) {
  const [item, setItem] = useState<string | null>(null)
  return (
    <>
      <button onClick={() => setItem('three sessions')}>opener</button>
      <ModalPresence open={item !== null}>
        <ModalBackdrop onClose={() => setItem(null)} testId="bd">
          <div onClick={e => e.stopPropagation()}>
            <p>{item ?? 'nothing'}</p>
            <button onClick={() => { onAnswer(); setItem(null) }}>answer</button>
          </div>
        </ModalBackdrop>
      </ModalPresence>
    </>
  )
}

function openIt() {
  screen.getByText('opener').focus()
  fireEvent.click(screen.getByText('opener'))
}

describe('ModalPresence', () => {
  it('draws nothing while closed and the dialog at once when it opens', () => {
    render(<Page />)
    expect(screen.queryByTestId('bd')).toBeNull()
    openIt()
    expect(screen.getByTestId('bd').className).toContain('modal-in')
  })

  it('acts at once, then fades the dialog as it was and takes it away', () => {
    const onAnswer = vi.fn()
    render(<Page onAnswer={onAnswer} />)
    openIt()
    fireEvent.click(screen.getByText('answer'))
    // The answer has been given and the page is free in the same frame …
    expect(onAnswer).toHaveBeenCalledTimes(1)
    expect(document.body.style.overflow).not.toBe('hidden')
    expect(screen.getByText('opener')).toHaveFocus()
    // … while the dialog fades, with the words it was answered on.
    const fading = screen.getByTestId('bd')
    expect(fading.className).toContain('modal-out')
    expect(fading).toHaveAttribute('inert')
    expect(fading).toHaveTextContent('three sessions')
    act(() => { vi.advanceTimersByTime(MODAL_EXIT_MS) })
    expect(screen.queryByTestId('bd')).toBeNull()
  })

  it('a second click during the fade does nothing', () => {
    const onAnswer = vi.fn()
    render(<Page onAnswer={onAnswer} />)
    openIt()
    fireEvent.click(screen.getByText('answer'))
    fireEvent.click(screen.getByText('answer'))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onAnswer).toHaveBeenCalledTimes(1)
  })

  it('opened again during the fade it is a new dialog and stays', () => {
    render(<Page />)
    openIt()
    fireEvent.keyDown(window, { key: 'Escape' })
    openIt()
    act(() => { vi.advanceTimersByTime(MODAL_EXIT_MS * 3) })
    expect(screen.getByTestId('bd').className).toContain('modal-in')
    expect(screen.getByText('answer')).toHaveFocus()
  })

  it('is gone at once with reduced motion', () => {
    motion.calm = true
    render(<Page />)
    openIt()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('bd')).toBeNull()
  })
})
