// What the paywall is allowed to say a plan costs.
//
// The amounts used to live in `src/services/pro-features.ts` as literals, next
// to a comment asking whoever changed a price in Stripe to change them here as
// well. That is not a mechanism, and it did not hold: on 10 August 2026 the
// prices were re-cut for Swiss VAT, and for a while the page advertised
// CHF 8.90 while the configured price still charged 7.90.
//
// So the page stops claiming a number and asks for one. The price ids stay
// server-side — the client never names a price, here or at checkout — and this
// function resolves them to the amounts Stripe will actually bill.
//
// Deploy with `--no-verify-jwt`, like the other browser-facing functions. Not
// because this one is unauthenticated — it deliberately is, prices are public
// — but because the platform's JWT gate also rejects the CORS *preflight*, and
// an OPTIONS request carries no Authorization header. With the gate on, the
// preflight 401s and the browser never sends the real call: "Failed to send a
// request to the Edge Function", with nothing wrong inside the function.
//
// The price ids and the secret key stay here regardless. Only the amounts leave.
//
// Secrets: STRIPE_SECRET_KEY, STRIPE_PRICE_MONTHLY, STRIPE_PRICE_YEARLY.

import Stripe from 'https://esm.sh/stripe@18?target=deno'
import { corsHeaders } from '../_shared/cors.ts'
import { toPlanPrice, type PlanPrice } from '../_shared/plan-price.ts'
import { parseEcbRates, ratesFrom, type EuroRates } from '../_shared/fx-rates.ts'

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
  apiVersion: '2025-01-27.acacia',
  httpClient: Stripe.createFetchHttpClient(),
})

/** Same allowlist as create-checkout-session, and deliberately the same shape. */
const PLAN_PRICES: Record<string, string | undefined> = {
  monthly: Deno.env.get('STRIPE_PRICE_MONTHLY'),
  yearly: Deno.env.get('STRIPE_PRICE_YEARLY'),
}

/**
 * The last good answer, kept for a few minutes.
 *
 * This function is public — the landing page calls it for every visitor — and
 * each call used to make two live `prices.retrieve` requests. A loop against it
 * spent the account's Stripe rate limit, which checkout and the webhook share:
 * the webhook would recover on retry, checkout would simply fail. Prices change
 * a few times a year, by hand, so five minutes of staleness costs nothing.
 * Only a complete, validated answer is kept; a failure is never cached.
 */
const CACHE_MS = 5 * 60_000
let cached: { plans: PlanPrice[]; at: number } | null = null

/**
 * The ECB's daily rates, for the "≈ $82" hint under the price
 * (`_shared/fx-rates.ts`). Kept 12 hours; a failed fetch is remembered for
 * 10 minutes so a dead ECB costs one slow request, not one per visitor.
 * Never blocks the prices: without rates the answer simply has none.
 */
const ECB_URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml'
const RATES_MS = 12 * 60 * 60_000
const RATES_RETRY_MS = 10 * 60_000
let ratesCache: { rates: EuroRates | null; at: number } | null = null

async function euroRates(): Promise<EuroRates | null> {
  const now = Date.now()
  if (ratesCache && now - ratesCache.at < (ratesCache.rates ? RATES_MS : RATES_RETRY_MS)) {
    return ratesCache.rates
  }
  try {
    const res = await fetch(ECB_URL, { signal: AbortSignal.timeout(3000) })
    if (!res.ok) throw new Error(`ECB answered ${res.status}`)
    const rates = parseEcbRates(await res.text())
    ratesCache = { rates: Object.keys(rates).length > 1 ? rates : null, at: now }
  } catch (e) {
    console.warn('exchange rates unavailable', e)
    ratesCache = { rates: null, at: now }
  }
  return ratesCache.rates
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req)
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: {
        ...cors,
        'Content-Type': 'application/json',
        // Private, not public: the answer carries a per-origin CORS header,
        // and the protection that matters is the in-memory copy above.
        'Cache-Control': status === 200 ? 'private, max-age=300' : 'no-store',
      },
    })

  // Rates from the plans' currency into the visitor currencies, or none.
  const withRates = async (plans: PlanPrice[]) => {
    const euro = await euroRates()
    const rates = euro && plans[0] ? ratesFrom(plans[0].currency, euro) : null
    return rates ? { plans, rates } : { plans }
  }

  if (cached && Date.now() - cached.at < CACHE_MS) return json(await withRates(cached.plans))

  try {
    const plans: PlanPrice[] = []

    for (const [id, priceId] of Object.entries(PLAN_PRICES)) {
      // A missing id is a deployment that was never finished. Saying so beats
      // returning a short list that the paywall would render as "this plan does
      // not exist" — the plan exists, the configuration does not.
      if (!priceId) throw new Error(`no price configured for the ${id} plan`)

      // `toPlanPrice` refuses an archived, one-off, or non-flat price. Each of
      // those is a real way to bill the wrong amount silently, and each is
      // covered by a test in `_shared/plan-price.test.ts`.
      // `currency_options` carries the fixed euro and dollar amounts, so the
      // page can show a visitor their own currency (`options` on the answer).
      plans.push(toPlanPrice(id, await stripe.prices.retrieve(priceId, { expand: ['currency_options'] })))
    }

    cached = { plans, at: Date.now() }
    return json(await withRates(plans))
  } catch (e) {
    // Logged in full, returned in outline. The message can name a price id and
    // the shape of the misconfiguration, which belongs in the function logs and
    // not in the response to an anonymous caller.
    console.error('could not resolve plan prices', e)
    return json({ error: 'Prices are unavailable.' }, 503)
  }
})
