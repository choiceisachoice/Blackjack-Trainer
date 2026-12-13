import { describe, it, expect, afterEach } from 'vitest'
import { useState } from 'react'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { useScrollParentToTop } from './use-scroll-parent-to-top'

afterEach(cleanup)

function Step({ name }: { name: string }) {
  const ref = useScrollParentToTop<HTMLDivElement>()
  return <div ref={ref}>{name}</div>
}

function Flow() {
  const [step, setStep] = useState(1)
  return (
    <div data-testid="scroller">
      <div data-testid="inner">
        {step === 1 ? <Step key="1" name="one" /> : <Step key="2" name="two" />}
        <button onClick={() => setStep(2)}>next</button>
      </div>
    </div>
  )
}

describe('useScrollParentToTop', () => {
  it('puts the scroller back to the top when the next step mounts', () => {
    render(<Flow />)
    const scroller = screen.getByTestId('scroller')
    // The learner scrolled down to reach the button.
    scroller.scrollTop = 101
    fireEvent.click(screen.getByText('next'))
    expect(screen.getByText('two')).toBeInTheDocument()
    expect(scroller.scrollTop).toBe(0)
  })

  it('resets the screen after the steps only when a step came before it', () => {
    function Home() {
      const ref = useScrollParentToTop<HTMLDivElement>('after-step')
      return <div ref={ref}>home</div>
    }
    function App() {
      const [at, setAt] = useState<'step' | 'home' | 'mode'>('step')
      return (
        <div data-testid="scroller">
          <div>
            {at === 'step' && <Step name="question" />}
            {at === 'home' && <Home />}
            <button onClick={() => setAt('home')}>home</button>
            <button onClick={() => setAt('mode')}>mode</button>
          </div>
        </div>
      )
    }
    render(<App />)
    const scroller = screen.getByTestId('scroller')

    // From the last question to home: starts at the top.
    scroller.scrollTop = 300
    fireEvent.click(screen.getByText('home'))
    expect(scroller.scrollTop).toBe(0)

    // Into a mode and back: the shell has put the scroll where it belongs
    // (700, the place Back returns to). Home must leave it there.
    fireEvent.click(screen.getByText('mode'))
    scroller.scrollTop = 700
    fireEvent.click(screen.getByText('home'))
    expect(scroller.scrollTop).toBe(700)
  })

  it('leaves a scroller alone that the screen is not inside', () => {
    render(<><div data-testid="other" /><Flow /></>)
    const other = screen.getByTestId('other')
    other.scrollTop = 50
    fireEvent.click(screen.getByText('next'))
    expect(other.scrollTop).toBe(50)
  })
})
