import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ChapterVideo } from './ChapterVideo'

describe('ChapterVideo', () => {
  it('asks nothing of YouTube before the click', () => {
    const { container } = render(<ChapterVideo topicId="basic-strategy" />)
    expect(container.querySelector('iframe')).toBeNull()
    for (const el of container.querySelectorAll('[src], [href]')) {
      expect(el.getAttribute('src') ?? el.getAttribute('href')).toMatch(/^\/videos\//)
    }
    expect(container.querySelector('img')).toHaveAttribute('src', '/videos/basic-strategy.webp')
    expect(screen.getByTestId('chapter-video')).toHaveTextContent('6:45')
    expect(screen.getByTestId('chapter-video')).toHaveTextContent('Loads from YouTube when you press play.')
  })

  it('plays in place from the no-cookie host after the click', () => {
    const { container } = render(<ChapterVideo topicId="basic-strategy" />)
    fireEvent.click(screen.getByRole('button', { name: /^Play video: Every Blackjack Hand, Ranked/ }))
    const frame = container.querySelector('iframe')!
    expect(frame.src).toContain('https://www.youtube-nocookie.com/embed/5cp-gAupvZw')
    expect(frame.title).toContain('34 Starting Hands')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('renders nothing for a chapter without a video', () => {
    const { container } = render(<ChapterVideo topicId="hi-lo" />)
    expect(container).toBeEmptyDOMElement()
  })
})
