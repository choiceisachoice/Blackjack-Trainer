# Stripe Setup — going live with Pro

The code (client gating, Edge Functions, migration) is in the repo. This is the
manual wiring you do in the Stripe and Supabase dashboards / CLI. Do it all in
**Stripe test mode first** and only switch to live keys once a full test
purchase works end to end.

See [ADR-002](./ADR-002-stripe-premium-gating.md) for the why.

## 1. Run the migration

Apply `supabase/migrations/20260710120000_stripe_entitlements.sql` to your
Supabase project (via `npx supabase db push`, or paste it into the SQL editor).
It adds the entitlement columns, the `stripe_events` idempotency ledger, and the
trigger that stops a user from writing their own entitlement.

**Verify the lock:** signed in as a normal user, try
`update profiles set subscription_status='active' where id = auth.uid();` from
the client — it must NOT change the value (the trigger reverts it).

## 2. Stripe: product, prices, portal

1. Create a **Product** ("Blackjack Trainer Pro").
2. Add two **recurring Prices**: monthly and yearly. Copy their `price_…` ids.
3. Enable the **Customer Portal** (Settings → Billing → Customer portal) and
   allow cancellation.
4. Nothing to change in the app. The prices shown on the paywall and the
   landing card are fetched from these Prices at runtime by `get-plan-prices`,
   so the amounts exist once, in Stripe. (They used to be literals in
   `src/services/pro-features.ts` kept in step by hand, which is how the page
   came to advertise CHF 8.90 while the configured price charged 7.90.)

### 2b. Dollar prices for everyone (1 Dec 2026)

The page shows the currency of the configured Stripe prices, to everyone.
The owner chose US dollars: **$79 / year and $9.99 / month**, tax behaviour
**inclusive**, on the Pro product (`price_1Uhw5AR3rB09i6YBzHIKSEk0` yearly,
`price_1Uhw5kR3rB09i6YBpW0kZMMQ` monthly — live mode). The old CHF prices
are archived; existing subscriptions renew on them unchanged.

Checkout bills dollars as well. `create-checkout-session` asks for Adaptive
Pricing, but Stripe only converts prices in one of the account's settlement
currencies, and this account settles in CHF only — so a Swiss or German
customer sees $79 and their bank converts. Adding a USD settlement account
in Stripe would switch local-currency checkout on with no code change.

Switching prices again: create the new prices → set `STRIPE_PRICE_YEARLY`
and `STRIPE_PRICE_MONTHLY` (Supabase → Edge Functions → Secrets) → check the
page → only then archive the old ones (an archived configured price makes
`get-plan-prices` refuse). A paid price cannot change currency. Check a
secret without seeing it: `supabase secrets list` shows SHA-256 digests —
compare with `printf %s <value> | sha256sum`.

Optional, not set up: fixed amounts per currency (`currency_options`) are
honoured by the code if ever added to a new price — the page then shows that
currency by the visitor's time zone and checkout bills it exactly.

## 3. Deploy the Edge Functions

```bash
# All of them use --no-verify-jwt. The webhook authenticates by Stripe signature;
# the others verify the user INSIDE the function (getUser on the passed token).
# Leaving the platform JWT gate on would reject the browser's CORS preflight
# (the OPTIONS request carries no JWT) → "Failed to send a request to the Edge Function".
supabase functions deploy create-checkout-session --no-verify-jwt
supabase functions deploy create-portal-session --no-verify-jwt
supabase functions deploy get-plan-prices --no-verify-jwt
supabase functions deploy stripe-webhook --no-verify-jwt
supabase functions deploy withdraw-contract --no-verify-jwt   # the withdrawal function, see §9
supabase functions deploy get-subscription --no-verify-jwt    # plan + amount on /account (2 Dec 2026)
```

## 4. Set the function secrets

