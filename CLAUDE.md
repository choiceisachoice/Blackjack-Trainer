# CLAUDE.md – Blackjack Card Counting Trainer

## Project Overview
Web-based Blackjack Card Counting Trainer with realistic shoe simulation (6 decks, 312 cards),
the **Hi-Lo** counting system, Basic Strategy, Illustrious 18 / Fab 4 Deviations, training modes,
and a full Casino Session table.

**PRD Document:** See `docs/blackjack-trainer-prd.docx` for full feature specifications.
**Decisions Log:** See `docs/decisions-log.md` for all architectural and product decisions.

## Resolved Product Decisions
- **Counting system:** **Hi-Lo only** in the UI (real card counters use Hi-Lo). The engine still
  defines the other systems — they are tested but intentionally not exposed in the UX.
- **Training modes:** Speed Drill, **Flashcards** (all basic-strategy hands + deviations; replaced
  the old "Table Counting"/"Deviations" modes), Bet Spread, Deck Estimation, plus the **Casino
  Session** (full multi-seat table) and a **Learn** theory page.
- **Training Plan:** the modes are no longer a flat menu. A placement test puts a learner on a
  **curriculum** of stages, and the **Plan** answers "what do I do next" on every visit. The
  curriculum is a pure module (`src/services/curriculum.ts`); a threshold decides *when* a stage
  is finished, never whether the work happened — a failed attempt still counts as practice.
- **Persistence:** **Local-first with cloud sync.** Login is required (Supabase Auth); the app still
  works offline via localStorage, and the cloud is the source of truth once signed in. Sessions,
  achievements, level/XP and the bankroll log all sync (see ADR-001).
- **Monetization:** **Stripe subscriptions** (monthly/yearly) gate a **Pro** tier. Server side runs on
  Supabase Edge Functions; entitlement is written only by the signature-verified webhook (see ADR-002).
- **Free trial of the casino table** (22 Nov 2026): an account without Pro may play **ten hands
  at the real table, once** — counted per account when a hand is settled, not per visit. One
  entry point: the Casino Session card on the home screen says "Try 10 hands free" where its
  lock was (the nav lock goes with it), opens a three-line intro and then one fixed table
  (`trial-table.ts`: the default table, basic strategy graded, review after every hand; the
  count, several hands and the setup screen stay Pro). A quiet label in the table's status bar
  counts down; after the last hand comes the ordinary summary, then the paywall with one line
  from the trial's own result (`trialPaywallLine`). The count lives in `bjt_casino_trial` and in
  `profiles.settings.casino_trial_hands`, merged by MAX in `profiles-sync` — no migration, no
  table, no new analytics event. It is a **client-side counter** and says so in
  `services/casino-trial.ts`: fine for a trial, never the model for Pro. `isModeLocked` in
  `pro-features.ts` is the one rule the lock and the door share.
- **UI Language:** English
- **UI Theme:** **Dark-luxury only** (near-black `#070809` + gold `#d4a847`), in the style of
  Linear/Resend/Raycast. The Casino Session uses a realistic green-felt table within that shell.
- **First paint:** the **public pages get no loading screen** (13 Nov 2026). They arrive
  prerendered and stay on screen; `main.tsx` fetches the page's chunk and the language first and
  then replaces the markup in one flagged commit (`src/boot/prerendered-boot.ts`,
  `src/routes/lazy-route.tsx`), so nothing blanks, re-animates or scrolls. An English page opened
  by a reader of another language is held invisible by `public/boot.js` until it is drawn in
  theirs. The **welcome loading screen is for `/app` only**, on the first visit of a session and
  only when the device holds a sign-in; it holds at 89% while auth and the chunk are outstanding
  and gives up after 9s (`src/components/common/intro-sequence.ts`). Every other wait inside the
  app is `AppSkeleton`, the trainer's own outline. Measured before the change: a chapter readable
  at 0.17 s was covered until 5.5 s. See `docs/AUDIT-2026-11-13.md`.
- **Gamification:** Achievements, levels/XP and daily/weekly challenges are implemented.

## Tech Stack
- **Framework:** React 19 with Vite 7
- **Language:** TypeScript (strict mode)
- **Styling:** Tailwind CSS 4 (`@theme` tokens; dark-luxury palette). Two faces: **Inter**
  for the interface (`--font-sans`) and **Instrument Sans** for display type
  (`--font-display`, used by the loading screen). Both self-hosted and subsetted in
  `public/fonts` with their OFL licences beside them — no runtime request leaves the origin
  for a font, deliberately.
- **State Management:** Zustand
- **Animations:** Framer Motion
- **Charts:** Recharts · **Icons:** lucide-react
- **Testing:** Vitest + @testing-library/react
- **Card Assets:** CSS/SVG-rendered cards (rank corner index + centre pip)
- **Persistence:** localStorage + **Supabase** (Auth, Postgres w/ RLS, Edge Functions). Local-first with
  cloud sync; login required. **Payments:** Stripe (subscriptions) via Edge Functions.

## Dev Server Commands

```bash
# Install dependencies:
npm install

# Dev Server starten (start):
npm run dev
# → Opens at http://localhost:5173

# Dev Server stoppen (stop):
# Press Ctrl+C in the terminal. This is a Windows machine — `lsof` does not
# exist here. To free the port when a process is orphaned, from PowerShell:
#   Get-NetTCPConnection -LocalPort 5173 | Select-Object -Expand OwningProcess | ForEach-Object { Stop-Process -Id $_ -Force }

# Run tests:
npm run test               # Watch mode
npm run test:run           # Single run
npm run test:coverage      # With coverage report

# Build for production:
npm run build
npm run preview            # Test production build locally

# Linting:
npm run lint

# Type checking:
npx tsc --noEmit

# Supabase (local development):
npx supabase start         # Start local Supabase
npx supabase stop          # Stop local Supabase
npx supabase db reset      # Reset local database
npx supabase migration new <name>  # Create new migration
```

## Public pages, prerendered, in seven languages

`npm run build` ends with `node scripts/prerender.mjs`: it builds
`src/entry-prerender.tsx` for Node, renders the seventeen public routes (`/`,
`/learn`, the eight chapters `/learn/<slug>`, `/strategy-chart`, `/try`,
`/card-counting-practice`, `/true-count-calculator`, `/terms`, `/privacy`,
`/contact`) in every language and writes 119 HTML files into
`dist` — `dist/learn/index.html`, `dist/de/learn/true-count/index.html` and
so on — plus `sitemap.xml` with hreflang alternates. The client does
**not** hydrate them; `main.tsx` reads the language prefix off the URL, opens
the router at that basename (`/de`) and replaces the markup in one commit,
once the page's chunk and language are loaded (no loading screen — see
*First paint* above). English lives at the root, the other six under a prefix.
A stored or browser language never changes a URL; a URL always sets the
language. `Reveal` renders plain on the server, or every landing section
would ship at `opacity: 0`. `usePageMeta` gives each page its own title,
description and canonical, prefix included.

The theory is public: `/learn` is the hub (summaries, FAQ, a link into
every chapter) and each chapter is a page of its own with its own title
and description in every language (`services/learn-topics.ts` maps the
message-key id to the URL slug; `meta.pages.learn-<slug>` carries the
head). One URL about eight subjects loses to eight pages about one each,
so the chapter text lives on the chapter page only and the hub links to
it. Inside the app the accordion still holds everything. The basic
strategy chart is public at `/strategy-chart` — the same component the app
shows, deviations still behind Pro — because a tool earns links where a
paragraph earns readers. The chapter pages and the chart share
`PublicShell`, so a visitor from a search result always has the same way
home and the same way in.

