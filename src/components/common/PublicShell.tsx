import type { ReactNode } from 'react'
import { CookieSettingsLink } from './CookieBanner'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useAuthStore, isSupabaseConfigured } from '../../store/auth-store'
import { SocialLinks } from './SocialLinks'
import { PublicHeader } from './PublicHeader'
import { SIGNUP_LINK } from './signup-link'

interface PublicShellProps {
  children: ReactNode
  /** The way in at the end of the page. On by default; the chart page keeps it. */
  cta?: boolean
  /** Test id on the outer element, so a page can be told apart in a test. */
  testId?: string
  /** Header and footer in the wide column (`max-w-7xl`), so their edges line up with a page that is that wide. */
  wide?: boolean
}

/**
 * The frame around every public page that is not the landing: the site's
 * header (`PublicHeader`, shared with the landing), a way in, and a footer
 * with the legal links.
 *
 * One component rather than a copy per page, so `/learn`, the eight chapter
 * pages and the strategy chart cannot drift apart in what they offer a
 * visitor who arrived from a search result — the header is the only
 * navigation such a visitor has.
 *
 * Someone already signed in is not asked to "start free" at the foot of the
 * page: the closing card leads into the app instead (the header does the
 * same, see `PublicHeader`).
 */
export function PublicShell({ children, cta = true, testId = 'public-shell', wide = false }: PublicShellProps) {
  const { t } = useTranslation()
  const signedIn = useAuthStore(st => st.status === 'signedIn')
  const authed = !isSupabaseConfigured || signedIn
  return (
    <div className="app-canvas min-h-screen text-content" data-testid={testId}>
      <PublicHeader wide={wide} />

      <main className="py-8 md:py-12">
        {children}

        {cta && (
          <section className="max-w-2xl mx-auto px-4 md:px-6 mt-10">
            <div className="surface rounded-2xl p-6 md:p-8 text-center">
              <h2 className="text-xl md:text-2xl font-extrabold">{t('learn.cta.title')}</h2>
              <p className="mt-2 text-sm text-content/60 max-w-[52ch] mx-auto">{t('learn.cta.body')}</p>
              <Link
                to={authed ? '/app' : SIGNUP_LINK}
                className="inline-block mt-5 rounded-xl px-6 py-3 font-semibold bg-gradient-to-b from-gold-bright to-gold text-on-gold"
                data-testid="public-cta"
              >
                {authed ? t('landing.hero.ctaOpen') : t('landing.hero.ctaStart')}
              </Link>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-contrast/8">
        <div className={`${wide ? 'max-w-7xl' : 'max-w-6xl'} mx-auto px-4 sm:px-6 py-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm text-content/50`} data-testid="public-footer-row">
          <span>{t('landing.footer.note')}</span>
          {/* Wraps: seven links do not fit one row on a phone. Each is 40px
              tall to the finger and one line to the eye. The chart, the
              ten free hands, the counting drill and the calculator are here
              because they are what a visitor can use without an account. */}
          <nav className="flex flex-wrap items-center gap-x-5">
            <Link to="/" className="inline-flex items-center min-h-10 hover:text-content">{t('common.backToHome')}</Link>
            <Link to="/strategy-chart" className="inline-flex items-center min-h-10 hover:text-content">{t('landing.footer.strategyChart')}</Link>
            <Link to="/try" className="inline-flex items-center min-h-10 hover:text-content" data-testid="footer-try">{t('landing.footer.try')}</Link>
            <Link to="/card-counting-practice" className="inline-flex items-center min-h-10 hover:text-content" data-testid="footer-practice">{t('tools.links.practice')}</Link>
            <Link to="/true-count-calculator" className="inline-flex items-center min-h-10 hover:text-content" data-testid="footer-calculator">{t('tools.links.calculator')}</Link>
            <Link to="/terms" className="inline-flex items-center min-h-10 hover:text-content">{t('landing.footer.terms')}</Link>
            <Link to="/privacy" className="inline-flex items-center min-h-10 hover:text-content">{t('landing.footer.privacy')}</Link>
            <Link to="/contact" className="inline-flex items-center min-h-10 hover:text-content">{t('landing.footer.contact')}</Link>
            <CookieSettingsLink className="inline-flex items-center min-h-10 hover:text-content" />
          </nav>
          <SocialLinks />
        </div>
      </footer>
    </div>
  )
}
