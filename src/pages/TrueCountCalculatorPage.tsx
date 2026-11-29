import { Trans, useTranslation } from 'react-i18next'
import { Link, useHref } from 'react-router-dom'
import { PublicShell } from '../components/common/PublicShell'
import { JsonLd } from '../components/common/JsonLd'
import { ToolHeader } from '../components/tools/ToolHeader'
import { TrueCountCalculator } from '../components/tools/TrueCountCalculator'
import { toolJsonLd } from '../services/structured-data'
import { learnTopicById, learnTopicPath } from '../services/learn-topics'
import { usePageMeta, pageMeta, SITE_ORIGIN } from '../hooks/use-page-meta'

/** The emphasis tag the explainer uses — the chapters' own. */
const G = <span className="text-gold font-medium" />
/** A link inside the explainer. */
const LINK = 'text-gold hover:text-gold-bright font-semibold'

/**
 * `/true-count-calculator` — running count and shoe in, true count and bet out.
 *
 * ## Why this exists
 *
 * "True count calculator" and "True-Count-Rechner" are searches with a tool
 * as the answer, and the site had none. The calculator opens on a worked
 * example (+6 with three decks left), so the first screen — and the
 * prerendered page a crawler reads — already shows an answer, the sum
 * behind it and the bet it calls for. Under it, a short explainer with the
 * chapters that go deeper and the counting drill.
 */
export function TrueCountCalculatorPage() {
  const { t, i18n } = useTranslation()
  usePageMeta('true-count-calculator', '/true-count-calculator')
  // From the router, not from `window`: the prerender has no window, and the
  // German page's structured data must name the German URL.
  const self = useHref('/true-count-calculator')
  const home = useHref('/').replace(/(.)\/$/, '$1')
  const meta = pageMeta(t, 'true-count-calculator', self)
  const trueCount = learnTopicById('true-count')
  const betSpread = learnTopicById('bet-spread')

  return (
    <PublicShell testId="true-count-calculator-page">
      <JsonLd data={toolJsonLd(t, {
        name: t('tools.tc.title'),
        description: meta.description,
        url: meta.canonical,
        lang: i18n.language,
        homeUrl: `${SITE_ORIGIN}${home}`,
      })} />

      <TrueCountCalculator header={<ToolHeader title={t('tools.tc.title')} intro={t('tools.tc.intro')} />} />

      <article className="max-w-2xl mx-auto px-4 md:px-6 mt-14 lg:mt-16" data-testid="tc-howto">
        <h2 className="text-2xl font-extrabold text-content">{t('tools.tc.howTo.title')}</h2>
        <div className="mt-4 space-y-4 text-[0.95rem] text-content/70 leading-relaxed">
          <p><Trans i18nKey="tools.tc.howTo.p1" components={{ g: G }} /></p>
          <p><Trans i18nKey="tools.tc.howTo.p2" components={{ g: G }} /></p>
          <p>
            <Trans
              i18nKey="tools.tc.howTo.p3"
              components={{
                bet: <Link to={betSpread ? learnTopicPath(betSpread) : '/learn'} className={LINK} data-testid="howto-bet-spread" />,
                tc: <Link to={trueCount ? learnTopicPath(trueCount) : '/learn'} className={LINK} data-testid="howto-true-count" />,
                practice: <Link to="/card-counting-practice" className={LINK} data-testid="howto-practice" />,
              }}
            />
          </p>
        </div>
      </article>
    </PublicShell>
  )
}
