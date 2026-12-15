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
 * Only the channel's newer films (15 Dec 2026, the owner's call): the first
 * short clips were the channel's beginnings and are no longer linked. A
 * chapter without a newer film on its subject has no video until there is
 * one. The stills are the videos' own thumbnails.
 */
export const CHAPTER_VIDEOS: Readonly<Record<string, ChapterVideo>> = {
  'what-is-counting': { id: 'uDtpmgo8HRY', title: "What Really Happens When You Start Winning at Blackjack: The Casino's 6 Steps", seconds: 556, image: '/videos/card-counting.webp' },
  'basic-strategy': { id: '5cp-gAupvZw', title: 'Every Blackjack Hand, Ranked From Worst to Best: All 34 Starting Hands', seconds: 405, image: '/videos/basic-strategy.webp' },
  'bet-spread': { id: 'm4pFBuL-WYY', title: 'I Tested 7 Blackjack Betting Systems on a Million Hands', seconds: 488, image: '/videos/bet-spread.webp' },
}

/** A length as a player writes it: `6:56`. */
export function formatVideoLength(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** The player's address: YouTube's no-cookie host, started by the click that opened it. */
export function videoEmbedUrl(video: ChapterVideo): string {
  return `https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0`
}
