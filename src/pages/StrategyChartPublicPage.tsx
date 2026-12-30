import { useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Printer } from 'lucide-react'
import { PublicShell } from '../components/common/PublicShell'
import { StrategyChart } from '../components/strategy-chart/StrategyChart'
import { UpgradeModalHost } from '../components/pro/UpgradeModalHost'
import { SITE_ORIGIN, usePageMeta } from '../hooks/use-page-meta'
import { learnTopicById, learnTopicPath } from '../services/learn-topics'
import { isLocale, localizedPath, DEFAULT_LOCALE } from '../i18n/locales'
import { useAppStore } from '../store/app-store'
// The printed sheet; scoped to this page, see the file.
import './strategy-chart-print.css'

/** The five paragraphs of "How to read the chart", as message keys. */
const READ_KEYS = ['p1', 'p2', 'p3', 'p4', 'p5'] as const
/** The seven lines of the summary card. */
const SUMMARY_KEYS = ['i1', 'i2', 'i3', 'i4', 'i5', 'i6', 'i7'] as const
/**
 * The lines that read differently when the dealer hits soft 17 — the six
 * cells the H17 table changes: 11 v A doubles, soft 19 v 6 doubles, and 15,
 * 17 and 8,8 surrender against an ace (soft 18 v 2 is covered by line six as
 * it stands). The other three lines are the same under both rules.
 */
const H17_SUMMARY_KEYS: ReadonlySet<string> = new Set(['i1', 'i3', 'i5', 'i7'])
/** The FAQ, as question/answer key pairs. */
const FAQ_KEYS = [['q1', 'a1'], ['q2', 'a2'], ['q3', 'a3'], ['q4', 'a4']] as const

/**
 * `/strategy-chart` — the basic strategy chart without a login.
 *
 * Every trainer that ranks for "card counting trainer" says the same three
 * words on its result: free, no signup. Text earns a reader; a tool earns a
 * link, and a chart that someone can open, switch between S17 and H17 and
 * read at the table is the kind of page other pages point to. It is the
 * same component the app shows, so it cannot fall out of step with the
 * engine's tables; the deviation layer stays behind Pro exactly as inside.
 *
 * Around it, what a search for "blackjack strategy chart" also wants: the
 * term itself in the `<h1>` (the app keeps its short title), a seven-line
 * summary beside the chart on a wide screen, how to read it, a short FAQ,
 * and a print button with a sheet of its own (`strategy-chart-print.css`).
 *
 * The upgrade modal host is mounted here because the chart's locked cells
 * open it, and on this page there is no app shell to carry it.
 */
