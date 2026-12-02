import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { PublicShell } from '../components/common/PublicShell'

/**
 * What an unknown address shows.
 *
 * It used to be a silent redirect to the landing: the server already answers
 * such a path with a 404 (see `handle_errors` in the Caddyfile), but the app
 * then threw the visitor onto the home page with no word about the link they
 * followed — which reads as "the site is broken" or "the page I wanted is the
 * home page". Now the page says plainly that the address does not exist and
 * offers the four places a visitor most likely wanted.
 *
 * Imported statically, not as a lazy route: `routeFor` has no chunk to fetch
 * for an unknown path, so a lazy page would first show the loading screen.
 * It is a few lines on top of `PublicShell`, which public pages share anyway.
 *
 * No canonical, no description: the server's 404 status already keeps the
 * page out of search results; only the tab title is set.
 */
export function NotFoundPage() {
  const { t } = useTranslation()
  const title = t('notFound.metaTitle')
  useEffect(() => { document.title = title }, [title])

  const links = [
    { to: '/', label: t('notFound.home') },
    { to: '/learn', label: t('notFound.learn') },
    { to: '/strategy-chart', label: t('notFound.chart') },
    { to: '/app', label: t('notFound.app') },
  ]

  return (
    <PublicShell cta={false} testId="not-found-page">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <header className="max-w-[40em]">
          <p className="text-xs font-bold tracking-[0.16em] uppercase text-content/45">404</p>
          <h1 className="mt-2 text-3xl md:text-4xl font-extrabold text-gold-gradient leading-[1.15] pb-0.5">{t('notFound.title')}</h1>
          <p className="mt-3 text-content/60">{t('notFound.body')}</p>
        </header>
        <nav className="mt-8 grid gap-3 sm:grid-cols-2 max-w-2xl" aria-label={t('notFound.title')}>
          {links.map(l => (
            <Link
              key={l.to}
              to={l.to}
              className="surface rounded-2xl px-5 py-4 min-h-12 flex items-center justify-between font-semibold text-content hover:text-gold-bright"
            >
              {l.label}
              <span aria-hidden="true" className="text-gold">→</span>
            </Link>
          ))}
        </nav>
      </div>
    </PublicShell>
  )
}
