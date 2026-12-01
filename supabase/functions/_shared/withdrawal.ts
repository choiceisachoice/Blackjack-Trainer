/**
 * The withdrawal (Widerruf) rules, as pure functions.
 *
 * `withdraw-contract/index.ts` is the wiring — JWT, Stripe, the database,
 * Resend. Everything that decides something lives here, so it runs in the
 * project's ordinary test run without Deno, Stripe or a network:
 *
 *   * whether a withdrawal arrived inside the 14-day period,
 *   * the pro-rata refund,
 *   * what the input must look like,
 *   * the confirmation of receipt and the owner's notification, word for word.
 *
 * Legal basis, as verified by the owner's advisor (not re-derived here):
 *   * EU/EEA consumers may withdraw within 14 days of the contract's conclusion
 *     (§ 355 BGB / Art. 9 Directive 2011/83/EU). The day of conclusion does not
 *     count (§ 187 Abs. 1 BGB / Regulation 1182/71); the period ends at the end
 *     of the 14th day after it.
 *   * Value compensation (§ 357a Abs. 2 BGB / Art. 14(3) CRD): pro rata from the
 *     agreed total price, and ONLY if the consumer expressly asked for an
 *     immediate start and was informed beforehand. Otherwise a full refund.
 *   * The confirmation of receipt (§ 356a BGB, Directive (EU) 2023/2673) states
 *     the content of the withdrawal and the date and time of receipt.
 */

/** Length of the withdrawal period, in days. */
export const WITHDRAWAL_DAYS = 14

const DAY_MS = 86_400_000

/** The seven languages the site and the e-mails are written in. */
export const WITHDRAWAL_LOCALES = ['en', 'de', 'fr', 'it', 'es', 'pt', 'tr'] as const

/** One of {@link WITHDRAWAL_LOCALES}. */
export type WithdrawalLocale = (typeof WITHDRAWAL_LOCALES)[number]

/** A client-sent locale, allowlisted; anything else is English. */
export function normalizeLocale(raw: unknown): WithdrawalLocale {
  return typeof raw === 'string' && (WITHDRAWAL_LOCALES as readonly string[]).includes(raw)
    ? (raw as WithdrawalLocale)
    : 'en'
}

/**
 * Time zones of the EU/EEA, mainland and outermost regions.
 *
 * "The end of the 14th day" depends on whose midnight. The customer's zone is
 * not known (a billing address gives a country, and several countries span
 * zones), so the deadline is taken as the LATEST one any EU/EEA zone produces.
 * That can give a customer up to a few hours more than the statute; it never
 * gives anyone less. The flag is advisory to the owner in any case.
 */
export const EU_EEA_TIME_ZONES: readonly string[] = [
  'Atlantic/Azores', 'Atlantic/Madeira', 'Atlantic/Canary', 'Atlantic/Reykjavik',
  'Europe/Lisbon', 'Europe/Dublin', 'Europe/Berlin', 'Europe/Paris', 'Europe/Madrid',
  'Europe/Rome', 'Europe/Warsaw', 'Europe/Oslo', 'Europe/Helsinki', 'Europe/Athens',
  'Europe/Bucharest', 'Europe/Sofia', 'Europe/Riga', 'Europe/Vilnius', 'Europe/Tallinn',
  'Asia/Nicosia',
  // Outermost regions (part of the EU): Caribbean, Guiana, Indian Ocean.
  'America/Guadeloupe', 'America/Martinique', 'America/Cayenne',
  'Indian/Reunion', 'Indian/Mayotte',
]

/** Calendar date (y, m, d) of an instant in a time zone. */
function localDate(ms: number, timeZone: string): { y: number; m: number; d: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: 'numeric', day: 'numeric',
  }).formatToParts(new Date(ms))
  const get = (t: string) => Number(parts.find(p => p.type === t)?.value)
  return { y: get('year'), m: get('month'), d: get('day') }
}

