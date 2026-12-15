import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LEARN_TOPICS } from './learn-topics'
import { CHAPTER_VIDEOS, formatVideoLength, videoEmbedUrl } from './chapter-videos'

describe('chapter videos', () => {
  it('belong to chapters that exist, each with its own video and a still that is there', () => {
    const ids = LEARN_TOPICS.map(t => t.id)
    for (const [topic, video] of Object.entries(CHAPTER_VIDEOS)) {
      expect(ids, topic).toContain(topic)
      expect(video.id).toMatch(/^[\w-]{11}$/)
      expect(existsSync(`public${video.image}`), video.image).toBe(true)
    }
    const videos = Object.values(CHAPTER_VIDEOS)
    expect(new Set(videos.map(v => v.id)).size).toBe(videos.length)
  })

  it('writes the length like a player', () => {
    expect(formatVideoLength(416)).toBe('6:56')
    expect(formatVideoLength(50)).toBe('0:50')
    expect(formatVideoLength(60)).toBe('1:00')
  })

  it('plays from a host the site’s security policy allows', () => {
    // Without the entry in frame-src the browser shows an empty box, and says
    // so only in its console.
    const csp = readFileSync('Caddyfile', 'utf8').match(/^\s*Content-Security-Policy "(.*)"$/m)![1]
    const frames = csp.split(';').map(s => s.trim()).find(s => s.startsWith('frame-src'))!
    expect(frames.split(' ')).toContain(new URL(videoEmbedUrl(CHAPTER_VIDEOS['basic-strategy'])).origin)
  })
})
