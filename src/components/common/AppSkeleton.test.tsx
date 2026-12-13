import '../../i18n'
import enMessages from '../../i18n/messages/en.json'
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { AppSkeleton } from './AppSkeleton'

afterEach(cleanup)

describe('AppSkeleton', () => {
  it('announces a load to a screen reader, with a sentence and not a silence', () => {
    render(<AppSkeleton />)
    const status = screen.getByRole('status')
    expect(status).toHaveAttribute('aria-busy', 'true')
    expect(status).toHaveAccessibleName(enMessages.common.loadingTraining)
  })

  it('says what is being waited for when the caller knows', () => {
    render(<AppSkeleton label="Signing you in" />)
    expect(screen.getByRole('status')).toHaveAccessibleName('Signing you in')
  })

  it('is there from the first render — an outline of the page does not wait to appear', () => {
    // Unlike the spinner, which holds back 220 ms so it cannot flash.
    render(<AppSkeleton />)
    expect(screen.getByTestId('app-skeleton')).toBeInTheDocument()
  })

  it('keeps the trainer’s geometry, so the real screen lands on it without a jump', () => {
    // The bar is `h-14` with the same border; the canvas is the same full
    // height. If the trainer's shell changes, this has to change with it.
    const { container } = render(<AppSkeleton />)
    const root = screen.getByTestId('app-skeleton')
    expect(root.className).toContain('h-dvh')
    expect(root.className).toContain('app-canvas')
    expect(container.querySelector('.h-14.border-b')).not.toBeNull()
  })

  it('uses the nav bar’s breakpoints: tabs from md, the menu button always', () => {
    // NavBar shows its tabs from `md` and only the menu button below it; the
    // skeleton drew five tab bones from `sm`, where no tab would follow.
    render(<AppSkeleton />)
    const tabs = screen.getByTestId('skeleton-tabs')
    expect(tabs.className).toContain('md:flex')
    expect(tabs.className).not.toContain('sm:flex')
    expect(screen.getByTestId('skeleton-menu')).toBeInTheDocument()
  })

  it('draws the body on the home screen’s frame, left-aligned', () => {
    const { container } = render(<AppSkeleton />)
    const frame = container.querySelector('[data-testid=home-outline] .grid')!
    expect(frame.className).toContain('max-w-3xl')
    expect(frame.className).toContain('lg:max-w-5xl')
    // Nothing in the body is centred by auto margins except the frame itself.
    expect(container.querySelector('[data-testid=home-outline] .mx-auto .mx-auto')).toBeNull()
  })

  it('hides the placeholder blocks from assistive technology', () => {
    render(<AppSkeleton />)
    const status = screen.getByRole('status')
    for (const child of Array.from(status.children)) expect(child).toHaveAttribute('aria-hidden')
  })
})