```bash
supabase secrets set \
  STRIPE_SECRET_KEY=sk_test_… \
  STRIPE_WEBHOOK_SECRET=whsec_… \
  STRIPE_PRICE_MONTHLY=price_… \
  STRIPE_PRICE_YEARLY=price_… \
  APP_URL=http://localhost:5173      # your real origin in production
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` are injected by
the platform — do not set them, and never put any of these in a `VITE_*` var
(Vite inlines those into the client bundle).

## 5. Register the webhook

In Stripe → Developers → Webhooks, add an endpoint pointing at the deployed
`stripe-webhook` function URL
(`https://<project-ref>.functions.supabase.co/stripe-webhook`). Subscribe to:

- `checkout.session.completed`
- `customer.subscription.created`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `invoice.payment_failed`

Copy the endpoint's **signing secret** (`whsec_…`) into `STRIPE_WEBHOOK_SECRET`
(step 4).

## 6. Test end to end (test mode)

1. `stripe listen --forward-to https://<ref>.functions.supabase.co/stripe-webhook`
   (or use the dashboard endpoint) to see events.
2. Sign in, click **Go Pro**, pick a plan, pay with test card `4242 4242 4242 4242`.
3. Confirm `profiles.subscription_status` becomes `active` and the app unlocks
   the Pro modes on next load / re-fetch.
4. **Replay the same event twice** from the Stripe dashboard — the second must be
   a no-op (the `stripe_events` ledger dedupes it).
5. **Check the paywall shows the price you set**, and that it shows *nothing*
   rather than a stale figure when `get-plan-prices` is undeployed or failing.
6. **Send a live-mode event at a test-mode deployment** (or the reverse) — the
   webhook must answer 202 and write nothing. Production once accepted sandbox
   events and granted real Pro from a test card.
7. Open **Manage subscription** → cancel → confirm status flips and access ends
   at the period end.

## 7. Go live

> ⚠️ **Do this at deployment time, not on localhost.** Live keys charge real
> cards, and `APP_URL` must be the real production origin — Stripe redirects the
> customer to `${APP_URL}/app` after paying, which only works on a public domain.
> Live mode is entirely separate from test mode (separate keys, prices, webhook).

Ordered checklist:

1. **Deploy the app first** to its production domain (e.g. `https://app.example.com`)
   — this is the prerequisite; without it the post-payment redirect is broken.
2. In Stripe, flip the dashboard to **live mode** and re-create the product +
   the two recurring **prices** there (test-mode price ids do NOT work live).
   Note the new live `price_…` ids.
3. Add a **live-mode webhook endpoint** pointing at the same function URL
   (`https://<ref>.supabase.co/functions/v1/stripe-webhook`), same five events,
   and copy its **live** signing secret (`whsec_…`).
4. Grab the **live secret key** (`sk_live_…`) from the live API-keys page.
5. Update the Supabase secrets in one go:
   ```bash
   supabase secrets set \
     STRIPE_SECRET_KEY=sk_live_… \
     STRIPE_WEBHOOK_SECRET=whsec_…(live) \
     STRIPE_PRICE_MONTHLY=price_…(live) \
     STRIPE_PRICE_YEARLY=price_…(live) \
     APP_URL=https://app.example.com
   ```
   (No function redeploy needed — secrets are read at runtime.)
6. Enable the **live** Customer Portal (Settings → Billing → Customer portal).
7. Do **one real, low-value purchase** end to end, confirm `subscription_status`
   flips to `active`, then cancel it from the portal before announcing.

> ⚠️ There is only **one** set of Supabase secrets, so this is a switch, not a
> parallel setup. The moment `STRIPE_SECRET_KEY` holds an `sk_live_…`, the test
> card `4242…` no longer works against production. Do the full test-mode run
> first; you do not get to keep both.

## 8. VAT — Swiss customers only

The operator is a Swiss company selling to consumers. Swiss customers owe Swiss
VAT; customers elsewhere owe nothing here and must see no VAT line at all.

**A fixed Tax Rate cannot express that.** The Checkout Session is created before
the customer types an address, so at that point their country is unknown —
attaching a Swiss rate applies it to everyone, and a German customer's invoice
would claim Swiss VAT. Use **Stripe Tax**, which decides from the address the
customer actually enters.

