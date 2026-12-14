import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Play } from 'lucide-react'
import { CHAPTER_VIDEOS, formatVideoLength, videoEmbedUrl } from '../../services/chapter-videos'

/**
 * The channel's video for a chapter: a still from our own domain, and the
 * player only after a click.
 *
 * The player is YouTube's, and loading it hands YouTube the reader's IP
 * address. So the page asks nothing of YouTube until someone presses play, and
 * the line under the still says what pressing it does; the privacy policy says
 * the same.
 *
 * Renders nothing for a chapter without a video.
 *
 * @param topicId - The chapter's message-key stem
 */
export function ChapterVideo({ topicId }: { topicId: string }) {
  const { t, i18n } = useTranslation()
  const [playing, setPlaying] = useState(false)
  const video = CHAPTER_VIDEOS[topicId]
  if (!video) return null

  return (
    <figure className="my-6" data-testid="chapter-video">
      <div className="relative aspect-video rounded-xl overflow-hidden border border-contrast/10 bg-black">
        {playing ? (
          <iframe
            src={videoEmbedUrl(video)}
            title={video.title}
            className="absolute inset-0 w-full h-full"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            aria-label={t('learn.video.play', { title: video.title })}
            className="group absolute inset-0 w-full h-full cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold"
          >
            <img src={video.image} alt="" width={1280} height={720} loading="lazy" decoding="async" className="w-full h-full object-cover" />
            <span className="absolute inset-0 grid place-items-center bg-black/20 group-hover:bg-black/5 transition-colors">
              <span className="grid place-items-center w-16 h-16 rounded-full bg-gold text-on-gold shadow-lg group-hover:scale-105 transition-transform">
                <Play size={28} fill="currentColor" className="ml-1" aria-hidden />
              </span>
            </span>
            <span className="absolute right-2 bottom-2 rounded bg-black/80 px-1.5 py-0.5 text-xs font-semibold text-white tabular-nums">
              {formatVideoLength(video.seconds)}
            </span>
          </button>
        )}
      </div>
      <figcaption className="mt-2 text-sm leading-snug">
        <span className="font-semibold text-content" lang="en">{video.title}</span>
        <span className="block text-xs text-content/55">
          {i18n.language?.startsWith('en') ? t('learn.video.note') : `${t('learn.video.inEnglish')} ${t('learn.video.note')}`}
        </span>
      </figcaption>
    </figure>
  )
}
