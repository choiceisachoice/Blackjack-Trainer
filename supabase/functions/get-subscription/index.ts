// The signed-in customer's own plan and amount, for the account page.
//
// Read-only: it lists the caller's subscriptions in Stripe and returns one
// line's worth of facts (`_shared/subscription-summary.ts`). It never takes a
// customer or subscription id from the request — the customer comes from the
// caller's own profile, so nobody can ask about someone else's contract.
//
// The caller's JWT is verified INSIDE this function by `getUser`; deploy with
// `--no-verify-jwt`, like the others, because the platform gate would reject
// the browser's CORS preflight, which carries no Authorization header.
//
// Secrets: STRIPE_SECRET_KEY. Platform: SUPABASE_URL, SUPABASE_ANON_KEY,
// SUPABASE_SERVICE_ROLE_KEY.

import Stripe from 'https://esm.sh/stripe@18.5.0?target=deno'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0?target=deno'
import { corsHeaders } from '../_shared/cors.ts'
import { isRateLimited, RATE_LIMITED_BODY } from '../_shared/rate-limit.ts'
import { summarizeSubscription, type StripeSubscriptionLike } from '../_shared/subscription-summary.ts'

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
  apiVersion: '2025-01-27.acacia',
  httpClient: Stripe.createFetchHttpClient(),
})

Deno.serve(async (req) => {
  const cors = corsHeaders(req)
  const json = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    })

  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } },
    )
    const { data: { user }, error: userErr } = await supabase.auth.getUser()
    if (userErr || !user) return json({ error: 'Not authenticated' }, 401)

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
    // One account in a loop must not use up the Stripe rate limit (or the
    // mail quota) every other customer shares. Fails open; see rate-limit.ts.
    if (await isRateLimited(admin, user.id, 'subscription')) return json(RATE_LIMITED_BODY, 429)
    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('stripe_customer_id')
      .eq('id', user.id)
      .maybeSingle()
    if (profileError) throw new Error(`profile read failed: ${profileError.message}`)

    const customerId = profile?.stripe_customer_id as string | undefined
    if (!customerId) return json({ subscription: null })

    const list = await stripe.subscriptions.list({
      customer: customerId,
      status: 'all',
      limit: 10,
      // No `expand` for `currency_options`: the path would be five levels
      // deep and Stripe allows four. Today every subscription is billed in its
      // price's own currency, so the options are not needed; a mismatch makes
      // the summary null (no line on the page), never a wrong figure.
    })
    return json({ subscription: summarizeSubscription(list.data as unknown as StripeSubscriptionLike[]) })
  } catch (e) {
    console.error('get-subscription failed', e)
    return json({ error: 'Internal error' }, 500)
  }
})
