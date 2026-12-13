import { describe, it, expect, vi, afterEach } from 'vitest'
import { useState } from 'react'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { ModalBackdrop } from './ModalBackdrop'

afterEach(cleanup)

describe('ModalBackdrop', () => {
  it('closes on Escape', () => {
    const onClose = vi.fn()
    render(<ModalBackdrop onClose={onClose} testId="bd"><p>Inhalt</p></ModalBackdrop>)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('closes one layer per Escape when two dialogs are open', () => {
    const lower = vi.fn()
    const upper = vi.fn()
    render(<><ModalBackdrop onClose={lower}><button>a</button></ModalBackdrop><ModalBackdrop onClose={upper}><button>b</button></ModalBackdrop></>)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(upper).toHaveBeenCalledTimes(1)
    expect(lower).not.toHaveBeenCalled()
  })

  it('ignores other keys', () => {
    const onClose = vi.fn()
    render(<ModalBackdrop onClose={onClose}><p>Inhalt</p></ModalBackdrop>)
    fireEvent.keyDown(window, { key: 'Enter' })
    fireEvent.keyDown(window, { key: 'a' })
    expect(onClose).not.toHaveBeenCalled()
  })

  it('closes on a click that lands on the backdrop itself', () => {
    const onClose = vi.fn()
    render(<ModalBackdrop onClose={onClose} testId="bd"><p>Inhalt</p></ModalBackdrop>)
    fireEvent.click(screen.getByTestId('bd'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('does not close when the click is stopped inside the dialog', () => {
    // This is the contract the callers rely on: they wrap their panel in a div
    // with stopPropagation. If the backdrop ever closed on any click inside,
    // every button in every modal would dismiss it.
    const onClose = vi.fn()
    render(
      <ModalBackdrop onClose={onClose}>
        <div onClick={e => e.stopPropagation()}>
          <button>Bleiben</button>
        </div>
      </ModalBackdrop>,
    )
    fireEvent.click(screen.getByText('Bleiben'))
    expect(onClose).not.toHaveBeenCalled()
  })

  it('holds the page still while open and gives scrolling back on unmount', () => {
    const { unmount } = render(<ModalBackdrop onClose={() => {}}><p>Inhalt</p></ModalBackdrop>)
    expect(document.body.style.overflow).toBe('hidden')
    unmount()
    expect(document.body.style.overflow).not.toBe('hidden')
  })

  it('removes its key listener on unmount', () => {
    const onClose = vi.fn()
    const { unmount } = render(<ModalBackdrop onClose={onClose}><p>Inhalt</p></ModalBackdrop>)
    unmount()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
  })

  it('takes the z-index and scrolling from its caller', () => {
    render(<ModalBackdrop onClose={() => {}} z="z-[60]" scroll testId="bd"><p>Inhalt</p></ModalBackdrop>)
    const bd = screen.getByTestId('bd')
    expect(bd.className).toContain('z-[60]')
    expect(bd.className).toContain('overflow-y-auto')
  })

  it('gives the scrollbar\'s width back as padding while the page is held, so nothing jumps sideways', () => {
    // 1024 wide with a 15px scrollbar.
    const width = vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(window.innerWidth - 15)
    const { unmount } = render(<ModalBackdrop onClose={() => {}}><p>Inhalt</p></ModalBackdrop>)
    expect(document.body.style.paddingRight).toContain('15px')
    unmount()
    expect(document.body.style.paddingRight).toBe('')
    width.mockRestore()
  })

  it('adds no padding where the scrollbar takes no room', () => {
    const width = vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(window.innerWidth)
    render(<ModalBackdrop onClose={() => {}}><p>Inhalt</p></ModalBackdrop>)
    expect(document.body.style.paddingRight).toBe('')
    width.mockRestore()
  })

  it('arrives with the shared entrance', () => {
    render(<ModalBackdrop onClose={() => {}} testId="bd"><p>Inhalt</p></ModalBackdrop>)
    expect(screen.getByTestId('bd').className).toContain('modal-in')
  })

  it('keeps Tab inside the dialog and returns the focus to the opener on close', () => {
    function Page() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button onClick={() => setOpen(true)}>opener</button>
          {open && (
            <ModalBackdrop onClose={() => setOpen(false)}>
              <div onClick={e => e.stopPropagation()}><button>stay</button><button>leave</button></div>
            </ModalBackdrop>
          )}
        </>
      )
    }
    render(<Page />)
    screen.getByText('opener').focus()
    fireEvent.click(screen.getByText('opener'))
    expect(screen.getByText('stay')).toHaveFocus()
    screen.getByText('leave').focus()
    fireEvent.keyDown(screen.getByText('leave'), { key: 'Tab' })
    expect(screen.getByText('stay')).toHaveFocus()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.getByText('opener')).toHaveFocus()
  })
})
