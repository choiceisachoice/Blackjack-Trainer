import { Trans, useTranslation } from 'react-i18next'
import { Link, useHref } from 'react-router-dom'
import { PublicShell } from '../components/common/PublicShell'
import { JsonLd } from '../components/common/JsonLd'
import { CountingPractice } from '../components/tools/CountingPractice'
import { ToolHeader } from '../components/tools/ToolHeader'
import { toolJsonLd } from '../services/structured-data'
import { learnTopicById, learnTopicPath } from '../services/learn-topics'
import { usePageMeta, pageMeta, SITE_ORIGIN } from '../hooks/use-page-meta'

/** The emphasis tag the how-to uses — the chapters' own. */
const G = <span className="text-gold font-medium" />

/**
 * `/card-counting-practice` — a free Hi-Lo running-count drill without an
 * account.
 *
 * ## Why this exists
 *
 * "Card counting practice", "Kartenzählen üben", "contar cartas" — searches
 * the site had no page for, answered by pages that are a drill and nothing
 * else. Text earns a reader, a tool earns a link: the drill is on the first
 * screen, the explanation under it, and both lead into the trainer, where
 * the true count, the deviations and the bet are what the running count is
 * for.
 *
 * Nothing is recorded (see `CountingPractice`). Prerendered in every
 * language with the start screen — the same for every visitor — and the
 * how-to, which is what a crawler reads.
 */
export function CountingPracticePage() {
  const { t, i18n } = useTranslation()
  usePageMeta('card-counting-practice', '/card-counting-practice')
  // From the router, not from `window`: the prerender has no window, and the
  // German page's structured data must name the German URL.
  const self = useHref('/card-counting-practice')
  const home = useHref('/').replace(/(.)\/$/, '$1')
  const meta = pageMeta(t, 'card-counting-practice', self)
  const hiLo = learnTopicById('hi-lo')

  return (
    <PublicShell testId="counting-practice-page">
      <JsonLd data={toolJsonLd(t, {
        name: t('tools.practice.title'),
        description: meta.description,
        url: meta.canonical,
        lang: i18n.language,
        homeUrl: `${SITE_ORIGIN}${home}`,
      })} />

      <CountingPractice
        header={<ToolHeader title={t('tools.practice.title')} intro={t('tools.practice.intro')} />}
      />

      <article className="max-w-2xl mx-auto px-4 md:px-6 mt-14 lg:mt-16" data-testid="practice-howto">
        <h2 className="text-2xl font-extrabold text-content">{t('tools.practice.howTo.title')}</h2>
        <div className="mt-4 space-y-4 text-[0.95rem] text-content/70 leading-relaxed">
          <p><Trans i18nKey="tools.practice.howTo.p1" components={{ g: G }} /></p>
          <p><Trans i18nKey="tools.practice.howTo.p2" components={{ g: G }} /></p>
          <p><Trans i18nKey="tools.practice.howTo.p3" components={{ g: G }} /></p>
          <p>
            <Trans
              i18nKey="tools.practice.howTo.p4"
              components={{
                hilo: <Link to={hiLo ? learnTopicPath(hiLo) : '/learn'} className="text-gold hover:text-gold-bright font-semibold" data-testid="howto-hilo" />,
                try: <Link to="/try" className="text-gold hover:text-gold-bright font-semibold" data-testid="howto-try" />,
              }}
            />
          </p>
        </div>
      </article>
    </PublicShell>
  )
}