export function StrategyChartPublicPage() {
  const { t, i18n } = useTranslation()
  usePageMeta('strategy-chart', '/strategy-chart')
  const basicStrategy = learnTopicById('basic-strategy')
  const deviations = learnTopicById('i18-fab4')
  const locale = isLocale(i18n.language) ? i18n.language : DEFAULT_LOCALE
  // The rule lives here, not in the chart: the summary beside the chart (and
  // under it on the printed sheet) has to say the same table as the chart.
  const [h17, setH17] = useState(() => useAppStore.getState().selectedRules.dealerHitsSoft17)
  // From xl on the chosen cell is explained at the top of the right column.
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const summaryKey = (k: string) => (h17 && H17_SUMMARY_KEYS.has(k) ? `chartPage.summary.${k}H17` : `chartPage.summary.${k}`)
  const printUrl = `${SITE_ORIGIN.replace(/^https?:\/\//, '')}${localizedPath('/strategy-chart', locale)}`

  const printButton = (
    <button
      type="button"
      onClick={() => window.print()}
      data-testid="chart-print"
      className="inline-flex items-center gap-2 px-3 py-1.5 [@media(pointer:coarse)]:min-h-10 rounded-lg text-xs font-semibold border cursor-pointer transition-colors bg-contrast/5 text-content/70 border-contrast/10 hover:text-content hover:border-gold/40"
    >
      <Printer size={13} className="text-gold" aria-hidden />
      {t('chartPage.print')}
    </button>
  )

  return (
    <PublicShell testId="strategy-chart-public" wide>
      <div className="max-w-7xl mx-auto px-4 md:px-6 xl:grid xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-10 xl:items-start">
        {/* Beside the summary the chart's own padding is taken back on the
            left and it fills its column, so the tables start at the header's mark. */}
        <div className="min-w-0 xl:-ml-6 print:ml-0 xl:[&>[data-chart-root]]:max-w-none">
          <StrategyChart heading="h1" title={t('chartPage.h1')} subtitle={t('chartPage.sub')} actions={printButton} h17={h17} onH17Change={setH17} detailSlot={slot} onDetail={setDetailOpen} />
          {/* The chapters that explain what the chart shows — and the deviations
              page, which is where the locked layer's content lives in the open. */}
          <p className="mt-2 text-sm text-content/60 text-center print:hidden">
            {basicStrategy && (
              <Link to={learnTopicPath(basicStrategy)} className="text-gold hover:text-gold-bright font-semibold" data-testid="chart-to-basic">
                {t('learn.topics.basic-strategy.title')}
              </Link>
            )}
            <span className="mx-2" aria-hidden>·</span>
            {deviations && (
              <Link to={learnTopicPath(deviations)} className="text-gold hover:text-gold-bright font-semibold" data-testid="chart-to-deviations">
                {t('learn.topics.i18-fab4.title')}
              </Link>
            )}
          </p>
        </div>

        {/* Beside the chart from xl up (the owner's 2000px screen had 550px of
            nothing on either side), under it below that. Sticky, so the
            seven lines stay in view while the four tables scroll past. On
            paper they fill the space under the tables. */}
        <div className="xl:sticky xl:top-20 xl:mt-6">
        <div ref={setSlot} className={detailOpen ? 'xl:mb-4 print:hidden' : undefined} data-testid="chart-detail-slot" />
        <aside
          className={`surface p-5 xl:p-4 mt-8 xl:mt-0 max-w-2xl mx-auto xl:max-w-none w-full
            ${detailOpen ? 'xl:[@media(max-height:900px)]:hidden' : ''}`}
          aria-labelledby="chart-summary-title"
          data-testid="chart-summary"
        >
          <h2 id="chart-summary-title" className="text-sm font-semibold tracking-wide text-gold">{t(h17 ? 'chartPage.summary.titleH17' : 'chartPage.summary.title')}</h2>
          <ul className="mt-3 space-y-2 xl:space-y-1.5 text-sm xl:text-[0.8125rem] text-content/75 leading-snug">
            {SUMMARY_KEYS.map(k => (
              <li key={k} className="flex gap-2">
                <span className="mt-[0.45em] w-1.5 h-1.5 rounded-full bg-gold/70 shrink-0" aria-hidden />
                <span>{t(summaryKey(k))}</span>
              </li>
            ))}
          </ul>
        </aside>
        </div>
      </div>

      {/* The same width as the block above, so the page has one left edge
          under the header instead of a chart at one and the text at another
          (below xl the left padding is the outer padding plus the chart's own). */}
      <div className="max-w-7xl mx-auto px-4 md:pl-12 md:pr-6 xl:pl-6 print:hidden">
        <section className="mt-12" data-testid="chart-how-to-read" aria-labelledby="chart-read-title">
          <h2 id="chart-read-title" className="text-xl md:text-2xl font-extrabold">{t('chartPage.read.title')}</h2>
          {/* Two columns from lg: five short paragraphs read as a page of a
              booklet there, not as one 1100px line after another. */}
          <div className="mt-4 lg:columns-2 lg:gap-12 text-[0.95rem] text-content/70 leading-relaxed">
            {READ_KEYS.map(k => (
              <p key={k} className="mb-4 break-inside-avoid-column">
                <Trans
                  i18nKey={`chartPage.read.${k}`}
                  components={{
                    b: <b className="text-content font-bold" />,
                    dev: deviations
                      ? <Link to={learnTopicPath(deviations)} className="text-gold hover:text-gold-bright font-semibold" />
                      : <span />,
                    pro: <Link to="/#pricing" className="text-gold hover:text-gold-bright font-semibold" />,
                  }}
                />
              </p>
            ))}
          </div>
        </section>

        <section className="mt-10" data-testid="chart-faq" aria-labelledby="chart-faq-title">
          <h2 id="chart-faq-title" className="text-xl md:text-2xl font-extrabold">{t('chartPage.faq.title')}</h2>
          <div className="mt-4 grid md:grid-cols-2 gap-4">
            {FAQ_KEYS.map(([q, a]) => (
              <div key={q} className="surface p-5">
                <h3 className="font-semibold text-content">{t(`chartPage.faq.${q}`)}</h3>
                <p className="mt-2 text-sm text-content/65 leading-relaxed">{t(`chartPage.faq.${a}`)}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Only on paper: where the sheet came from. */}
      <p className="hidden text-center text-[9pt] text-black mt-2" data-chart-print-footer="">
        {t('chartPage.printFooter', { url: printUrl })}
      </p>
      <UpgradeModalHost subject="deviations" />
    </PublicShell>
  )
}
