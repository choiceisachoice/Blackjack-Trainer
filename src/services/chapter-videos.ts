/** The channel's video that goes with a chapter of the theory. */
export interface ChapterVideo {
  /** The YouTube id. */
  id: string
  /** The video's title as it stands on YouTube, without its emoji. The videos are in English, so it is not translated. */
  title: string
  /** Length in seconds, as YouTube states it. */
  seconds: number
  /** The still, served from our own domain: nothing is asked of YouTube before a click. */
  image: string
}

/**
 * Which video belongs to which chapter, by the chapter's message-key stem.
 *
 * Deck estimation has none: there is no video about it yet. The stills are the
 * videos' own thumbnails, except for the true count and the deviations, whose
 * thumbnails are about something else; those show a frame of the video.
 */
export const CHAPTER_VIDEOS: Readonly<Record<string, ChapterVideo>> = {
  'what-is-counting': { id: 'By14NzXtJJ4', title: 'How Card Counting Really Works', seconds: 416, image: '/videos/card-counting.webp' },
  'hi-lo': { id: 'Q-_CWDzQWrY', title: 'Card Counting Starts With 3 Numbers: Hi-Lo, Step 1', seconds: 50, image: '/videos/hi-lo-system.webp' },
  'true-count': { id: 'FWyh8xq1yCM', title: 'True Count Explained: Same +6, Different Bet', seconds: 78, image: '/videos/true-count.webp' },
  'basic-strategy': { id: 'l40YDNoVwas', title: 'Blackjack Basic Strategy Explained: Every Square Has a Reason', seconds: 495, image: '/videos/basic-strategy.webp' },
  deviations: { id: '-fsOg95aAfg', title: '16 vs 10: The Hand Everyone Guesses On', seconds: 68, image: '/videos/deviations.webp' },
  'i18-fab4': { id: 'iJo2tYUl9J8', title: 'Why Card Counters Split Tens (And When You Should)', seconds: 82, image: '/videos/illustrious-18-fab-4.webp' },
  'bet-spread': { id: 'm4pFBuL-WYY', title: 'I Tested 7 Blackjack Betting Systems on a Million Hands', seconds: 487, image: '/videos/bet-spread.webp' },
}

/** A length as a player writes it: `6:56`. */
export function formatVideoLength(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** The player's address: YouTube's no-cookie host, started by the click that opened it. */
export function videoEmbedUrl(video: ChapterVideo): string {
  return `https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0`
}
