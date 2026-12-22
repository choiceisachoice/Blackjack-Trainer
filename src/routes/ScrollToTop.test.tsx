import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, cleanup, fireEvent, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route, Link, useNavigate } from 'react-router-dom'
import { ScrollToTop } from './ScrollToTop'
import { beginPrerenderedBoot, endPrerenderedBoot } from '../boot/prerendered-boot'

let scrolls: { top?: number; behavior?: string }[] = []

beforeEach(() => {
  scrolls = []
  // jsdom has no layout, so window.scrollTo is a stub that records calls.
  vi.stubGlobal('scrollTo', (opts: { top?: number; behavior?: string }) => {
    scrolls.push(opts)
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function Terms() {
  const navigate = useNavigate()
  return (
    <>
      <Link to="/privacy">Privacy</Link>
      <button type="button" onClick={() => void navigate(-1)}>Back</button>
    </>
  )
}

function App({ initial = '/' }: { initial?: string }) {
  return (
    <MemoryRouter initialEntries={[initial]}>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Link to="/terms">Terms</Link>} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/privacy" element={<span>privacy</span>} />
      </Routes>
    </MemoryRouter>
  )
}

describe('ScrollToTop', () => {
  it('goes to the top when the route changes', () => {
    render(<App />)
    scrolls = []

    // The Terms link lives in the footer, so this is the real case: following
    // it from the bottom of a long page used to land at the bottom of the
    // legal document.
    fireEvent.click(screen.getByText('Terms'))
    expect(scrolls).toHaveLength(1)
    expect(scrolls[0].top).toBe(0)
  })

  it('jumps rather than animating', () => {
    // Smooth scrolling here would animate the reader away from content that is
    // already on screen, and it needs frames that may not run.
    render(<App />)
    scrolls = []
    fireEvent.click(screen.getByText('Terms'))
    expect(scrolls[0].behavior).toBe('auto')
  })

  it('fires once per navigation, not once per render', () => {
    const { rerender } = render(<App />)
    scrolls = []
    rerender(<App />)
    expect(scrolls).toHaveLength(0)
  })

  it('keeps working across several hops', () => {
    render(<App />)
    scrolls = []
    fireEvent.click(screen.getByText('Terms'))
    fireEvent.click(screen.getByText('Privacy'))
    expect(scrolls).toHaveLength(2)
    expect(scrolls.every(s => s.top === 0)).toBe(true)
  })

  it('leaves Back and Forward to the browser', () => {
    // Back from the Terms used to land at the top of the landing page, not
    // at the footer link the reader had followed: the browser's own
    // restoration was overridden on every pathname change.
    render(<App />)
    fireEvent.click(screen.getByText('Terms'))
    scrolls = []
    fireEvent.click(screen.getByText('Back'))
    expect(screen.getByText('Terms')).toBeInTheDocument()
    expect(scrolls).toHaveLength(0)

    // A link followed after that is a new page again.
    fireEvent.click(screen.getByText('Terms'))
    expect(scrolls).toHaveLength(1)
  })

  it('leaves the reader where they are when it mounts over a prerendered page', () => {
    // They have been reading since before the script ran, perhaps on
    // `/#pricing`. Being taken to the top is the page visibly reloading.
    beginPrerenderedBoot()
    try {
      render(<App />)
    } finally {
      endPrerenderedBoot()
    }
    expect(scrolls).toHaveLength(0)

    // And from the next navigation on it is the ordinary component again.
    fireEvent.click(screen.getByText('Terms'))
    expect(scrolls).toHaveLength(1)
  })

  it('renders nothing of its own', () => {
    const { container } = render(
      <MemoryRouter>
        <ScrollToTop />
      </MemoryRouter>,
    )
    expect(container.innerHTML).toBe('')
  })
})
