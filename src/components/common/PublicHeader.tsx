import type { MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Spade } from 'lucide-react'
import { useAuthStore, isSupabaseConfigured } from '../../store/auth-store'
import { LanguageSwitcher } from './LanguageSwitcher'
import { PublicNavMenu } from './PublicNavMenu'
import { SIGNUP_LINK } from './signup-link'

/** A link to a section of the page the header sits on (the landing's "Features", "Pricing"). */
export interface PublicHeaderAnchor {
  /** The fragment, with its hash: `#pricing`. */
  href: string
  label: string
  /** Lets the page scroll there itself (smoothly, where motion is allowed). */
  onClick?: (e: MouseEvent<HTMLAnchorElement>) => void
}

interface PublicHeaderProps {
  /** In-page links, shown before Learn and the chart. Only the landing has any. */
  anchors?: PublicHeaderAnchor[]
  /**
   * Only the mark and the language menu: for the sign-in form and the legal
   * documents, which need a way home and a way to another language and
   * nothing that competes with the page itself.
   */
  minimal?: boolean
  /** Stays at the top while the page scrolls. Off where the page is one screen (sign-in). */
  sticky?: boolean
  /** Holds the header to the wide column (`max-w-7xl`), where the page itself is that wide: the strategy chart. */
  wide?: boolean
}

const LINK = 'items-center min-h-10 hover:text-content whitespace-nowrap'

/**
 * The one header of the public site: landing, `/learn`, the chapters, the
 * chart, the free tools, 404, the legal pages and the sign-in form.
 *
 * There were three (12 Dec 2026): the landing's own (gold mark, 62px,
 * `max-w-6xl`), `PublicShell`'s (dark mark, 64px, `max-w-5xl`) and none at
 * all on the legal pages and the form. Following "Learn" from the landing
 * moved the mark 71px sideways and changed its colour. One component, so the
 * frame cannot drift again and so the two things below are decided once.
 *
 * ## What fits where
 *
 * The full row — wordmark, links, language, "Sign in", the button — is 879px
 * wide in French. So the links are inline from `lg` only; below that they are
 * behind the menu button, in every language (measured: `md` still overflowed
 * French by 19px at 860). Below `sm` the button carries the short label
 * (`landing.nav.startShort`): "Commencer gratuitement" alone is wider than
 * what a 360px bar has left. Signed in, "Open app" shortens the same way
 * below 400px.
 *
 * ## Who is signed in
 *
 * Same rule as the landing always had: signed in, or a build without a
 * cloud, gets one "Open app" link instead of "Sign in" and the button. The
 * prerendered HTML is the signed-out bar and switches once the auth store has
 * resolved.
 */
export function PublicHeader({ anchors = [], minimal = false, sticky = true, wide = false }: PublicHeaderProps) {
  const { t } = useTranslation()
  const signedIn = useAuthStore(s => s.status === 'signedIn')
  const authed = !isSupabaseConfigured || signedIn

  return (
    <header
      className={`${sticky ? 'sticky top-0' : 'relative'} z-40 backdrop-blur-md border-b border-contrast/10`}
      style={{ backgroundColor: 'var(--color-topbar)' }}
      data-testid="public-header"
    >
      <div className={`${wide ? 'max-w-7xl' : 'max-w-6xl'} mx-auto w-full px-4 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4`}>
        <Link to="/" className="flex items-center gap-2.5 min-h-10 font-bold shrink-0" data-testid="learn-home" aria-label={t('landing.brand')}>
          <span className="grid place-items-center w-8 h-8 rounded-lg text-gold bg-gold/10 border border-gold/20 shrink-0">
            <Spade size={16} className="fill-current" />
          </span>
          {/* The wordmark gives way before an action does: beside the
              language menu, the menu button and the gold button there is no
              room for it on a phone (signed in, "Abrir a aplicação →" takes
              as much). Alone with the language menu there is, from 420px. */}
          <span aria-hidden className={`hidden whitespace-nowrap ${minimal ? 'min-[420px]:inline' : 'sm:inline'}`}>{t('landing.brand')}</span>
        </Link>
        <nav className="flex items-center gap-2 sm:gap-4 xl:gap-5 text-sm text-content/70 min-w-0" aria-label={t('landing.nav.menu')}>
          {!minimal && anchors.map(a => (
            <a key={a.href} href={a.href} onClick={a.onClick} className={`hidden lg:inline-flex ${LINK}`}>{a.label}</a>
          ))}
          {!minimal && <Link to="/learn" className={`hidden lg:inline-flex ${LINK}`}>{t('landing.nav.learn')}</Link>}
          {!minimal && <Link to="/strategy-chart" className={`hidden lg:inline-flex ${LINK}`}>{t('nav.modes.strategyChart')}</Link>}
          {/* The one control a visitor may need before they can read the
              rest. 40px to the finger on a phone, like the buttons beside it. */}
          <LanguageSwitcher triggerClassName="max-sm:h-10" />
          {!minimal && (authed ? (
            <>
              <PublicNavMenu signIn={false} anchors={anchors} className="lg:hidden" />
              <Link to="/app" className="inline-flex items-center min-h-10 px-1 whitespace-nowrap font-semibold text-gold hover:text-gold-bright" data-testid="public-open-app" aria-label={t('landing.hero.ctaOpen')}>
                {/* On the narrowest phones the full line does not fit
                    beside the menu in Portuguese and Turkish. */}
                <span className="min-[400px]:hidden" aria-hidden>{t('landing.nav.openShort')}</span>
                <span className="max-[399px]:hidden">{t('landing.hero.ctaOpen')}</span>
              </Link>
            </>
          ) : (
            <>
              <Link to="/login" className={`hidden lg:inline-flex px-1 ${LINK}`}>{t('landing.nav.signIn')}</Link>
              {/* Below lg: the page's links and Sign in behind one button. */}
              <PublicNavMenu anchors={anchors} className="lg:hidden" />
              <Link
                to={SIGNUP_LINK}
                state={{ mode: 'signup' }}
                className="rounded-lg px-3 sm:px-4 py-2.5 font-semibold bg-gradient-to-b from-gold-bright to-gold text-on-gold whitespace-nowrap"
                data-testid="learn-start"
              >
                <span className="sm:hidden">{t('landing.nav.startShort')}</span>
                <span className="max-sm:hidden">{t('landing.nav.startFree')}</span>
              </Link>
            </>
          ))}
        </nav>
      </div>
    </header>
  )
}