/** Offset of a time zone from UTC at an instant, in ms (east positive). */
function zoneOffsetMs(ms: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(new Date(ms))
  const get = (t: string) => Number(parts.find(p => p.type === t)?.value)
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'))
  return asUtc - Math.floor(ms / 1000) * 1000
}

/**
 * The last instant (exclusive bound) at which a withdrawal is in time.
 *
 * For each zone: the conclusion's local date + 15 days at local midnight,
 * i.e. the end of the 14th day after conclusion. The latest of all zones wins.
 *
 * @param concludedAtMs when the contract was concluded (Stripe `start_date`)
 * @returns epoch ms; a withdrawal received strictly before it is in time
 */
export function withdrawalDeadline(concludedAtMs: number, zones: readonly string[] = EU_EEA_TIME_ZONES): number {
  let latest = -Infinity
  for (const zone of zones) {
    const { y, m, d } = localDate(concludedAtMs, zone)
    const midnightUtcGuess = Date.UTC(y, m - 1, d + WITHDRAWAL_DAYS + 1)
    // The zone's midnight is UTC midnight minus its offset on that day.
    const end = midnightUtcGuess - zoneOffsetMs(midnightUtcGuess, zone)
    if (end > latest) latest = end
  }
  return latest
}

/** Whether a withdrawal received at `receivedAtMs` is inside the period. */
export function isWithinWithdrawalPeriod(concludedAtMs: number, receivedAtMs: number): boolean {
  return receivedAtMs >= concludedAtMs && receivedAtMs < withdrawalDeadline(concludedAtMs)
}

/**
 * Days of service used until the withdrawal: every started 24-hour day counts.
 *
 * A judgment call, documented in docs/STRIPE-SETUP.md §9: access was available
 * for the whole started day, so the started day is "provided". Never negative.
 */
export function daysUsed(startMs: number, receivedAtMs: number): number {
  return Math.max(0, Math.ceil((receivedAtMs - startMs) / DAY_MS))
}

/** Length of a paid term in whole days (365/366, 28–31). */
export function termDays(periodStartMs: number, periodEndMs: number): number {
  return Math.max(1, Math.round((periodEndMs - periodStartMs) / DAY_MS))
}

/**
 * The refund on withdrawal, in minor units (cents/Rappen).
 *
 *   consented to immediate start:  paid × (1 − daysUsed / daysInTerm), to the cent
 *   otherwise:                     paid in full
 *
 * Integer arithmetic on minor units, rounded half-up to the cent, clamped to
 * 0..paid. Example: 6900 × (1 − 13/365) = 6654.246… → 6654 → CHF 66.54.
 */
export function refundMinor(
  paidMinor: number,
  used: number,
  inTerm: number,
  consentedToImmediateStart: boolean,
): number {
  if (!Number.isFinite(paidMinor) || paidMinor <= 0) return 0
  if (!consentedToImmediateStart) return paidMinor
  const term = Math.max(1, inTerm)
  const remaining = Math.max(0, term - Math.min(used, term))
  return Math.min(paidMinor, Math.max(0, Math.round((paidMinor * remaining) / term)))
}

/** The plan a Stripe recurring interval stands for. */
export type WithdrawalPlan = 'monthly' | 'yearly'

/** `month` → monthly, `year` → yearly, anything else → null. */
export function planFromInterval(interval: string | null | undefined): WithdrawalPlan | null {
  if (interval === 'month') return 'monthly'
  if (interval === 'year') return 'yearly'
  return null
}

/** Upper bounds for the free-text fields. */
export const NAME_MAX = 120
export const EMAIL_MAX = 254

/** What the browser sends, after validation. */
export interface WithdrawalInput {
  name: string
  email: string
  locale: WithdrawalLocale
}