Order matters; enabling the flag before the dashboard is ready makes Stripe
reject every session, and nobody can buy anything:

1. **Stripe → Tax**: activate Stripe Tax and add the **Switzerland**
   registration. Only registered jurisdictions get taxed; everywhere else
   produces no tax line, which is exactly the wanted behaviour.
2. **Product catalogue → both prices**: set **tax behaviour to `inclusive`**.
   The page shows final prices, so the VAT must be split *out* of 7.90, not
   added to it. Stripe allows this only while the behaviour is still
   `unspecified` — once set, it is permanent and a change means new prices.
3. Set the head-office address and a product tax code (digital services /
   SaaS) under **Settings → Tax**.
4. Only now: `supabase secrets set STRIPE_AUTOMATIC_TAX=on`
5. Redeploy `create-checkout-session`.
6. Buy once from a Swiss address and once with a non-Swiss address: the first
   invoice shows the VAT split out, the second shows no tax line and the same
   total.

Stripe Tax charges a per-transaction fee. A manually created Tax Rate
(`txr_…`) is cheaper but country-blind, so it is only correct for a business
that sells exclusively into one country and never checks.

The price note on the site (`VAT_NOTE` in `src/services/pro-features.ts`) names
Switzerland explicitly rather than being hidden from foreign visitors. Swiss
price-disclosure rules want the all-in figure shown to consumers, and a
sentence that says *who* the VAT applies to stays true for every reader —
unlike geolocation, which is wrong for anyone travelling or on a VPN.

## 9. Day-to-day: refunds and corrections

**A refund does not end Pro by itself.** The webhook listens to subscription
events, not to charges. Refunding a payment in the Stripe dashboard (or losing
a chargeback) leaves the subscription — and with it Pro — running. So a refund
is two steps: refund the payment, **then cancel the subscription immediately**
(Customers → the customer → Subscription → Cancel → *Immediately*). The
`customer.subscription.deleted` event that follows takes Pro away on its own.

**Correcting Pro by hand in the SQL editor needs the service-role claim.**
`protect_entitlement_columns` lets entitlement columns change only when
`auth.role()` says `service_role` — and `auth.role()` reads the request's JWT
claim, not the database role. The editor has no such claim, so a plain UPDATE
is quietly put back while reporting "UPDATE 1". (`set role service_role` does
not help, for the same reason.) Set the claim for one transaction:

```sql
begin;
select set_config('request.jwt.claim.role', 'service_role', true);
update public.profiles
set subscription_status = 'active', current_period_end = '2027-11-28T00:00:00Z'
where id = '<user id>';
commit;
```

Then read the row back: it must show the new values. Both halves are pinned
by `supabase/tests/manual-entitlement-fix.test.ts`. (The trigger is not widened
to the `postgres` role on purpose: SECURITY DEFINER functions run as `postgres`
too, and one of them updating a profile would then bypass the guard.)

### Withdrawals (Widerruf) — EU/EEA consumers, 14 days

The legal basis, as verified by the owner's advisor: consumers resident in the
EU/EEA may withdraw within 14 days of concluding the subscription (§ 355 BGB /
Art. 9 Directive 2011/83/EU). On withdrawal they are refunded in full — unless
they **expressly requested an immediate start and were informed beforehand**,
in which case they pay pro rata for the time used (§ 357a Abs. 2 BGB /
Art. 14(3) CRD). Customers outside the EU/EEA, Switzerland included: no
statutory right; they cancel to the end of the paid period, no refund (owner's
decision). The account page carries the withdrawal button required since
19 June 2026 (§ 356a BGB, Directive (EU) 2023/2673).

**How it arrives.** The customer presses "Vertrag widerrufen" in `/account`,
confirms name, contract and e-mail, presses "Widerruf bestätigen".
`withdraw-contract` writes a row to `contract_withdrawals` **first**, then
mails the confirmation of receipt (Resend) to the customer and a notification
to `info@impact-consult.ch`. A withdrawal by e-mail is just as valid — handle
it the same way, by hand.

