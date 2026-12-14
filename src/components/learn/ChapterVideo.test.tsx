import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ChapterVideo } from './ChapterVideo'

describe('ChapterVideo', () => {
  it('asks nothing of YouTube before the click', () => {
    const { container } = render(<ChapterVideo topicId="hi-lo" />)
    expect(container.querySelector('iframe')).toBeNull()
    for (const el of container.querySelectorAll('[src], [href]')) {
      expect(el.getAttribute('src') ?? el.getAttribute('href')).toMatch(/^\/videos\//)
    }
    expect(container.querySelector('img')).toHaveAttribute('src', '/videos/hi-lo-system.webp')
    expect(screen.getByTestId('chapter-video')).toHaveTextContent('0:50')
    expect(screen.getByTestId('chapter-video')).toHaveTextContent('Loads from YouTube when you press play.')
  })

  it('plays in place from the no-cookie host after the click', () => {
    const { container } = render(<ChapterVideo topicId="hi-lo" />)
    fireEvent.click(screen.getByRole('button', { name: /^Play video: Card Counting Starts/ }))
    const frame = container.querySelector('iframe')!
    expect(frame.src).toContain('https://www.youtube-nocookie.com/embed/Q-_CWDzQWrY')
    expect(frame.title).toContain('Hi-Lo')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('renders nothing for a chapter without a video', () => {
    const { container } = render(<ChapterVideo topicId="deck-estimation" />)
    expect(container).toBeEmptyDOMElement()
  })
})
