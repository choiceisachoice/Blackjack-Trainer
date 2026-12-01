/**
 * What the customer agrees to at Stripe Checkout, per language.
 *
 * Pure, so the wording and its limits are tested in the ordinary run. The
 * checkout function passes the result to Stripe as
 * `custom_text.terms_of_service_acceptance.message`, shown next to the
 * mandatory checkbox that `consent_collection.terms_of_service: 'required'`
 * adds. Ticking it is the consumer's EXPRESS request that the service start
 * before the withdrawal period ends, together with the acknowledgement that a
 * withdrawal then costs the share of the time used (§ 357a Abs. 2 BGB /
 * Art. 14(3) Directive 2011/83/EU). Without it, a withdrawing EU/EEA consumer
 * is refunded in full — which is why `withdraw-contract` reads the session's
 * `consent` back before computing a refund.
 *
 * Stripe renders markdown links in custom text and caps the message at 1200
 * characters; a test holds every language under that.
 */

/** The languages Checkout is shown in; the same seven as the site. */
export const CHECKOUT_LOCALES = ['en', 'de', 'fr', 'it', 'es', 'pt', 'tr'] as const

/** One of {@link CHECKOUT_LOCALES}. */
export type CheckoutLocale = (typeof CHECKOUT_LOCALES)[number]

/** Stripe's limit for a custom text message. */
export const CUSTOM_TEXT_MAX = 1200

/** A client-sent locale, allowlisted; anything else is English. */
export function checkoutLocale(raw: unknown): CheckoutLocale {
  return typeof raw === 'string' && (CHECKOUT_LOCALES as readonly string[]).includes(raw)
    ? (raw as CheckoutLocale)
    : 'en'
}

/**
 * The Terms URL in the reader's language: English at the root, the other
 * six under their prefix — the site's own URL scheme.
 */
export function termsUrl(appUrl: string, locale: CheckoutLocale): string {
  const base = appUrl.replace(/\/+$/, '')
  return locale === 'en' ? `${base}/terms` : `${base}/${locale}/terms`
}

const MESSAGES: Record<CheckoutLocale, (url: string) => string> = {
  en: url => `I request that my Pro access starts immediately. I understand that if I withdraw (customers resident in the EU/EEA), I pay for the share of the time used until then. The [Terms of Use](${url}), including the information on the right of withdrawal, apply.`,
  de: url => `Ich verlange, dass mein Pro-Zugang sofort beginnt. Mir ist bekannt, dass ich bei einem Widerruf (Kunden mit Wohnsitz in der EU/im EWR) den Anteil für die bis dahin genutzte Zeit bezahle. Es gelten die [Nutzungsbedingungen (AGB)](${url}) mit der Widerrufsbelehrung.`,
  fr: url => `Je demande que mon accès Pro commence immédiatement. Je sais qu’en cas de rétractation (clients résidant dans l’UE/l’EEE), je paie la part correspondant à la période utilisée jusque-là. Les [Conditions d’utilisation](${url}), y compris les informations sur le droit de rétractation, s’appliquent.`,
  it: url => `Chiedo che il mio accesso Pro inizi immediatamente. So che, in caso di recesso (clienti residenti nell’UE/nel SEE), pago la quota relativa al periodo utilizzato fino a quel momento. Si applicano le [Condizioni d’uso](${url}), comprese le informazioni sul diritto di recesso.`,
  es: url => `Solicito que mi acceso Pro comience de inmediato. Sé que, si desisto (clientes residentes en la UE/el EEE), pagaré la parte correspondiente al tiempo utilizado hasta entonces. Se aplican los [Términos de uso](${url}), incluida la información sobre el derecho de desistimiento.`,
  pt: url => `Solicito que o meu acesso Pro comece imediatamente. Tenho conhecimento de que, em caso de livre resolução (clientes residentes na UE/no EEE), pago a parte correspondente ao tempo utilizado até lá. Aplicam-se os [Termos de utilização](${url}), incluindo as informações sobre o direito de livre resolução.`,
  tr: url => `Pro erişimimin hemen başlamasını talep ediyorum. Cayma hakkımı kullanırsam (AB/AEA’da ikamet eden müşteriler), o ana kadar kullanılan süreye düşen payı ödeyeceğimi biliyorum. Cayma hakkına ilişkin bilgiler dahil [Kullanım Koşulları](${url}) geçerlidir.`,
}

/** The consent message for Stripe Checkout, in the customer's language. */
export function consentMessage(appUrl: string, locale: CheckoutLocale): string {
  return MESSAGES[locale](termsUrl(appUrl, locale))
}
