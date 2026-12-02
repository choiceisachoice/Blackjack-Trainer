// ADR-002: create a Stripe Checkout Session for the signed-in user.
//
// Auth: the caller's Supabase JWT, verified INSIDE this function by `getUser`.
// It is deployed with `--no-verify-jwt` on purpose: the platform gate rejects
// the browser's CORS preflight, which carries no Authorization header, and the
// user sees "Failed to send a request to the Edge Function". Turning the gate
// off does not weaken anything — an unauthenticated caller gets a 401 below.
//
// The plan is chosen from a server-side allowlist — the client never sends a
// price id or an amount. The body is `{ plan, locale, currency }`; `currency`
// is the one the page showed (chf/eur/usd) and is only honoured where the
// price has a fixed amount in it (`_shared/plan-price.ts` → checkoutCurrency); `locale` (one of the
// seven site languages, else English) picks Checkout's language and the
// language of the withdrawal consent text (`_shared/checkout-consent.ts`).
//
// Secrets (supabase secrets set): STRIPE_SECRET_KEY, STRIPE_PRICE_MONTHLY,
// STRIPE_PRICE_YEARLY, APP_URL. Platform-provided: SUPABASE_URL,
// SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.

import Stripe from 'https://esm.sh/stripe@18.5.0?target=deno'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0?target=deno'
import { APP_URL, corsHeaders } from '../_shared/cors.ts'
import { isRateLimited, RATE_LIMITED_BODY } from '../_shared/rate-limit.ts'
import { requireWrite } from '../_shared/db.ts'
import { firstBillable } from '../_shared/customer.ts'
import { checkoutLocale, consentMessage } from '../_shared/checkout-consent.ts'
import { checkoutCurrency } from '../_shared/plan-price.ts'

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
  apiVersion: '2025-01-27.acacia',
  httpClient: Stripe.createFetchHttpClient(),
})

const PLAN_PRICES: Record<string, string | undefined> = {
  monthly: Deno.env.get('STRIPE_PRICE_MONTHLY'),
  yearly: Deno.env.get('STRIPE_PRICE_YEARLY'),
}

/**
 * Whether Stripe works out the tax itself, from the customer's billing address.
 *
 * VAT here is owed for customers in Switzerland and for nobody else. A fixed
 * tax rate cannot express that: the Checkout Session is created *before* the
 * customer types an address, so at that moment there is no way to know which
 * country they are in. Attaching a Swiss rate would apply it to everyone, and
 * a German customer's invoice would claim Swiss VAT.
 *
 * Stripe Tax decides at payment time from the address actually entered: Swiss
 * address → 8.1% split out of the price and shown; anywhere the operator has no
 * registration → no tax line at all. That is the rule, enforced by the party
 * that can see the address.
 *
 * Behind a flag because it depends on dashboard state this deploy cannot check:
 * Stripe Tax must be active, the Swiss registration entered, and both prices set
 * to `tax_behavior: inclusive`. Enabling it before any of that is true makes
 * Stripe reject every session — i.e. no one can buy anything. Off by default,
 * switched on once the dashboard is ready.
 */
const AUTOMATIC_TAX = /^(1|true|on|yes)$/i.test(Deno.env.get('STRIPE_AUTOMATIC_TAX')?.trim() ?? '')