/**
 * Validate the request body. Returns the cleaned input or an error code.
 *
 * Deliberately lenient on the name (any letters, 1..120 chars after trimming,
 * no control characters) and plain on the e-mail: one @, a dot in the domain,
 * no whitespace. A withdrawal is not refused over formatting.
 */
export function parseWithdrawalInput(body: unknown): WithdrawalInput | { error: 'invalid_name' | 'invalid_email' } {
  const b = (body ?? {}) as Record<string, unknown>
  // eslint-disable-next-line no-control-regex
  const name = typeof b.name === 'string' ? b.name.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim() : ''
  if (name.length < 1 || name.length > NAME_MAX) return { error: 'invalid_name' }
  const email = typeof b.email === 'string' ? b.email.trim() : ''
  if (email.length > EMAIL_MAX || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'invalid_email' }
  return { name, email, locale: normalizeLocale(b.locale) }
}

/** Everything the e-mails and the receipt say. */
export interface WithdrawalRecord {
  id: string
  name: string
  email: string
  contractRef: string
  plan: WithdrawalPlan | null
  subscriptionStartedAtMs: number | null
  receivedAtMs: number
  locale: WithdrawalLocale
}

/** Owner-only facts on top of the record. */
export interface WithdrawalAssessment {
  userId: string
  withinPeriod: boolean | null
  country: string | null
  consentedToImmediateStart: boolean | null
  paidMinor: number | null
  currency: string | null
  daysUsed: number | null
  daysInTerm: number | null
  refundMinor: number | null
}

const BCP47: Record<WithdrawalLocale, string> = {
  en: 'en-GB', de: 'de-CH', fr: 'fr-CH', it: 'it-CH', es: 'es-ES', pt: 'pt-PT', tr: 'tr-TR',
}

/** `2026-12-01 14:03:22 UTC` — the unambiguous form, for every language. */
export function formatUtcIso(ms: number): string {
  return new Date(ms).toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC')
}

/** Date and time in the customer's language, stated in UTC. */
export function formatReceivedLocal(ms: number, locale: WithdrawalLocale): string {
  return new Intl.DateTimeFormat(BCP47[locale], {
    timeZone: 'UTC', dateStyle: 'long', timeStyle: 'long',
  }).format(new Date(ms))
}

/** A calendar date in the customer's language (UTC). */
export function formatDay(ms: number, locale: WithdrawalLocale): string {
  return new Intl.DateTimeFormat(BCP47[locale], { timeZone: 'UTC', dateStyle: 'long' }).format(new Date(ms))
}

/** Minor units → "66.54 CHF". */
export function formatMoney(minor: number, currency: string): string {
  return `${(minor / 100).toFixed(2)} ${currency.toUpperCase()}`
}

interface ReceiptCopy {
  subject: string
  intro: string
  content: (product: string) => string
  name: string
  email: string
  contract: string
  received: string
  plan: Record<WithdrawalPlan | 'unknown', string>
  since: string
  next: string
  nonEu: string
  sign: string
}