Two free tools have pages of their own (29 Nov 2026), for searches the site
had no page for ("card counting practice", "Kartenzählen üben", "true count
calculator", "True-Count-Rechner"…). **`/card-counting-practice`** is a
running-count drill without an account: 15/20/30 cards at three speeds on the
felt, the count entered at the end, the round laid out again with the count
under every card, then another round or the trainer (`?mode=signup`). It is
built from the Speed Drill's own pieces (`SpeedFelt`, `SpeedRunStage`,
`SpeedCountEntry`, `SpeedReview`, `SpeedVerdict`, `SpeedHint`) in
`components/tools/CountingPractice.tsx`; the cards are dealt from the
engine's shoe and counted by its Hi-Lo engine in `services/count-practice.ts`
(a test checks every count against Hi-Lo written out by hand). It records
nothing — no session, no XP, no best, no request. **`/true-count-calculator`**
takes the running count and decks left, or cards dealt in a shoe of 1–8
decks, and gives the true count with the sum, the bet off the shared ramp
(`engine/betting/bet-ramp.ts`) and a rough edge; it opens on a worked example
(+6, three decks) so the first screen already has an answer.
`services/true-count-calculator.ts` uses the engine's `calculateTrueCount`
(nearest half, the trainer's rounding; the bet floors) and refuses what is not
a shoe (less than a quarter deck left — typed as decks or as cards seen — where
the table's own true count is zero too). Both pages
carry `WebApplication` + `BreadcrumbList` JSON-LD (`toolJsonLd`), a 150–250
word explainer under the tool, and their strings under the `tools` message
namespace. They are linked from the public footer, the landing (the "Hi-Lo
counting" item of the strip; the calculator in the footer) and the chapters
on counting, the true count, deck estimation and the bet spread.

## The trial round (`/try`)

Ten hands at the casino table without an account (23 Nov 2026; until then ten
flashcards, which a stranger found dull). It is the real table — `CasinoTable`,
the same cards, chips, deal animations and sounds, the same game loop
(`useGameLoop`) and engine — seated for a guest by `guestTableConfig`
(`casino-session/trial-table.ts`): the trial table's rules (6 decks, S17, 3:2,
DAS, late surrender, basic strategy graded), no other players, one fixed bet
of $100 in play money on a $1,000 bankroll, no review step. The visitor plays
every decision, insurance included; after each hand one line under the felt
says "right play" or names the spot and what was right
(`components/trial/trial-verdict.ts`, from the same hand record the casino
table's review reads). After the tenth, first a counting moment (29 Nov 2026, `TrialCount.tsx`,
`services/trial-count.ts`): "what's the running count now?", then the real Hi-Lo
count of every card dealt, the true count and what a counter would bet — so the
round shows what Pro sells, not only basic strategy. Then the summary: decisions right, won/lost, the play
money, the misses with the right play, then **Pro** (price from Stripe via the
plan-price store; a signed-out buyer goes through `/login` sign-up and
`setPendingCheckout`, so checkout opens on its own after sign-in), the free
account (what it gives: the plan and ten hands at the full table) and another
round. The round is one component, `components/trial/TrialRound.tsx`, framed
by `TrialStage` (one height for intro, every hand and the verdicts, held to
the screen below the header and above the cookie bar — `--stage-top`,
`--cookie-bar`), and it is offered in two places:

- **On the landing, directly under the hero** (`components/landing/PlaySection.tsx`,
  anchor `#play`) — because the pages that rank for "blackjack trainer" are
  trainers. Words above, the table full width below. The prerendered HTML
  carries the `<h2>`, one sentence and the empty felt with "Deal the first
  hand" (`components/trial/TrialIntro.tsx`, drawn small — `PRERENDER_FIT` —
  until the script measures). The felt is `CasinoTable`, already in the
  landing's chunk for the feature tiles; the game is not, and is fetched when
  the section nears the screen or the hero's second button is hovered
  (`trial-round-loader.ts`). The hero's second button (signed-out visitors
  only) scrolls there and deals. A signed-in visitor does not get the section.
- **At `/try`**, its own indexed page with its own canonical, linked from the
  videos: `<h1>` and a sentence above the same stage.

**The guest table records nothing**: no recorder, no live id (so no
`bjt_casino_live`), not the account trial counter, no XP, no request, and
`TableHouse.guest` keeps the loop from announcing the table to the sign-out
and from handing an unfinished session on at unmount. The summary does not
promise to keep the result. The only isolation rule left for the host pages:
a signed-in visitor is redirected to `/app` (on the landing: the section is
left out). `services/guest-trial.ts` keeps the other half for flashcard rounds
already on devices: ownerless data stamped with `bjt_guest_since` goes only to
an account created after the stamp (tested in
`services/supabase/guest-round-migration.test.tsx`).

## Demo recordings

`npm run demo:record` (optionally `-- speed casino`, `--rebuild` after a code
change) films the product scenes as `recordings/NN_scene.mp4`, 1080p30,
cursor drawn in. It builds the app once in offline mode into `dist-demo`,
serves it statically, seeds the browser with the demo learner from
`scripts/demo/fixture.mjs` (six weeks of sessions, level 12, three weak
hands, every first-run screen already seen), pins `Math.random` to a seed
per scene so the shoe and the flashcards deal the same way every run, and
cuts the load off the front of each clip. Nothing of this is in the app:
the app is filmed, it is not told. The clips are the website half of the
coach videos; the coach half comes from Synthesia and the two are cut
together in the Remotion project under `../Blackjack-Showcase`.

## Website analytics (ADR-003)

The operator's five numbers — visitors, page views, average session length,
registrations, paying customers — at `/admin/analytics`, computed in the
database from our own tables. No third-party script, no IP address, no user
agent string stored. Migration `20260925120000_website_analytics.sql`.

**How a page view travels.** `PageViewTracker` (mounted once in `App`, inside
the router) calls `analytics_track` on every route change with a random
visitor id from `localStorage.bjt_visitor_id`, the pathname (language prefix
included), the referrer's host and a device class. The function is
`SECURITY DEFINER` and is the **only** way a browser writes the analytics
tables — they have no INSERT/UPDATE policy at all, which is the point. The
server decides sessions: the visitor's latest one if active within **30
minutes**, else a new one. `analytics_ping` runs once a minute while the tab
is visible and once when it is hidden, so time on the last page counts.
`user_id` comes from `auth.uid()`, never from the client.

**Who may read.** `app_admins` is the admin role this project did not have
before. No client can insert into it; a user can read their own row, which is
how the account page knows whether to show the link and how `AdminRoute`
decides. The real check is inside `analytics_report`, which refuses anyone not
listed before touching a table. To make someone an admin, in the SQL editor:

```sql
insert into public.app_admins (user_id)
select id from auth.users where email = 'owner@example.com';
```

**The gate.** `services/analytics/consent.ts` → `analyticsAllowed()` is the one
place tracking can be switched off for a visitor. It already says no without
Supabase, under automation (`navigator.webdriver`, so the demo recorder is not
a visitor), and for Global Privacy Control or Do Not Track. If a consent banner
is ever required, its answer goes there and nothing else moves.

**Definitions** live on the SQL function and in the dashboard's footnote:
visitors = distinct visitor ids with a view in the range; sessions = started
in the range; average = mean of last activity − start; registrations =
`profiles.created_at` in the range; paying = `subscription_status = 'active'`
counted **now** (there is no history of when a subscription began, so this
number does not follow the range).

**Retention.** Visit statistics are kept **13 months** — the period the
privacy policy states and the default of `analytics_purge(interval)`, so the
job calls it without an argument and the two cannot drift. Migration
`20261118120000_client_failures.sql` schedules it with pg_cron, weekly
(`analytics-purge`, Mondays 03:15 UTC), next to `client-failures-purge`
(03:25, 90 days). The block only runs where pg_cron is available (not in
PGlite), unschedules a job of the same name first, and turns a failure to
schedule into a WARNING instead of failing the migration. Verified on the
live database on 16 Dec 2026: `select jobname from cron.job;` lists
`analytics-purge`, `client-failures-purge`, `analytics-events-purge`,
`contract-withdrawals-purge` and `practice-reminder`. Weekly means a row can
outlive its period by up to seven days; the policy says so.

**Client failures.** Same migration, same access pattern, one notch tighter:
`client_failures` has RLS on, no policy at all and every client privilege
revoked. `report_client_failure(place, message, path, build)` is the only
writer (anon and authenticated; `user_id` from `auth.uid()`, lengths capped,
at most 30 rows a minute across all callers), `client_failures_recent(limit)`
the only reader (admins, checked inside). The client half is
`services/failure-report.ts`, called by `logFailure` for an allowlist of seven
places; the list is the "Failures" section at the foot of `/admin/analytics`.

**Tests.** The SQL runs for real: `supabase/tests/` boots PGlite (Postgres in
WebAssembly) with a stub `auth` schema, applies every migration, and calls the
functions as `anon`, `authenticated` and the admin. Docker is not available
here, so this is what stands between a migration and `db push`.

## Prices: dollars everywhere, the customer's bank converts (1 Dec 2026)

