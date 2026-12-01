import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { FileX2 } from 'lucide-react'
import { useAuthStore } from '../../store/auth-store'
import { LEGAL_META } from './legal-meta'

/**
 * The way to withdraw, under the Terms.
 *
 * Signed in: a link straight to the account page's withdrawal function
 * (`/account#withdraw`). Signed out — which is also how the page is
 * prerendered — how to do it: sign in and use the button, or write in. A
 * withdrawal by e-mail is as valid as one by button; the statute only requires
 * that the button exists, not that it is the only way.
 */
export function WithdrawalNotice() {
  const { t } = useTranslation()
  const signedIn = useAuthStore(s => s.user !== null)
  return (
    <aside
      data-testid="terms-withdrawal"
      className="mt-12 rounded-xl border border-contrast/12 bg-contrast/5 p-5 text-sm text-content/75"
    >
      <p className="flex items-center gap-2 font-bold text-content text-base">
        <FileX2 size={17} className="text-gold/80" aria-hidden /> {t('account.withdrawal.termsTitle')}
      </p>
      {signedIn ? (
        <p className="mt-2">
          {t('account.withdrawal.termsSignedIn')}{' '}
          <Link
            to="/account#withdraw"
            data-testid="terms-withdrawal-link"
            className="font-semibold text-content underline underline-offset-2 hover:text-gold"
          >
            {t('account.withdrawal.button')}
          </Link>
        </p>
      ) : (
        <p className="mt-2" data-testid="terms-withdrawal-signed-out">
          {t('account.withdrawal.termsSignedOut', { email: LEGAL_META.contactEmail })}
        </p>
      )}
    </aside>
  )
}