**What to do with one** (within days, the refund deadline is 14 days from receipt):

1. Read the owner e-mail, or in the SQL editor:
   ```sql
   select received_at, name, email, contract_ref, plan, subscription_started_at,
          within_period, country, consent_immediate_start,
          amount_paid_minor, currency, days_used, days_in_term, refund_minor,
          email_sent, owner_notified
   from public.contract_withdrawals order by received_at desc;
   ```
2. **Decide whether the statutory right applies.** `within_period` is computed
   from Stripe's `start_date`: the day of conclusion does not count, the
   period ends at the end of the 14th day after it, taken at the *latest*
   midnight of any EU/EEA time zone (never shorter than the statute).
   `country` is the billing address at Stripe, if any — an indication of
   residence, not proof. EU/EEA consumer and in time → refund. Otherwise
   (outside the period, or resident outside the EU/EEA incl. Switzerland) →
   treat it as a cancellation at period end, no refund, and tell the customer.
3. **The refund amount.** `refund_minor` is the computed suggestion, in the
   invoice currency:
   - `consent_immediate_start = true` (the customer ticked the Checkout box):
     **refund = paid × (1 − daysUsed / daysInTerm)**, rounded to the cent
     (half-up). `daysUsed` = started 24-hour days since the subscription
     began (a started day counts as used); `daysInTerm` = days of the paid
     period (365/366 for a year, 28–31 for a month).
     Example: yearly 69 CHF, 13 days used →
     69 × (1 − 13/365) = 69 × 352/365 = **66.54 CHF** (compensation 2.46 CHF).
   - `consent_immediate_start` false or null (bought before the consent box
     existed, or unknown): **full refund**.
   - `amount_paid_minor` comes from the subscription's latest invoice. With a
     promotion code or Adaptive Pricing (customer paid in EUR/USD) it differs
     from the list price — refund what was actually paid, in the currency it
     was paid in. Check the invoice in Stripe before refunding.
4. **Refund in Stripe**: Payments → the payment → Refund → partial amount =
   `refund_minor` / 100. Same payment method, no fee to the customer.
5. **Cancel the subscription immediately** (Customers → Subscription → Cancel →
   *Immediately*, no proration credit). A refund alone does not end Pro — see
   above. The `customer.subscription.deleted` event removes Pro.
6. If `email_sent` is false, the customer got no confirmation e-mail (they saw
   the receipt on screen with a print button). Send one by hand with the
   content and the received date/time. A repeat press of the button retries
   both e-mails automatically.

**One-time setup, in this order** (owner only; never paste keys into chat or the repo):

1. **Stripe → Settings → Public details → Terms of service URL**:
   `https://black-jack-training.com/terms`. Required *before* deploying the new
   `create-checkout-session`: with `consent_collection.terms_of_service:
   'required'` Stripe rejects every Checkout Session while no URL is set —
   nobody could buy anything. Do it in live and in test mode.
2. **Resend**: verify the sending domain `send.black-jack-training.com` (EU
   region), create an API key with *sending access* only, then
   `npx supabase secrets set RESEND_API_KEY=re_…` — run by the owner. Without
   it withdrawals are still recorded; only the e-mails fail (logged loudly,
   `email_sent = false`).
3. **Migration**: paste `supabase/migrations/20261201120000_contract_withdrawals.sql`
   into the SQL editor and run it (idempotent). Then check
   `select jobname from cron.job;` lists `contract-withdrawals-purge`.
4. **Deploy**:
   ```bash
   npx supabase functions deploy withdraw-contract --no-verify-jwt
   npx supabase functions deploy create-checkout-session --no-verify-jwt
   ```
5. **Test (test mode)**: buy yearly with `4242…`, tick the box, open
   `/account` → "Vertrag widerrufen" → confirm. Expect: receipt on screen, two
   e-mails, one row with `within_period = true`,
   `consent_immediate_start = true`, `refund_minor` ≈ `6900 × (1 − 1/365)`.
   Press again: the same receipt, no second row.