/** The confirmation of receipt, per language. */
const RECEIPT: Record<WithdrawalLocale, ReceiptCopy> = {
  en: {
    subject: 'Confirmation of receipt of your withdrawal',
    intro: 'We have received your withdrawal from the contract. This e-mail confirms its content and the date and time of receipt.',
    content: p => `Content of your withdrawal: I hereby withdraw from the contract concluded by me for the provision of the following service: ${p}.`,
    name: 'Name', email: 'E-mail', contract: 'Contract', received: 'Received on',
    plan: { monthly: 'monthly subscription', yearly: 'yearly subscription', unknown: 'subscription' },
    since: 'since',
    next: 'What happens now: we end your subscription and refund you within 14 days of receipt, using the payment method you paid with. If you asked for your Pro access to start immediately, the share for the time used until your withdrawal is deducted.',
    nonEu: 'The statutory right of withdrawal applies to consumers resident in the EU/EEA. If it does not apply to you (for example because you live in Switzerland), we treat your declaration as a cancellation at the end of the period already paid for.',
    sign: 'Blackjack Trainer',
  },
  de: {
    subject: 'Eingangsbestätigung deines Widerrufs',
    intro: 'Wir haben deinen Widerruf des Vertrags erhalten. Diese E-Mail bestätigt seinen Inhalt sowie Datum und Uhrzeit des Eingangs.',
    content: p => `Inhalt deines Widerrufs: Hiermit widerrufe ich den von mir abgeschlossenen Vertrag über die Erbringung der folgenden Dienstleistung: ${p}.`,
    name: 'Name', email: 'E-Mail', contract: 'Vertrag', received: 'Eingegangen am',
    plan: { monthly: 'Monatsabo', yearly: 'Jahresabo', unknown: 'Abo' },
    since: 'seit',
    next: 'Wie es weitergeht: Wir beenden dein Abo und erstatten dir den Betrag innerhalb von 14 Tagen nach Eingang über das Zahlungsmittel, mit dem du bezahlt hast. Hast du verlangt, dass dein Pro-Zugang sofort beginnt, ziehen wir den Anteil für die bis zum Widerruf genutzte Zeit ab.',
    nonEu: 'Das gesetzliche Widerrufsrecht gilt für Verbraucher mit Wohnsitz in der EU/im EWR. Gilt es für dich nicht (zum Beispiel, weil du in der Schweiz wohnst), behandeln wir deine Erklärung als Kündigung auf das Ende des bereits bezahlten Zeitraums.',
    sign: 'Blackjack Trainer',
  },
  fr: {
    subject: 'Accusé de réception de votre rétractation',
    intro: 'Nous avons reçu votre rétractation du contrat. Cet e-mail en confirme le contenu ainsi que la date et l’heure de réception.',
    content: p => `Contenu de votre rétractation : Je vous notifie par la présente ma rétractation du contrat portant sur la prestation de services ci-dessous : ${p}.`,
    name: 'Nom', email: 'E-mail', contract: 'Contrat', received: 'Reçue le',
    plan: { monthly: 'abonnement mensuel', yearly: 'abonnement annuel', unknown: 'abonnement' },
    since: 'depuis le',
    next: 'La suite : nous mettons fin à votre abonnement et vous remboursons dans les 14 jours suivant la réception, par le moyen de paiement utilisé. Si vous avez demandé que votre accès Pro commence immédiatement, la part correspondant à la période utilisée jusqu’à votre rétractation est déduite.',
    nonEu: 'Le droit légal de rétractation s’applique aux consommateurs résidant dans l’UE/l’EEE. S’il ne s’applique pas à vous (par exemple parce que vous vivez en Suisse), nous traitons votre déclaration comme une résiliation à la fin de la période déjà payée.',
    sign: 'Blackjack Trainer',
  },
  it: {
    subject: 'Conferma di ricevimento del tuo recesso',
    intro: 'Abbiamo ricevuto il tuo recesso dal contratto. Questa e-mail ne conferma il contenuto e la data e l’ora di ricevimento.',
    content: p => `Contenuto del tuo recesso: Con la presente notifico il recesso dal mio contratto per la prestazione del seguente servizio: ${p}.`,
    name: 'Nome', email: 'E-mail', contract: 'Contratto', received: 'Ricevuto il',
    plan: { monthly: 'abbonamento mensile', yearly: 'abbonamento annuale', unknown: 'abbonamento' },
    since: 'dal',
    next: 'Cosa succede ora: chiudiamo il tuo abbonamento e ti rimborsiamo entro 14 giorni dal ricevimento, con lo stesso mezzo di pagamento usato. Se hai chiesto che il tuo accesso Pro iniziasse subito, viene trattenuta la quota relativa al periodo utilizzato fino al recesso.',
    nonEu: 'Il diritto di recesso previsto dalla legge vale per i consumatori residenti nell’UE/nel SEE. Se non si applica a te (per esempio perché vivi in Svizzera), trattiamo la tua dichiarazione come una disdetta alla fine del periodo già pagato.',
    sign: 'Blackjack Trainer',
  },
  es: {
    subject: 'Acuse de recibo de tu desistimiento',
    intro: 'Hemos recibido tu desistimiento del contrato. Este correo confirma su contenido y la fecha y hora de recepción.',
    content: p => `Contenido de tu desistimiento: Por la presente comunico que desisto de mi contrato de prestación del siguiente servicio: ${p}.`,
    name: 'Nombre', email: 'Correo', contract: 'Contrato', received: 'Recibido el',
    plan: { monthly: 'suscripción mensual', yearly: 'suscripción anual', unknown: 'suscripción' },
    since: 'desde el',
    next: 'Qué ocurre ahora: finalizamos tu suscripción y te devolvemos el importe en un plazo de 14 días desde la recepción, por el mismo medio de pago que usaste. Si pediste que tu acceso Pro empezara de inmediato, se descuenta la parte correspondiente al tiempo utilizado hasta el desistimiento.',
    nonEu: 'El derecho legal de desistimiento se aplica a los consumidores residentes en la UE/el EEE. Si no se aplica en tu caso (por ejemplo, porque vives en Suiza), tratamos tu declaración como una cancelación al final del periodo ya pagado.',
    sign: 'Blackjack Trainer',
  },
  pt: {
    subject: 'Confirmação de receção da sua livre resolução',
    intro: 'Recebemos a sua livre resolução do contrato. Este e-mail confirma o seu conteúdo e a data e hora de receção.',
    content: p => `Conteúdo da sua livre resolução: Pela presente comunico que resolvo o meu contrato de prestação do seguinte serviço: ${p}.`,
    name: 'Nome', email: 'E-mail', contract: 'Contrato', received: 'Recebida em',
    plan: { monthly: 'subscrição mensal', yearly: 'subscrição anual', unknown: 'subscrição' },
    since: 'desde',
    next: 'O que acontece agora: terminamos a sua subscrição e reembolsamos no prazo de 14 dias a contar da receção, pelo mesmo meio de pagamento utilizado. Se pediu que o seu acesso Pro começasse de imediato, é deduzida a parte correspondente ao tempo utilizado até à livre resolução.',
    nonEu: 'O direito legal de livre resolução aplica-se a consumidores residentes na UE/no EEE. Se não se aplicar a si (por exemplo, por viver na Suíça), tratamos a sua declaração como um cancelamento no fim do período já pago.',
    sign: 'Blackjack Trainer',
  },
  tr: {
    subject: 'Cayma bildiriminizin alındı onayı',
    intro: 'Sözleşmeden cayma bildiriminizi aldık. Bu e-posta, bildirimin içeriğini ve alındığı tarih ile saati onaylar.',
    content: p => `Cayma bildiriminizin içeriği: Aşağıdaki hizmetin sunulmasına ilişkin sözleşmemden cayıyorum: ${p}.`,
    name: 'Ad', email: 'E-posta', contract: 'Sözleşme', received: 'Alındığı tarih',
    plan: { monthly: 'aylık abonelik', yearly: 'yıllık abonelik', unknown: 'abonelik' },
    since: 'başlangıç',
    next: 'Bundan sonra: aboneliğinizi sonlandırır ve ödemenizi, alındıktan sonra 14 gün içinde ödeme yaptığınız yöntemle iade ederiz. Pro erişiminizin hemen başlamasını talep ettiyseniz, caymaya kadar kullanılan süreye düşen pay düşülür.',
    nonEu: 'Yasal cayma hakkı AB/AEA’da ikamet eden tüketiciler için geçerlidir. Sizin için geçerli değilse (örneğin İsviçre’de yaşıyorsanız), beyanınızı ödenmiş dönemin sonunda geçerli bir iptal olarak işleme alırız.',
    sign: 'Blackjack Trainer',
  },
}

