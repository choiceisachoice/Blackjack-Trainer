import { describe, it, expect, afterEach } from 'vitest'
import { useRef, useState } from 'react'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { useFocusTrap } from './use-focus-trap'

afterEach(cleanup)

function Dialog({ auto = false }: { auto?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(ref)
  return (
    <div ref={ref} data-testid="dialog">
      <button>first</button>
      <button disabled>off</button>
      <button autoFocus={auto}>last</button>
    </div>
  )
}

function Page({ auto = false, removeOpener = false }: { auto?: boolean; removeOpener?: boolean }) {
  const [open, setOpen] = useState(false)
  const [gone, setGone] = useState(false)
  return (
    <>
      {!gone && <button onClick={() => { setOpen(true) }}>opener</button>}
      <button>behind</button>
      {open && <Dialog auto={auto} />}
      <button onClick={() => { if (removeOpener) setGone(true); setOpen(false) }}>close</button>
    </>
  )
}

const tab = (shiftKey = false) => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Tab', shiftKey })

describe('useFocusTrap', () => {
  it('moves the focus into the dialog when nothing inside has it', () => {
    render(<Page />)
    screen.getByText('opener').focus()
    fireEvent.click(screen.getByText('opener'))
    expect(screen.getByText('first')).toHaveFocus()
  })

  it('leaves the focus where the dialog put it', () => {
    render(<Page auto />)
    fireEvent.click(screen.getByText('opener'))
    expect(screen.getByText('last')).toHaveFocus()
  })

  it('wraps Tab from the last control to the first and Shift+Tab back, skipping what is disabled', () => {
    render(<Page />)
    fireEvent.click(screen.getByText('opener'))
    screen.getByText('last').focus()
    tab()
    expect(screen.getByText('first')).toHaveFocus()
    tab(true)
    expect(screen.getByText('last')).toHaveFocus()
  })

  it('brings a Tab from behind the dialog back inside', () => {
    render(<Page />)
    fireEvent.click(screen.getByText('opener'))
    screen.getByText('behind').focus()
    tab()
    expect(screen.getByText('first')).toHaveFocus()
  })

  it('returns the focus to the opener on close', () => {
    render(<Page />)
    screen.getByText('opener').focus()
    fireEvent.click(screen.getByText('opener'))
    fireEvent.click(screen.getByText('close'))
    expect(screen.getByText('opener')).toHaveFocus()
  })

  it('forces nothing when the opener has left the page', () => {
    render(<Page removeOpener />)
    screen.getByText('opener').focus()
    fireEvent.click(screen.getByText('opener'))
    fireEvent.click(screen.getByText('close'))
    expect(document.body).toHaveFocus()
  })

  it('lets only the topmost of two dialogs answer', () => {
    render(<><Dialog /><div data-testid="top"><Top /></div></>)
    screen.getByText('first').focus()
    tab()
    expect(screen.getByText('top-first')).toHaveFocus()
  })
})

function Top() {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(ref)
  return <div ref={ref}><button>top-first</button><button>top-last</button></div>
}