**Owner's decision (1 Dec 2026):** one price in US dollars for every
visitor — **$79 / year, $9.99 / month**, tax-inclusive — on the page *and* at
checkout. The audience is ~95 % American. The page always shows the currency
of the Stripe price itself (`STRIPE_PRICE_MONTHLY` / `STRIPE_PRICE_YEARLY`,
read by `get-plan-prices`), so the currency is set in Stripe, not in code.
The old CHF prices (69 / 8.90) are archived; the subscriptions on them renew
unchanged.

**Checkout does not convert.** Verified live 1 Dec 2026 from Switzerland:
Checkout shows $79. Adaptive Pricing only converts a price whose currency is
one of the account's *settlement* currencies, and this account settles in
CHF only. A non-dollar card is converted by the customer's bank; Stripe
converts the payout to CHF (conversion fee on the owner's side). To get
local-currency checkout one day: add a USD settlement (bank) account in
Stripe — then the existing code already requests Adaptive Pricing.

`checkoutCurrency` never forces the price's own currency (forcing it would
switch Adaptive Pricing off). The code also still honours fixed amounts per
currency (`currency_options`, `services/price-currency.ts` picks one by the
browser's time zone) if they are ever added to a price; today none are.
Setup notes: `docs/STRIPE-SETUP.md` §2b.

## Withdrawal (Widerruf) — EU/EEA consumers

Since 19 June 2026 an EU online contract needs a withdrawal **button**
(§ 356a BGB, Directive (EU) 2023/2673). Built 30 Nov 2026; owner steps and
the refund procedure in `docs/STRIPE-SETUP.md` §9.

- **Checkout** (`create-checkout-session`): `consent_collection.terms_of_service:
  'required'` + `custom_text.terms_of_service_acceptance` — the customer's
  express request for an immediate start and the acknowledgement that a
  withdrawal costs the time used, in their language (`_shared/checkout-consent.ts`;
  the client sends `locale`, allowlisted, also sets Checkout's `locale`).
  ⚠ Needs the ToS URL in Stripe → Settings → Public details first, or every
  session is refused.
- **Account** (`components/account/WithdrawalSection.tsx`): "Vertrag widerrufen"
  while the subscription is ≤ 14 days old (client guess, `withdrawal-window.ts`,
  errs towards showing), always at `/account#withdraw` (account footer, Terms
  page) and whenever a receipt is on record → name, contract, e-mail →
  "Widerruf bestätigen" → receipt with date/time, print button.
- **Server** (`withdraw-contract`, `--no-verify-jwt`, getUser): contract = the
  caller's own Stripe subscription; writes `contract_withdrawals` **before**
  any e-mail (never lose a withdrawal), one per subscription (unique
  `contract_ref`; a repeat returns the first receipt and retries unsent mail),
  then Resend → customer receipt + owner notice to info@impact-consult.ch.
  Rules in `_shared/withdrawal.ts` (period, refund, texts), tested.
  `RESEND_API_KEY` missing → row kept, `email_sent = false`, loud log.
- **Table** (migration `20261201120000`, pasted by the owner): RLS on, a user
  reads own rows, no client write at all; outlives account deletion
  (`on delete set null`); purged after 3 years (pg_cron weekly).
- **Not automated, on purpose:** the refund and the immediate cancellation are
  done by the owner in Stripe. Refund formula: paid × (1 − daysUsed/daysInTerm),
  to the cent, only with the checkout consent; otherwise full.
- **Terms §7 / Privacy** in all seven languages carry the withdrawal
  information, the model form, the non-EU rule and Resend as processor.
- **Looking at it locally** (offline dev server): `localStorage.dev_withdrawal =
  'sent'` (or `'unsent'`) pretends a 3-day-old yearly subscription and answers
  the submit with a receipt; DEV-only, only without Supabase
  (`devWithdrawalPreview`).

## Count deviations at H17 tables (14 Dec 2026)

Four of the 22 indexes differ when the dealer hits soft 17 (`H17_INDEX` in
`engine/counting/deviations.ts`): 10 v A +3, 11 v A -1, 12 v 6 -3, surrender
15 v A -1. No source could be found online, so they were calculated: paired
playouts, six decks, DAS, 200 M per hand and rule; the same run lands within
about 0.6 of every S17 index used here, which is the check of the method.
`deviationsFor(table)` picks the list; chart, flashcards, table and the
Illustrious 18 chapter follow it.

## Videos in the theory chapters (14 Dec 2026)

`services/chapter-videos.ts` maps a chapter to a video of the channel — only
the newer films (15 Dec 2026); the first short clips are no longer linked. The
still is ours (`public/videos`); YouTube (`youtube-nocookie.com`, named in the
CSP's `frame-src`) is contacted only after the click, and the privacy policy
says so. A new video needs an entry there and a still, nothing else.

## Practice reminders (14 Dec 2026)

Opt-in e-mail after 5 days without practice, a second and last one after 14.
**The row in `practice_reminders` is the consent**; off deletes it. Switch:
account page, plus one offer on the home screen after three sessions. Who is
due: `claim_practice_reminders` (migration `20261214120000`); sending:
Edge Function `practice-reminder` (`--no-verify-jwt`, server key), called once
a day by Supabase Cron. Unsubscribe without sign-in: `/reminder-off#<token>`
and the mail program's own button. Live since 15 Dec 2026: the migration is
applied, the Cron job `practice-reminder` runs daily at 16:00 UTC (17:00 in
Switzerland), and a real reminder and its unsubscribe link were tested end to
end with a test account. Where the migration is missing, the switch and the
offer simply do not appear. Locally:
`localStorage.dev_reminder = 'off'` on the offline dev server.

## Challenges travel with the account (22 Dec 2026)

Daily and weekly challenges lived in `localStorage` only: a sign-out ended the
streak and offered a paid challenge again. They now sit in `profiles.settings`
(`daily_challenges`, `weekly_challenges`), merged in
`services/challenges/challenge-merge.ts`: completed days are a union, the
running one is whichever is further along. No migration. Known limit, shared
with all XP: the level merges by max, so XP earned at the same time on two
devices does not add up.

## Sign-in and password rules (23 Dec 2026)

- **A link never replaces who is signed in.** `services/supabase/url-session.ts`
  decides whether tokens in an address are used: only by a signed-out browser,
  or on `/reset-password`.
- **A password reset leaves nothing on the device.** The reset link signs the
  browser in, which copies history and bankroll onto it; after the change the
  page calls `signOutAndClearLocal`.
- **New passwords have at least 8 characters** (`services/password-rule.ts`);
  signing in still accepts 6, for accounts from before.
- **CI reads only** (`permissions: contents: read`), its actions are pinned to
  commits.

## The hand on a phone (23 Dec 2026)

On an upright phone `stackedPlayerZoom` gives the felt that is left over to the
player's own hand (one box only; up to 1.35x), and the other players are drawn
at 0.72 at most. `deal-origin.ts` is told the same zoom, or the cards would
start their flight beside the shoe.

On a phone held sideways ("Bots are playing…") the status line stands beside
the felt (`short:`), not on it, where the middle seats' cards covered it.

## Small rules from the check of 23 Dec 2026

- **Every page has one `<main>`**; a new page frame outside `PublicShell` and
  `TrainerApp` needs its own.
- **The nav bar judges its room by the widest menu label** (`besideTabs` in
  `NavBar.tsx`). Judged by the current one, tabs and menu alternated forever.
- **Finished stages are paid only once the account's data is here**
  (`use-learner-sync.ts`), or a new device pays them again.
- **A failed subscription load is asked again** (`failed` in the entitlement
  store, `installReconnectSync`): on `online`, on return to the tab, and after
  15 s with back-off. Until the answer it still counts as free, on purpose.
- **Signing in returns to `/account#withdraw`** as well as to `/app/...`: the
  Terms link there.

## From the review of 25 Dec 2026

Three independent readings of the code (server and sign-in, state and sync,
engine and table). Nothing was found that reaches another person's data or
grants Pro; on the default table nothing teaches or pays wrong.

- **A renewal does not lock a subscriber out.** The period end known to an
  open app runs out at the renewal; `selectIsPro` keeps Pro for
  `RENEWAL_GRACE_MS` (2 min, not for a subscription cancelled at the period's
  end) and `installReconnectSync` asks again 20 s and 90 s after the end, and
  on return to the tab (at most once a minute).
- **A bankroll entry whose push failed blocks the sign-out wipe**
  (`hasUnsentBankroll`, kept in memory in `bankroll-sync.ts`): it is sent
  again before sign-out and when the network is back; if it cannot be, the
  sign-out answers `'unsaved'` like a waiting session.
- **No card on a 21** (`turnOptions`): it stands by itself half a second
  later, and an H in between drew onto it.
- **A drill that ran over midnight counts on the day it ended**
  (`stats-store.ts`): the day's and week's lists are built from start times,
  so the session itself is always added.
- **The count check accepts the true count as taught**
  (`validateCountInput`): within 0.5 of the exact figure, or of the one with
  the decks left rounded to the nearest half.
- **The chart says what to do where its play is not on offer**
  (`fallbackOf`, `chart.ifNoDouble` / `chart.ifNoSurrender`): soft 18 v 4
  stands, 11 v 6 hits, 8,8 v A splits.
- **Two decks are graded on the 4–8 deck chart, and the setup says so**
  (`casino.setup.twoDeckHint`). The engine has no double-deck chart or index
  set; `getOptimalAction` never reads `numDecks`. Open, owner's call: build
  one, or drop the option.
- **Left as they are, on purpose:** the bet at the table passes from half to
  one and a half times the ramp bet (`isBetCorrect`), looser than the Bet
  Spread drill; the true count is rounded to the nearest half before the ramp
  floors it.

## From the outside review of 28 Dec 2026

- **Nothing is said about a card before it is down.** The dealing speed scales the
  steps, not a card's flight (620 ms). A step that deals a card the next step speaks
  about (Bust, 21, the settlement) gets `minDelayMs: CARD_LANDED_MS` (`letCardLand` in
  `useGameLoop.ts`). The dealer's total counts the hole card once it shows its face.
- **The training tables add up to a result, never to a balance.** Every table starts
  with its own bankroll, so the Table history shows "Total result" and no current
  bankroll, starting bankroll or ROI. `startingBankroll` stays in the store (synced).
- **A net result is not an edge.** Analytics says "Table result" and that it is mostly
  luck; the hourly rate of the real casino log says the same (`sim.rateNote`).
- **Analytics counts decisions, the table counts hands (rounds).** Never the same word.
- **A weak mode is named or not mentioned** (`weakMode` in `deriveInsight`).
- **The deck stack jumps, it does not glide**: the answers are open while it stands.
- **No "legal everywhere".** Laws differ; the texts say where counting is legal.
- **An insured round shows its sum in three parts** (`settlement-receipt.ts`): hand(s),
  insurance, net. Without settled insurance there is no receipt.
- **Insurance can be answered for all hands still open** (`handleInsurance(take, all)`);
  each hand is still recorded on its own. The buttons keep their place on the last hand.
- **A chart cell is explained beside the chart, never under it** (`ChartDetail`): a column
  from `lg` in the app, the slot over the summary from `xl` on `/strategy-chart`, else a
  sheet. The page moves only when the sheet would cover the cell.
- **A tap on an award opens it large** (`AwardDetail`); its tier stands as a word under
  every medal. "n of m" only for real counts (`award-count.ts`), never for hours or rates.
- **The profile's edit buttons say what they do** ("Change name", "Change picture").

## Dev-only screens

Routes that exist only under `import.meta.env.DEV` and never reach a production
bundle. They exist because the most important moments in this product are the hardest to
look at — the loading screen is over in a second, and the level-up popup sits behind the
login. What you cannot look at, you cannot judge.

| Route | What it is for |
|---|---|
| `/dev` | Loading-screen / intro-sequence harness |
| `/dev/loaders` | Spinner gallery, for picking one |
| `/dev/levels` | **All 25 levels side by side.** Click a card to open the *real* `LevelUpPopup` through the *real* store — the only way to see level 17 without earning 120,000 XP. Also carries a “reset explainer” control, since the don’t-show-again button writes to localStorage. |
| `/dev/motion` | **“Bloom” — a 12.8s title sequence on canvas.** One card becomes 52, which open into a rotating rosette, close into a dealer's fan, and give back the card they started from. Two earlier versions of this screen failed the same way and the lesson is worth keeping: the first animated the product's *vocabulary* (running count, true count, bet ramp) and meant nothing to anyone who did not already know those words; the second drew card **backs** — dark rectangles on a dark ground, monotone no matter how well lit. The colour in a deck is on the front. Faces up on green felt, suits stepping ♠♥♣♦ so red and black alternate around the ring. The model (`services/motion/deck-film.ts`) is a pure function of `(card, t)`, so the piece is seekable — which is what makes the scrubber a review tool rather than a toy. |

| `/dev/split` | **A bot's re-split, replayed on the real seat.** 8♥8♠ vs 6, the first hand catching the 8♦ — the case Darius found on 8 Oct 2026, when the table showed three hands at once. A re-split comes up once in a few hundred live hands, so this is the only way to watch one: two hands slide apart, the 8♦ is dealt, *then* the third hand appears, and each hand is played out before the next gets its card. Same engine (`playBotTurn` + its turn log) and same replay (`split-replay.ts`) as the table. |

**Looking at the free tier locally.** The offline dev server (`npm run dev -- --mode offline`)
unlocks everything, so locks, paywall and the casino trial cannot be seen. In the browser
console: `localStorage.dev_free_tier = '1'` (and `localStorage.bjt_casino_trial = '{"used":0}'`
for the trial, which is otherwise "unknown" without an account), then reload. The switch is read
behind `import.meta.env.DEV` in `entitlement-store.ts`, only where Supabase is not configured,
and can only take Pro away; the string is absent from a production bundle (checked by building).

They are excluded from `i18next/no-literal-string` on purpose: read by whoever is building
the thing, never by a user. Guard new ones with the same ternary as the others — guarding
only the `<Route>` leaves the dynamic import in place and Rollup emits a chunk nothing can
reach.

## Architecture Rules (CRITICAL – enforce on every change)

1. **Engine is PURE TypeScript** – NO React imports in `src/engine/`
2. **Engine classes have NO side effects** – pure functions and classes only
3. **UI state lives in Zustand Stores** (`src/store/`)
4. **React components import ONLY from `store/`**, NEVER directly from `engine/`
5. **Every new file needs a corresponding `.test.ts` / `.test.tsx` file**
6. **All exported functions documented with JSDoc**
7. **No `any` types** – always use explicit types
8. **TDD approach**: Write tests FIRST, then implement
9. **Supabase access ONLY through `src/services/`** – never call Supabase directly from components
10. **Offline-first**: App must work without Supabase connection (localStorage fallback)

## File Structure

```
blackjack-trainer/
├── src/
│   ├── engine/                  # Pure TypeScript – NO React dependencies
│   │   ├── shoe/                # Shoe class, Fisher-Yates, Card types
│   │   │   ├── shoe.ts
│   │   │   ├── shoe.test.ts
│   │   │   └── types.ts
│   │   ├── counting/            # Counting systems, RC, TC, Deviations
│   │   │   ├── counting-system.ts
│   │   │   ├── deviations.ts
│   │   │   ├── counting-system.test.ts
│   │   │   └── types.ts
│   │   ├── strategy/            # Basic Strategy tables, S17/H17
│   │   │   ├── basic-strategy.ts
│   │   │   ├── basic-strategy.test.ts
│   │   │   └── types.ts
│   │   ├── betting/             # Bet Spread, Kelly Criterion
│   │   │   ├── bet-spread.ts
│   │   │   ├── bet-spread.test.ts
│   │   │   └── types.ts
│   │   └── rules/               # Casino rule sets, configuration
│   │       ├── casino-rules.ts
│   │       └── types.ts
│   ├── services/                # External service layer
│   │   ├── supabase/            # Supabase client, queries, auth
│   │   │   ├── client.ts
│   │   │   ├── auth.ts
│   │   │   ├── progress.ts
│   │   │   └── types.ts
│   │   └── storage/             # Abstraction: Supabase + localStorage fallback
│   │       ├── storage-service.ts
│   │       └── storage-service.test.ts
│   ├── store/                   # Zustand Stores
│   │   ├── game-store.ts
│   │   ├── training-store.ts
│   │   ├── auth-store.ts
│   │   └── settings-store.ts
│   ├── components/              # React UI components
│   │   ├── table/               # Card table, dealer, player hand
│   │   ├── cards/               # Card rendering, SVG, animations
│   │   ├── training/            # Training mode UIs
│   │   ├── analytics/           # Statistics, graphs
│   │   ├── auth/                # Login, signup, profile
│   │   └── common/              # Buttons, modals, layout
│   ├── hooks/                   # Custom React Hooks
│   ├── assets/                  # SVG cards, sounds, images
│   ├── styles/                  # Global styles, Tailwind config
│   └── types/                   # Global TypeScript types
├── supabase/
│   ├── migrations/              # Database migrations
│   └── seed.sql                 # Test data
├── docs/                        # Documentation
│   ├── blackjack-trainer-prd.docx
│   └── decisions-log.md
├── CLAUDE.md                    # THIS FILE
├── package.json
├── tsconfig.json
├── vite.config.ts
├── tailwind.config.ts
└── vitest.config.ts
```

## Naming Conventions

| Element | Convention | Example |
|---------|-----------|---------|
| Files | kebab-case | `shoe-engine.ts`, `count-display.tsx` |
| Classes/Interfaces | PascalCase | `ShoeEngine`, `CountingSystem` |
| Functions/Variables | camelCase | `dealCard`, `runningCount` |
| Constants | UPPER_SNAKE_CASE | `MAX_DECKS`, `DEFAULT_PENETRATION` |
| Enum values | PascalCase | `Suit.Hearts`, `Action.Hit` |
| Test files | `[name].test.ts` | `shoe.test.ts` |
| React components | PascalCase file + export | `CardDisplay.tsx` |
| Supabase tables | snake_case | `user_progress`, `session_stats` |
| CSS classes | Tailwind utilities | `bg-green-800`, `text-gold-400` |

## Key Domain Concepts

- **Shoe:** Array with `dealIndex` pointer, NOT `shift()`/`splice()` → O(1) per deal
- **True Count:** `Running Count / remaining decks`
- **Balanced System** (Hi-Lo, Omega II, Zen Count): RC after full deck = 0
- **Unbalanced System** (KO, Red 7): RC after full deck ≠ 0
- **Penetration:** Fraction of shoe dealt before reshuffle (0.65–0.85, default: 0.75)
- **Cut Card:** Checked AFTER a completed round, NOT mid-hand
- **Illustrious 18:** The 18 most important strategy deviations from Basic Strategy
- **Fab 4:** The 4 most important surrender deviations
- **S17:** Dealer stands on Soft 17 | **H17:** Dealer hits on Soft 17
- **Betting Correlation:** How well a counting system predicts favorable betting situations
- **Playing Efficiency:** How well a system predicts correct strategy deviations

## Feature IDs (PRD Reference)

| ID | Feature | Phase | Priority | Status |
|----|---------|-------|----------|--------|
| F-001 | Shoe Engine | Phase 1 | P0 | ✅ Done |
| F-002 | Blackjack Game Rules | Phase 1 | P0 | ✅ Complete |
| F-003 | Counting Engine | Phase 2 | P0 | ✅ Complete |
| F-004 | Basic Strategy Engine | Phase 1 | P0 | ✅ Complete |
| F-005 | Table UI (Casino Session) | Phase 3 | P1 | ✅ Rebuilt (dark-luxury, flow layout + animations) |
| F-006 | Training Modes | Phase 4 | P1 | ✅ Complete (Speed Drill, Flashcards, Bet Spread, Deck Estimation) |
| F-007 | Analytics & Statistics | Phase 5 | P2 | ✅ Complete — 2.0 redesign (dark-luxury; range-aware KPIs incl. training time, accuracy trend, practice heatmap, skill radar, net Casino Session result, weakest hands, insight hook). Pure derivations in `analytics-derive.ts`, hand-authored SVG charts in `AnalyticsCharts.tsx` |
| F-008 | Supabase Auth & Cloud Sync | Phase 3 | P1 | ✅ Complete (login required; sessions/achievements/level/bankroll sync, RLS default-deny; ADR-001) |
| F-010 | Sound Effects | Phase 5 | P2 | ✅ Complete |
| F-011 | Achievements / Levels / Challenges | Phase 5 | P2 | ✅ Complete |
| F-012 | Stripe Subscriptions & Pro Gating | Phase 6 | P1 | ✅ Code complete — Edge Functions + entitlement gating; needs Stripe dashboard wiring (docs/STRIPE-SETUP.md); ADR-002 |

## Known gaps — read before shipping

Live risks that exist right now. Each names who owns it, because "someone should" is how
these survive to production. Items that have been closed are recorded as closed rather than
deleted — the next reader needs to know the difference between "never an issue" and "was an
issue and was dealt with".

0. **The analytics migration is written and tested, not yet pushed** (25 Sep
   2026). Until `supabase db push` runs, every `analytics_track` call answers
   `PGRST202` (function not found) — one console warning per page load,
   nothing a visitor sees, no data. After the push: list the owner in
   `app_admins` (SQL above), open `/account`, follow "Website analytics".
   The retention period is decided (13 months) and migration
   `20261118120000` schedules `analytics_purge` — the job is in place
   (checked 16 Dec 2026, see *Retention* above). The consent question for EU visitors (a
   stored random id under a strict ePrivacy reading) was closed on 18 Nov 2026 by
   the accept/decline bar (`CookieBanner`, `consent-choice.ts`); the privacy
   policy discloses it, and `analyticsAllowed()` is where a banner's answer
   would go. Owner: Darius.

1. **A failed checkout now leaves a row (migration applied, see below), and
   only if someone looks** (18 Nov 2026). It is not a webhook, so nothing in
   Stripe notices, and the failures that matter here (a blocked preflight, a
   dead network, Supabase unreachable) never reach a server on their own.

   What exists: `logFailure` hands the cause to `services/failure-report.ts`
   for seven places — `checkout`, `checkout-landing`, `billing-portal`,
   `data-export`, `data-reset`, `profile-avatar`, `profile-name` (not `auth`: a
   wrong password is not a failure of ours). One row goes to
   `report_client_failure`: place, `Error.name: message` with e-mail addresses
   and tokens scrubbed, the pathname, the build, the user from the JWT. No
   stack. A report that cannot be sent waits in `sessionStorage`
   (`bjt_pending_failures`, ten at most) and goes out before the next report
   or on the next app start in that tab. The operator reads the latest 50
   under "Failures" at `/admin/analytics`; rows are purged after 90 days.

   What still does not exist, and should not be read into it:
   - **A failure on a device that never comes back is never reported.** The
     queue is per tab and dies with it. Offline at the till and gone for good
     is still invisible.
   - **A mail goes out, at most once an hour** (since 8 Dec 2026, verified
     live with a test row). Database Webhook (Integrations → Database
     Webhooks, `failure-alert`, INSERT on `client_failures`, header "Add
     secret key") → Edge Function `failure-alert` → Resend → the address in
     the secret `FAILURE_ALERT_TO` (the owner's phone; customer and
     withdrawal mail still go to info@impact-consult.ch). Throttle:
     `claim_failure_alert` (migration `20261204120000`); a mail that fails
     hands the hour back. The webhook runs after the insert via pg_net, so a
     broken alert never loses the row or slows the app — it only loses the
     mail.
   - **The migration `20261118120000_client_failures.sql` is applied.** The
     failure-alert check of 8 Dec 2026 wrote a test row into the live
     `client_failures` table, which only exists through it. Its pg_cron jobs
     are scheduled too (`analytics-purge`, `client-failures-purge`, seen in
     `cron.job` on 16 Dec 2026).
   - Scrubbing is pattern-based (e-mail, JWT, `token=` parameters, prefixed
     keys). A secret in a shape nobody anticipated would be stored; the table
     is closed to every client role for that reason.
   - The flood guard is global (30 rows a minute). Someone with the anon key
     can fill that minute and crowd out genuine reports while they keep it up.

   What changed on 19 Aug 2026 is the half that was actively working against
   us: the paywall no longer answers with the thrown message. See *The error a
   customer reads is written for them* below. The reporting channel is the
   customer, and it is now open rather than blocked — but it is a person
   choosing to write in, not a signal, and it should not be mistaken for one.

2. **The business side is unproven.** Zero subscribers. The purchase path was
   exercised once, by hand, on 18 Aug 2026 — that is one data point, not a
   track record. Also untested: what a non-Swiss address does to the VAT line,
   which needs a deliberate test-mode run rather than a real address typed into
   a live checkout.

3. **Signature verification is still untested.** Everything else on the payment
   path now has a test — the write check, the Stripe-mode check, the price
   validation, the customer rules, the webhook's routing and ledger, and as of
   19 Aug the CORS allowlist. What remains is `constructEventAsync`, which is
   the Stripe SDK: testing around it means manufacturing a valid signature,
   which is its own risk and proves less than it looks. Left deliberately.

### Closed

- **Dokploy auto-deploy had silently stopped — fixed** (2 Dec 2026). The repository
  was renamed (`Blackjack-Card-Counting-Experiment` → `choiceisachoice/Blackjack-Trainer`)
  and Dokploy kept the old name under Provider → Repository. Every push reached
  Dokploy (GitHub App → Recent Deliveries: all green) and was answered
  `{"message":"No apps to deploy"}`, because the payload's repository name no
  longer matched. A manual Deploy still worked — GitHub redirects the old name
  on clone — which is why nobody noticed. Fixed by selecting `Blackjack-Trainer`
  in Dokploy; verified with the next push (live 75 s later). **After every push,
  check the live page changed** (`Last-Modified`, or the hashed `/assets/index-*.js`
  in the HTML), not only that CI is green. If it did not: open the push in
  Recent Deliveries and read the response body.

- **Abuse guards on the paid functions** (2 Dec 2026). Per-account rate limits
  (`_shared/rate-limit.ts`, migration `20261203120000`: checkout 10/10 min,
  portal 20/10 min, get-subscription 60/10 min, withdraw 5/h; fail open) —
  Stripe's API limit is shared by the whole account, Resend's free tier is 100
  mails a day. 64 kB caps on the four client-written jsonb columns (migration
  `20261202120000`; largest real row was 1.2 kB). The CSP's `connect-src` names
  this project's Supabase host only — **moving to another Supabase project means
  changing it in the Caddyfile in the same deploy**, or sign-in is blocked in the
  browser with nothing in any log.

- **Slow-network load measured, deliberately unchanged** (2 Dec 2026). Emulated
  slow 4G + 4× CPU: the landing is readable at ~2.5 s (local) / ~3.5 s (live) and
  does not shift. Putting the stylesheet first changed nothing; dropping the
  modulepreload links painted ~0.1 s sooner but made the app interactive ~0.9 s
  later (median of 6) — so they stay. The remaining lever is the 190 kB (gzip)
  entry chunk.

- **A bot's temperament is no longer an "anomaly"** (22 Nov 2026). The session summary showed
  "⚠ Anomalies detected during the session: 3" after nearly every table with other players at
  it. `SessionRecorder` flags a bot that departs from basic strategy — a self-check from when
  every bot played by the book. Since the table seats temperaments (timid, gambler, never-bust,
  `bot-player.ts`), their mistakes are the design, and each one was counted. Found while looking
  at the free trial's end screen, where every new account would have met it. The engine now
  tells the recorder whether the bot is a by-the-book one (`playsByTheBook`); the check itself
  is unchanged for those. Not examined: a by-the-book bot that cannot double for lack of
  bankroll hits instead and may still be flagged.

- **The repository's Caddyfile is running** (8 Oct 2026). `nixpacks.toml`
  points the start command at `./Caddyfile` — the Nixpacks template with three
  lines changed — which serves the prerendered pages
  (`try_files {path} {path}/index.html /shell.html`) and sets
  `Cache-Control: immutable` on `/assets`. Verified from outside after the
  deploy of `287b1aa`: `/learn` answers with its own `<h1>` (the prerendered
  page, not the shell), and a hashed file under `/assets` carries
  `cache-control: public, max-age=31536000, immutable`. Rollback is still
  deleting `nixpacks.toml`.

  **Since 13 Nov 2026 a push to `main` deploys** — autodeploy was switched on in Dokploy —
  so the paragraph below is history. Still check the live HTML after a push, not the repository.

  Worth knowing from the same day: **a push to `main` does not deploy.** The
  live site served a build from 25 Sep until the deploy was started by hand in
  Dokploy, so every commit in between had been sitting unseen. After pushing,
  deploy in Dokploy (or switch its autodeploy on) and check the live HTML, not
  the repository.

- **Progress reaches the cloud again, and can no longer go backwards**
  (14 Sep 2026). Level, XP, the simulation counters and the paid curriculum
  stages had not been written to `profiles` since 1 Aug — the day migration
  `20260724120000` went live. That migration removed the client's INSERT
  policy on purpose (a client may read and update its own row, never create
  one), and the progress sync wrote the row with an **upsert**. Postgres
  checks the INSERT policy for `INSERT … ON CONFLICT DO UPDATE` before it
  looks at the conflict, so every write answered 403. The sign-in merge logged
  "profile sync on sign-in failed" to a console nobody reads and carried on;
  the push after each XP award is fire-and-forget and said nothing. The row
  sat at `level_xp = 0` while the real number lived in one browser's
  localStorage, and the first sign-out took it — level 3 became level 1,
  the second time this product has lost a level that way.

  Found by reading the network panel, not the code: the request
  `POST /rest/v1/profiles?on_conflict=id` at 403, one line above the sessions
  and achievements at 200. Their tables have a `for all` policy, so they never
  noticed.

  Two fixes, independent of each other. The sync writes with `update` plus
  the `.select('id')` row check, which the existing policy allows. And
  migration `20260914120000` adds `protect_progress_columns`: for a client
  write, `level_xp`, `sim_count` and `sim_best_edge` keep the greater value
  and `onboarding_seen` stays dismissed — so a device with an empty local copy
  can never write a small number over the cloud's, whatever the client does.
  `service_role` bypasses it for deliberate corrections.

  The lesson worth more than the fix: **a policy change needs the app's
  writes listed against it.** The July migration verified that nothing
  deletes a profile and did not ask what *creates* one — and an upsert is a
  create until the database decides otherwise. The suite could not catch it:
  the sync's tests ran with Supabase unconfigured and asserted only that the
  functions did not throw. They now mock the client and pin `update` over
  `upsert` by name.

- **The light theme is no longer a second-class rendering** (26 Aug 2026).
  Measured screen by screen in a browser rather than judged by eye, which
  mattered: the failures were not scattered mistakes but six assumptions, each
  made in one place and inherited everywhere.

  A colour that works on near-black does not work on white — the semantic
  green measured **1.86:1**, the top of the level ladder **1.05:1**, and the
  achievement metals **1.24:1**, all of them carrying meaning. Alpha does not
  blend symmetrically, so one dim-text ramp cannot serve both themes; it now
  has a floor per theme, and the dark one was quietly failing too. Gold does
  two jobs — accent type and button fill — that pull in opposite directions on
  a light ground, so the ink on gold became its own static token, which is also
  the correction of a change made earlier the same day in the wrong direction.
  Three cards carried a warm lift that is a gold glow over black and half-black
  over white. And two bars — the landing header, the credibility strip — were
  pinned near-black under theme-following text.

  Two rules came out of it worth keeping, and they outlived the theme that
  produced them. **The ink belongs to the fill, not to the theme** — the
  strategy chart's five action colours and every gold surface say so by name
  now, via `--color-on-gold`. And **measure, do not look**: white on the chart's
  yellow read 1.92:1 and the dim-text ramp 3.49:1, both of them in the dark
  theme, both invisible to the eye that had signed them off.

  **The light theme itself was then removed** (26 Aug 2026, same day). Dark
  luxury is the product's identity, the felt is green and the cards lie on
  black; two half-committed looks are weaker than one. Removed rather than
  hidden, so nothing unreachable is left behind — one commit, and `git revert`
  brings all of it back if that judgement changes.

- **A sign-out no longer costs progress** (26 Aug 2026). Two things lived only
  in `localStorage`, under `bjt_*` keys that the sign-out wipe clears as a
  security boundary — and unlike everything else it clears, they did not come
  back from the cloud.

  The **Casino Session Tracker** is a log of real-money bankroll figures, and
  signing out deleted it silently and for good. No fifth table was needed:
  `training_sessions.details` is jsonb, so the opening and closing bankroll and
  the table config now ride along in the session record and the tracker is
  rebuilt on sign-in. Sessions recorded before those fields existed are skipped
  rather than filled with zeros — a money chart with an invented starting
  balance looks exactly as authoritative as a real one.

  The **claimed-stage list** is the only thing between a finished curriculum
  stage and being paid for it twice. It was wiped the same way while the
  session history it is derived from came back, so every finished stage looked
  unpaid and paid again; level XP reconciles by `max`, so the inflated total
  then won the merge. Signing out was worth free XP, repeatedly. It travels in
  `profiles.settings` now — a jsonb column the schema already had — and merges
  as a union.

- **A session with no hands is no longer a session** (26 Aug 2026). Opening the
  casino table and leaving wrote a full record: 60 XP, a zero-hand row in the
  analytics and the tracker, and one third of the final curriculum stage, which
  asks for three casino sessions at `minAccuracy: 0`. Three open-and-close trips
  finished the last stage of the training plan without a card being dealt. The
  drill modes have had the equivalent threshold from the start; the casino path
  never grew one.

  Related, from the same sweep: only the **first** drill of a mode visit was
  ever recorded. The double-save guard was re-armed on a bfcache restore and
  nowhere else, and every summary screen offers "play again", which restarts
  the mode without unmounting it. The second round ran, ended, met a closed
  guard and vanished — no row, no XP, no error.

- **The error a customer reads is written for them** (19 Aug 2026). Four screens
  did `setError(e instanceof Error ? e.message : t(…))`, which puts whatever was
  thrown in front of a person. From `supabase-js` that is "Edge Function
  returned a non-2xx status code" — English, on a German paywall, at the moment
  someone had decided to pay. The translated fallback sitting right beside it
  only ran when the thrown thing was *not* an `Error`, which is almost never, so
  in practice it never ran at all.

  This was a **fifth class** of untranslated English, distinct from the three
  found during the i18n work and from the constants and JSX expressions: text
  that reaches the screen through `Error.message`, where no lint rule can see
  it. Worth remembering when the next one is hunted.

  The two halves are now split — `services/failure-log.ts` takes the cause to
  the console, and the component owns a translated sentence that never depends
  on what was thrown. `logFailure` returns `void` deliberately, so it cannot be
  put back into state. Checkout and portal failures name the contact address,
  because on those paths the customer writing in is the only report there will
  be; the data-reset failure does not, and instead says the thing the reader
  actually needs after confirming a destructive action — that nothing was
  deleted.

  Three existing tests asserted the old behaviour and had to be turned around,
  which is the useful part of the record: the defect was covered, and the
  coverage was pointed the wrong way.

- **The payment path is watched** (19 Aug 2026). Read in the dashboard rather
  than assumed, which mattered: **"Webhook errors" → e-mail was already on**, by
  Stripe's own default. Clicking it would have switched the alerting *off* and
  reported it as done. Everything that fails on the webhook path ends as a
  non-2xx, Stripe records a failed delivery, and the account owner is mailed.
  Also on by default: API integration errors, and changes to API keys.

  One row was genuinely off and is now on: **"Fehler bei der Generierung eines
  Webhook-Ereignisses"** — Stripe failing to *create* an event at all. That is
  the failure the rest is blind to by construction: no event means no delivery,
  no delivery means no failed delivery, and the webhook alert stays quiet while
  somebody has paid and no entitlement was written. Verified after a reload, not
  from the click.

  Worth knowing for the next reader: the livemode guard answers **202** on
  purpose, so a rejected test-mode event is not an error and correctly raises
  nothing. The alerting and the code agree on what counts as a problem.

- **The CORS allowlist has tests** (19 Aug 2026). It is a security boundary, not
  plumbing — echoing back whatever `Origin` arrives is
  `Access-Control-Allow-Origin: *` with extra steps, which would let any site on
  the internet start a checkout in a signed-in user's name. It was the last
  guard on the money path with no test, because `cors.ts` reads `Deno.env` at
  module load and is unreachable from the test run.

  The deciding moved to `_shared/origins.ts`, pure and covered: the apex/`www`
  pairing in both directions, trailing-slash handling on `APP_URL` and on the
  extra origins (a single stray slash produces an entry that looks right in the
  dashboard and matches nothing), lookalike hosts, and the scheme counting as
  part of the identity. All seventeen passed first run — the behaviour was
  already right, it just could not be shown.

- **The Dockerfile deployment is gone from the repo** (19 Aug 2026). `Dockerfile`,
  `nginx.conf` and `.dockerignore` described a way of shipping this app that has
  not been used since S54, when the switch away from Nixpacks was attempted for
  security headers and abandoned — Dokploy does not pass build arguments to
  Dockerfile builds, and the Dockerfile depended on exactly that
  (`ARG VITE_SUPABASE_URL`). Three files describing a deployment that does not
  exist, and the only thing referencing them was this list. Build verified clean
  after deletion.

- **Stripe will not file the VAT returns, and that is a decision** (19 Aug 2026).
  The Swiss registration sits at "action required" and stays there. That status
  concerns **collect-and-remit** — Stripe preparing and submitting returns as a
  paid add-on — not calculation, which was verified working on a live checkout
  (VAT 5.17 CHF stated separately on a 69.00 total). The GmbH files its own
  returns, so the service would duplicate an existing process.

  Recorded so nobody re-opens it as a defect. If the standing warning ever
  becomes annoying, the button next to it — "I file my own returns" — clears the
  status without committing to anything; it tells Stripe who files, it does not
  file.

- **`STRIPE_TAX_RATE_CH` is deleted** (19 Aug 2026). Left over from the
  fixed-rate approach `create-checkout-session` argues against; read by no code.
  Verified absent from `supabase secrets list`.

- **No open advisories in any dependency** (18 Aug 2026). `npm audit --omit=dev`
  had three high-severity findings: `react-router` / `react-router-dom`
  (RSC-mode CSRF bypass) and `ws` (uninitialised memory disclosure, plus a
  fragment-based DoS). All fixed by patch bumps with no API change —
  react-router 7.18.1 → 7.18.2, ws 8.19.0 → 8.21.3. `npm audit` reports zero
  across production *and* dev.

  Neither advisory obviously applied to this app, and that is exactly why they
  were patched rather than reasoned about: "probably does not apply" is only
  worth something if somebody writes down why, and a patch bump costs less than
  being right. Verified beyond the suite, because react-router is the routing
  core: client-side navigation `/` → `/login` → back, no crash, lazy chunk
  loads.

  Again on 31 Dec 2026: `ws` 8.23.1 → 8.23.4 (four denial-of-service
  advisories; only Node uses it, a browser brings its own WebSocket) and three
  development packages, lockfile only. `npm audit` reports zero.

- **The purchase path was exercised end to end** (18 Aug 2026). Until then no
  `POST /v1/checkout/sessions` existed in the API log at all: the paywall was
  live and its purchase path had never been run in the configuration that
  actually ships — the same shape as the Origin Voice incident, where the only
  green test covered a different path than the one production used.

  Signed in, clicked Go Pro, chose yearly. Stripe's hosted checkout loaded on a
  `cs_live_` session showing 69.00 CHF, of which **VAT 5.17 CHF stated
  separately**, total due 69.00 CHF — exactly 8.1% inclusive. Session creation,
  automatic tax, and every claim the paywall and the Terms make about the price
  hold at the till. Nothing was paid.

- **The webhook's routing and its ledger have tests** (18 Aug 2026). The part
  with a history: the ledger row used to be written up front and left there,
  which turned Stripe's at-least-once delivery into at-most-once — a handler
  that threw returned 500, Stripe retried, the retry hit the unique key,
  answered "Already processed", and the event was gone. That fix was correct and
  had no test, which is how such a thing comes back. Routing and claim/release
  now live in `_shared/webhook-dispatch.ts` with everything injected, so a test
  needs no Stripe, no database and no Deno. `index.ts` is the wiring only.

- **A missing customer id no longer sells a second subscription** (18 Aug 2026).
  The refusal to sell to someone already paying consulted only the id stored on
  the profile, so a missing one skipped the check entirely — a fresh Stripe
  customer was created and the same person could be billed twice on one card.
  Checkout now asks Stripe: every customer under the user's email is checked for
  a live subscription, and one of them is **adopted** rather than another being
  added to the pile. Adopting matters as much as refusing — the customer portal
  needs that id, so refusing alone would leave someone billed with no way to
  cancel. Email is a weak identity in Stripe, but it is the only link that
  survives a Supabase user being replaced, and reusing a customer costs far less
  than billing twice.

- **The unchecked writes on the payment path are checked** (18 Aug 2026). Three
  instances of one defect: `supabase-js` neither throws nor reports a write that
  matched nothing, and only one of the three call sites remembered that. The
  Stripe customer id was written fire-and-forget, so a lost write left a paying
  customer **unable to reach the portal to cancel** — and disarmed the
  double-charge guard and the `past_due` downgrade along with it. The downgrade
  itself checked only `error`, so someone who stopped paying kept Pro while
  Stripe was told 200.

  The rule is now a named function, `_shared/db.ts` → `requireWrite`, used at all
  three sites. Checkout refuses the sale if the customer id did not land, before
  a Checkout Session exists and before anyone is charged.

- **The Edge Functions have tests** (18 Aug 2026). Deno is not installed here and
  a second test runtime is one nobody remembers to run, so the parts that carry a
  *rule* rather than plumbing moved into pure modules under
  `supabase/functions/_shared/` — the write check, the Stripe-mode check, and the
  price validation — and are covered by the ordinary `npm run test:run`. The
  remaining `index.ts` files are thin I/O around them. Not full coverage of the
  functions, and the audit still says so; but every guard on the money path now
  has a test that fails if it is removed.

- **The prices shown are the prices charged** (18 Aug 2026). `PLAN_OPTIONS` held
  CHF 8.90 / 69 as literals kept in step with Stripe by a comment; on 10 Aug the
  prices were re-cut for Swiss VAT and the page advertised 8.90 while the
  configured price billed 7.90. Amounts now come from Stripe at runtime via
  `get-plan-prices`. Verified live on `black-jack-training.com` in both plans and
  both languages, and against the deployed function directly
  (`{"monthly":890,"yearly":6900}`). The two superseded prices and the stray
  "Pro-Zugang" product are archived.
- **Sandbox events can no longer write production entitlements** (18 Aug 2026).
  The ledger's earliest rows are dated 13 July, a month before the live cutover:
  test-mode events that verified against the then-current secret and granted
  real Pro from a test card. The webhook now compares `event.livemode` against
  the mode implied by `STRIPE_SECRET_KEY` and answers 202 to anything from the
  other world. That the key is a live one is established by it successfully
  retrieving live prices, so the guard points the right way.
  The ledger's 4-created-vs-2-deleted gap was the July test subscriptions;
  Stripe's live subscription list is empty.
- **The entitlement audit is resolved, and the payment path works end to end**
  (17 Aug 2026). The audit query below returned zero rows, which looked wrong: a real
  monthly Pro subscription had been bought on the live site and refunded, and the
  webhook writes Stripe's status verbatim — `canceled`, never `free`.

  ```sql
  select id, subscription_status, stripe_customer_id, current_period_end
  from public.profiles where subscription_status <> 'free';
  ```

  The `stripe_events` ledger settled it, because it survives what the profile row does
  not. Both halves of the transaction reached this database and both returned `200`:
  `checkout.session.completed` at `18:55:32.724138+00`, `customer.subscription.deleted`
  at `20:37:13.701964+00` — matching Stripe's own delivery log to the second once CEST
  is converted. So `canceled` *was* written.

  It reads `free` now because the row was re-created. `protect_entitlement_columns` is
  the only writer of `free` anywhere in the system, and only on `INSERT` by a caller
  that is not `service_role` — a deleted account signing up again. Confirmed:
  `select … from public.profiles where stripe_customer_id is not null` returns zero
  rows, so no profile carries a customer id at all. Nothing was granted outside the
  webhook, and there is nothing to revoke.

  The trigger erasing the trail is the correct trade: it is the same rule that stops a
  client granting itself Pro. The ledger is where payment history is meant to be read.

- **Stripe is live** (Aug 2026). Live keys are set at deployment on the real domain,
  never on localhost and never in the repo. Proven by use, not by configuration: a real
  monthly Pro subscription was bought on the live site and refunded again.
- **The entitlement migration is deployed** (1 Aug 2026). `pg_policies` on
  `public.profiles` returns exactly `profiles: read own` (SELECT) and `profiles: update own`
  (UPDATE) — no ALL, no INSERT, no DELETE — and `protect_entitlement_columns` reads
  `BEFORE INSERT OR UPDATE`. Verified against the running database, not inferred from a
  successful push.
- **Inter is self-hosted.** The `fonts.googleapis.com` `@import` is gone; one 48kB latin
  variable file (400–800) in `public/fonts`, preloaded, OFL beside it. Verified in a
  browser: zero requests to Google. That closes the GDPR/DSG exposure and removes a
  render-blocking third-party request from in front of the loading screen.

The payment path was re-audited on 18 Aug 2026 —
[docs/PAYMENT-PATH-AUDIT-2026-08-18.md](./PAYMENT-PATH-AUDIT-2026-08-18.md) lists what was
checked and found sound as well as what was not, so a later reader can tell "never examined"
from "examined and fine".

A full audit of the app along four axes — visual, comprehensibility, feedback, animation —
lives in `docs/AUDIT-2026-07-31.md`, with each item's verdict and what was deliberately
*not* changed.

## Implementation Workflow (for every feature)

1. Read feature spec in PRD (check Feature-ID)
2. Understand acceptance criteria
3. Define types (`types.ts`)
4. Write tests FIRST (TDD) → `npm run test`
5. Implement until all tests pass
6. Add JSDoc comments to all exports
7. Run `npm run lint` and `npx tsc --noEmit`
8. Update Feature status in this file (🔲 → ✅)
9. **When in doubt: ASK instead of guessing**

## Counting Systems Quick-Reference

```typescript
// Hi-Lo (balanced, Level 1) – Betting Correlation: 0.97
{ "2": 1, "3": 1, "4": 1, "5": 1, "6": 1, "7": 0, "8": 0, "9": 0, "10": -1, "J": -1, "Q": -1, "K": -1, "A": -1 }

// KO (unbalanced, Level 1) – NO True Count needed, IRC = -4 × (decks - 1)
{ "2": 1, "3": 1, "4": 1, "5": 1, "6": 1, "7": 1, "8": 0, "9": 0, "10": -1, "J": -1, "Q": -1, "K": -1, "A": -1 }

// Omega II (balanced, Level 2)
{ "2": 1, "3": 1, "4": 2, "5": 2, "6": 2, "7": 1, "8": 0, "9": -1, "10": -2, "J": -2, "Q": -2, "K": -2, "A": 0 }

// Zen Count (balanced, Level 2)
{ "2": 1, "3": 1, "4": 2, "5": 2, "6": 2, "7": 1, "8": 0, "9": 0, "10": -2, "J": -2, "Q": -2, "K": -2, "A": -1 }

// Wong Halves (balanced, Level 3) – uses fractions!
{ "2": 0.5, "3": 1, "4": 1, "5": 1.5, "6": 1, "7": 0.5, "8": 0, "9": -0.5, "10": -1, "J": -1, "Q": -1, "K": -1, "A": -1 }

// Red 7 (unbalanced, Level 1) – card COLOR matters for 7s!
// Red 7 = +1, Black 7 = 0, all other values same as Hi-Lo
```

## Supabase Schema (planned)

```sql
-- Core tables
users (managed by Supabase Auth)
user_profiles (id, username, created_at, preferred_system, settings_json)
session_stats (id, user_id, started_at, ended_at, mode, system, hands_played, accuracy, ...)
counting_errors (id, session_id, card, expected_count, user_count, timestamp)
training_progress (id, user_id, mode, level, best_score, total_practice_time)
```

## UI Theme Constants

```typescript
// Casino-realistic color palette
const THEME = {
  felt: '#1a6b3c',           // Green felt table
  feltDark: '#0d4f2b',       // Darker felt for borders
  wood: '#5c3a1e',           // Table rim
  gold: '#d4a847',           // Accents, chip highlights
  chipRed: '#c41e3a',        // Red chips
  chipBlue: '#1e3a8a',       // Blue chips
  chipGreen: '#15803d',      // Green chips
  chipBlack: '#1c1917',      // Black chips
  cardBack: '#1e3a8a',       // Card back color
  background: '#0a0a0a',     // Page background
  textPrimary: '#f5f5f5',    // Primary text on dark bg
  textSecondary: '#a3a3a3',  // Secondary text
  success: '#22c55e',        // Correct action
  error: '#ef4444',          // Wrong action
  warning: '#f59e0b',        // Warning/attention
};
```