/** The operator, as the e-mails sign off. Kept in step with `legal-meta.ts`. */
export const OPERATOR_SIGNATURE = 'Impact Trading & Consulting GmbH · Neuhausweg 5, 8810 Horgen · info@impact-consult.ch'

/** "Blackjack Trainer Pro, Jahresabo, seit 28. November 2026" */
export function contractLine(r: Pick<WithdrawalRecord, 'plan' | 'subscriptionStartedAtMs' | 'locale'>): string {
  const c = RECEIPT[r.locale]
  const plan = c.plan[r.plan ?? 'unknown']
  const since = r.subscriptionStartedAtMs ? `, ${c.since} ${formatDay(r.subscriptionStartedAtMs, r.locale)}` : ''
  return `Blackjack Trainer Pro, ${plan}${since}`
}

/** The confirmation of receipt sent to the customer (plain text). */
export function receiptEmail(r: WithdrawalRecord): { subject: string; text: string } {
  const c = RECEIPT[r.locale]
  const product = contractLine(r)
  const text = [
    c.intro,
    '',
    c.content(product),
    '',
    `${c.name}: ${r.name}`,
    `${c.email}: ${r.email}`,
    `${c.contract}: ${product} (${r.contractRef})`,
    `${c.received}: ${formatReceivedLocal(r.receivedAtMs, r.locale)} (${formatUtcIso(r.receivedAtMs)})`,
    '',
    c.next,
    '',
    c.nonEu,
    '',
    `— ${c.sign}`,
    OPERATOR_SIGNATURE,
  ].join('\n')
  return { subject: `${c.subject} — ${formatUtcIso(r.receivedAtMs)}`, text }
}