Deno.serve(async (req) => {
  const cors = corsHeaders(req)
  const json = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, 'Content-Type': 'application/json' },
    })

  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  try {
    // Identify the caller from their JWT.
    const authHeader = req.headers.get('Authorization') ?? ''
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    )
    const { data: { user }, error: userErr } = await supabase.auth.getUser()
    if (userErr || !user) return json({ error: 'Not authenticated' }, 401)

    // Choose the price from the allowlist — never trust a client-sent price.
    //
    // An unreadable body used to fall back to the monthly plan. Nobody was
    // charged unseen — Stripe states the amount before payment — but a purchase
    // path should not have a default: a garbled request is a bug somewhere, and
    // answering it with a sale hides the bug behind a plausible outcome. It now
    // takes the same 400 an unknown plan does.
    const body = await req.json().catch(() => null)
    const plan = (body as { plan?: string } | null)?.plan
    const priceId = plan ? PLAN_PRICES[plan] : undefined
    if (!priceId) return json({ error: 'Unknown plan' }, 400)

    // The app's language, allowlisted (anything else is English). It sets the
    // language Checkout is drawn in and the language of the consent text
    // below — the consent has to be in a language the customer reads, or it
    // is not an informed one.
    const locale = checkoutLocale((body as { locale?: unknown } | null)?.locale)

    // Reuse the user's Stripe customer if we have one; otherwise create it and
    // persist it (service_role, so the entitlement trigger allows the write).
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
    // One account in a loop must not use up the Stripe rate limit (or the
    // mail quota) every other customer shares. Fails open; see rate-limit.ts.
    if (await isRateLimited(admin, user.id, 'checkout')) return json(RATE_LIMITED_BODY, 429)
    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('stripe_customer_id')
      .eq('id', user.id)
      .maybeSingle()
    // A failed read is NOT "no stored customer": treating it so could create a
    // second Stripe customer, overwrite the stored id and sell a second
    // subscription. Refuse; the customer retries.
    if (profileError) {
      console.error('profile read failed', profileError)
      return json({ error: 'Could not start checkout' }, 500)
    }

    let customerId = profile?.stripe_customer_id as string | undefined

    // A customer deleted in the Stripe dashboard leaves a dead id behind, and
    // every checkout on it would fail with "No such customer" forever. Treat it
    // as missing, so the e-mail lookup below adopts or creates a live one.
    if (customerId) {
      const stored = await stripe.customers.retrieve(customerId)
      if (stored.deleted) {
        console.warn(`stored customer ${customerId} for user ${user.id} is deleted; replacing it`)
        customerId = undefined
      }
    }

    // No stored customer does NOT mean no customer.
    //
    // It used to be treated that way, and that was the hole: the
    // already-subscribed check lived in the `else` below, so a missing id
    // skipped it entirely, a second Stripe customer was created, and the same
    // person was sold a second subscription against the same card.
    //
    // The id goes missing for two reasons. One was a write that was never
    // checked (fixed above, and now fatal). The other survives: an account
    // deleted and signed up again gets a fresh profile row whose entitlement
    // columns the trigger correctly nulls, while Stripe still holds the old
    // customer — and its live subscription.
    //
    // So ask Stripe. Every customer under this email is checked for a live
    // subscription before anything is sold, and one of them is adopted rather
    // than adding another to the pile. Email is a weak identity in Stripe — it
    // can be changed, two people can share one — but it is the only link that
    // survives a Supabase user being replaced, and the cost of matching too
    // eagerly (reusing a customer) is far below the cost of not matching
    // (billing someone twice).
    //
    // Only when nothing is stored: for an ordinary returning subscriber this
    // adds no API calls at all.
    //
    // Only for a confirmed address. Adopting hands over the customer's portal
    // (invoices, card, address, cancel), so it must not be reachable by
    // someone who merely typed another person's email at sign-up. Supabase
    // requires confirmation today; this keeps that true if the setting ever
    // changes.
    // ⚠ Never ADOPT a customer by e-mail. Production signs up with e-mail
    // confirmation off (`mailer_autoconfirm`), so `email_confirmed_at` proves
    // nothing: anyone could register a paying customer's address and adopt
    // their Stripe customer — their billing portal (card, address, invoices,
    // cancel), their Pro, their withdrawal. Found 1 Dec 2026.
    //
    // What stays is the part that protects against a double charge: if any
    // customer under this e-mail is being billed, refuse to sell, without
    // writing anything. A genuine owner who deleted their account and signed up
    // again is then helped by hand (support), which is rare; a hijack is not.
    if (!customerId && user.email) {
      const byEmail = await stripe.customers.list({ email: user.email, limit: 100 })
      for (const candidate of byEmail.data) {
        const subs = await stripe.subscriptions.list({
          customer: candidate.id,
          status: 'all',
          limit: 100,
        })
        if (firstBillable(subs.data)) {
          console.warn(`user ${user.id}: e-mail matches billed customer ${candidate.id}; refused a second subscription, nothing adopted`)
          return json({ alreadySubscribed: true })
        }
      }
    }

    if (!customerId) {
      // Keyed per user: two checkouts started at once (two tabs, or the
      // resumed checkout after sign-up plus a click) used to create two
      // customers, and the second write won — the subscription sat on one,
      // the portal opened the other, and the payer could not cancel. With the
      // key, Stripe returns the same customer to both for 24 hours.
      const customer = await stripe.customers.create(
        { email: user.email, metadata: { supabase_user_id: user.id } },
        { idempotencyKey: `customer-for-user-${user.id}` },
      )
      customerId = customer.id

      // Checked, and fatal if it did not land.
      //
      // This write was previously fire-and-forget, and `supabase-js` neither
      // throws nor reports a write that matched nothing — so a lost one was
      // completely silent and checkout carried on to take the money. The
      // customer still got what they paid for, because the webhook resolves
      // them through the subscription metadata rather than this column. What
      // they lost was the way back: the customer portal needs this id, so they
      // ended up **paying with no way to cancel**. It also disarmed two other
      // guards — a second "Go Pro" would create a second Stripe customer and
      // sell a second subscription, and `invoice.payment_failed` would match no
      // row and never downgrade them.
      //
      // So: fail here, before a Checkout Session exists and before anyone is
      // charged. The customer sees an error and retries. Refusing a sale is
      // cheap; an uncancellable subscription is not.
      //
      // The Stripe customer created a moment ago is left orphaned. That is the
      // right trade — an unused customer object costs nothing, and the retry
      // either finds it or makes another.
      const saved = await admin
        .from('profiles')
        .update({ stripe_customer_id: customerId })
        .eq('id', user.id)
        .select('id')
      requireWrite(saved, `recording stripe customer ${customerId} for user ${user.id}`)
    } else {
      // Refuse a second subscription for someone who already pays.
      //
      // Runs for an adopted customer too, which repeats a check the adoption
      // loop just made. Deliberate: one extra API call on a rare path, and the
      // subscription list is exactly the kind of state that can change between
      // two calls. On a money path the cheap redundant read wins.
      //
      // Nothing stopped this before. A subscriber who came back to the public
      // landing page and clicked the price bought again: two subscriptions on
      // one customer, two charges, and — because the webhook writes both into
      // the same profile row — an app that looked completely normal. The
      // customer would find out on their card statement, which is the worst
      // possible way to find out.
      //
      // The check belongs here rather than in the browser. The landing page is
      // public, the client's entitlement can be stale or absent, and a client
      // is not something to trust with "may this person be charged".
      //
      // Asked of Stripe, not of our own `profiles` row, because Stripe is the
      // system that will actually bill the card. A row that drifted out of sync
      // is precisely the case this needs to survive.
      //
      // `incomplete` is deliberately NOT blocking: an abandoned checkout leaves
      // one behind for about a day, and treating that as "already subscribed"
      // would lock someone out of retrying a payment they never completed.
      const existing = await stripe.subscriptions.list({
        customer: customerId,
        status: 'all',
        limit: 100,
      })
      const live = firstBillable(existing.data)
      if (live) {
        // 200 rather than 409: this is an outcome the UI has to act on, and
        // supabase-js turns a non-2xx into an opaque error whose body has to be
        // dug out of a Response. A result the caller can read is worth more
        // here than the tidier status code.
        return json({ alreadySubscribed: true, subscriptionId: live.id })
      }
    }

    // The currency to bill: the one the page showed, at the fixed amount set
    // on the price in Stripe, so the figure on the page is the figure at the
    // till. A returning customer keeps the currency they already pay in.
    // `null` (no fixed amount for it) leaves the choice to Adaptive Pricing,
    // which converts the CHF amount, as before.
    const price = await stripe.prices.retrieve(priceId, { expand: ['currency_options'] })
    const customer = await stripe.customers.retrieve(customerId)
    const customerCurrency = customer.deleted ? null : (customer.currency ?? null)
    const currency = checkoutCurrency(
      (body as { currency?: unknown } | null)?.currency,
      price,
      customerCurrency,
    )

    // One open checkout per customer. Two sessions created before either was
    // paid (two tabs, a double click, the resumed checkout after sign-up plus a
    // click) could BOTH be completed — two subscriptions, two charges. Expire
    // any still open before making the new one.
    const open = await stripe.checkout.sessions.list({ customer: customerId, status: 'open', limit: 20 })
    for (const old of open.data) {
      try {
        await stripe.checkout.sessions.expire(old.id)
      } catch (e) {
        // Already completed or expired in the meantime: nothing to close.
        console.warn(`could not expire open checkout ${old.id}`, e)
      }
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      // The user id is also carried by the customer metadata; keep it here too
      // so the webhook can resolve the user without a customer lookup.
      client_reference_id: user.id,
      subscription_data: { metadata: { supabase_user_id: user.id } },
      success_url: `${APP_URL}/app?checkout=success`,
      cancel_url: `${APP_URL}/app?checkout=cancelled`,
      allow_promotion_codes: true,
      locale,
      // The withdrawal consent (docs/STRIPE-SETUP.md §9). A required checkbox
      // the customer must tick to pay; its text is the EXPRESS request that
      // Pro start immediately plus the acknowledgement that a withdrawal then
      // costs the share of the time used (§ 357a Abs. 2 BGB / Art. 14(3)
      // Directive 2011/83/EU). Stripe records the tick on the session
      // (`consent.terms_of_service = 'accepted'`), and `withdraw-contract`
      // reads it back: no recorded consent, full refund.
      //
      // ⚠ Stripe refuses EVERY session with `terms_of_service: 'required'`
      // unless a Terms-of-service URL is set in Dashboard → Settings → Public
      // details. Set it before deploying this, or nobody can buy anything.
      consent_collection: { terms_of_service: 'required' as const },
      custom_text: {
        terms_of_service_acceptance: { message: consentMessage(APP_URL, locale) },
      },
      // A currency with a fixed amount is billed exactly, with Adaptive
      // Pricing off so nothing converts it. Without one, Adaptive Pricing
      // shows the customer's own currency, converted from CHF by Stripe (the
      // conversion cost is carried by the customer, Stripe's rule).
      ...(currency
        ? { currency, adaptive_pricing: { enabled: false } }
        : { adaptive_pricing: { enabled: true } }),
      ...(AUTOMATIC_TAX
        ? {
            automatic_tax: { enabled: true },
            // Stripe needs an address to decide the country, and it needs to be
            // asked for rather than guessed: an IP is wrong for anyone abroad
            // or on a VPN, and getting the country wrong here means charging or
            // not charging VAT wrongly.
            billing_address_collection: 'required' as const,
            // Required by Stripe whenever automatic tax runs against an
            // existing customer: the address the customer types has to be
            // written back, or the next invoice has nothing to work from and
            // renewals would be taxed differently from the first payment.
            customer_update: { address: 'auto' as const },
          }
        : {}),
    })

    return json({ url: session.url })
  } catch (e) {
    console.error('create-checkout-session failed', e)
    return json({ error: 'Internal error' }, 500)
  }
})