/** The notification to the owner (English, with the assessment). */
export function ownerEmail(r: WithdrawalRecord, a: WithdrawalAssessment): { subject: string; text: string } {
  const yesNo = (v: boolean | null) => (v === null ? 'unknown' : v ? 'yes' : 'no')
  const money = (m: number | null) => (m === null || !a.currency ? 'unknown' : formatMoney(m, a.currency))
  const text = [
    'A withdrawal (Widerruf) was received through the account page.',
    '',
    `Received:        ${formatUtcIso(r.receivedAtMs)}`,
    `Withdrawal id:   ${r.id}`,
    `User id:         ${a.userId}`,
    `Name:            ${r.name}`,
    `E-mail:          ${r.email}`,
    `Contract:        ${contractLine({ ...r, locale: 'en' })} (${r.contractRef})`,
    `Started:         ${r.subscriptionStartedAtMs ? formatUtcIso(r.subscriptionStartedAtMs) : 'unknown'}`,
    `Language:        ${r.locale}`,
    '',
    `Within 14 days:  ${yesNo(a.withinPeriod)}`,
    `Billing country: ${a.country ?? 'unknown (no address at Stripe)'}`,
    `Immediate start requested (checkout consent): ${yesNo(a.consentedToImmediateStart)}`,
    `Paid:            ${money(a.paidMinor)}`,
    `Days used/term:  ${a.daysUsed ?? '?'} / ${a.daysInTerm ?? '?'}`,
    `Refund (computed): ${money(a.refundMinor)}`,
    '',
    'Formula: consent given → paid × (1 − daysUsed / daysInTerm), rounded to the cent; no consent → paid in full.',
    'EU/EEA consumer within the period → refund within 14 days of receipt via the original payment method, and cancel the subscription immediately.',
    'Outside the EU/EEA (incl. Switzerland) → no statutory right: cancel at period end, no refund.',
    'See docs/STRIPE-SETUP.md §9.',
  ].join('\n')
  const flag = a.withinPeriod === false ? ' [OUTSIDE 14 DAYS]' : ''
  return { subject: `Widerruf received: ${r.email}${flag}`, text }
}
