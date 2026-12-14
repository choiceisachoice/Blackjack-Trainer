import { LEGAL_META as M } from './legal-meta'
import type { LegalDoc } from './legal-types'

/**
 * Privacy Policy — describes what this app actually does with data, drawn from
 * the real schema (profiles, training_sessions, user_achievements,
 * bankroll_sessions, contract_withdrawals) and the real processors (Supabase,
 * Stripe, Cloudflare, Resend). Nothing here
 * is boilerplate that the code doesn't back up.
 *
 * This is a solid, specific draft. Because the service takes payments and holds
 * personal data, have it reviewed by a lawyer before launch — the review will
 * be quick precisely because this reflects the true data flows.
 */
export const PRIVACY_DOC: LegalDoc = {
  title: 'Privacy Policy',
  intro: `How ${M.productName} collects, uses and protects your data — in plain language. Last updated ${M.lastUpdated}.`,
  sections: [
    {
      heading: '1. Who is responsible',
      blocks: [
        `${M.productName} is operated by ${M.operator}, based in ${M.operatorLocation} (the "operator", "we", "us"). We are the controller of the personal data described here.`,
        `For any privacy question or to exercise your rights, contact us at ${M.contactEmail}.`,
      ],
    },
    {
      heading: '2. The data we collect, and why',
      blocks: [
        'We only collect what the app needs to work. Specifically:',
        {
          list: [
            'Account: your email address and a password. The password is stored only as a secure hash by our authentication provider — we never see or store it in readable form. Email is used to sign you in, secure your account, and send account and payment-related messages.',
            'Profile & progress: a display name, your level and XP, streaks, unlocked achievements, chosen counting system, and app preferences (theme, sound, dealing speed). This runs the product and syncs your progress across your devices.',
            'Training records: each practice session you complete — the mode, your accuracy, duration, number of hands and similar figures. This powers your analytics and progress.',
            'Bankroll log (optional): if you use the real casino log, we store exactly what you enter — a date, hours played, a casino name you type in, and the money amounts you record (profit or loss, and your bankroll). You choose whether to use this feature at all, and you can edit or delete these entries.',
            'Payment: if you subscribe to Pro, payment is handled by Stripe. We share your email and an internal account identifier with Stripe and receive back your subscription status. We never receive or store your full card number.',
            'Local device storage: your preferences and an offline copy of your progress are kept in your browser (localStorage), and so is your sign-in session, which keeps you signed in; we set no cookies for this. We do not use advertising or cross-site tracking cookies.',
            'Bot check: when you sign in, register or request a password reset, Cloudflare Turnstile checks that a person — not a script — is submitting the form. For that check Cloudflare processes your IP address and technical characteristics of your browser under its own privacy policy. We receive only a pass-or-fail token and never see those details.',
            'Practice reminders (optional): if you switch them on, we store the date, the language you chose them in and when the last reminder was sent, and send you an e-mail after 5 days without practice and a second one after 14 days, then none until you practice again. For this we look at the date of your last practice session. We only do this with your consent; you can withdraw it at any time in your account or with the link in every reminder, and the record is then deleted.',
            'Videos: some pages show a video from our YouTube channel. Until you press play, only a still image from our own server is shown and nothing is sent to YouTube. When you press play, your browser loads the player from YouTube (Google) in its privacy-enhanced mode (youtube-nocookie.com). YouTube then receives your IP address and technical characteristics of your browser and processes them under Google’s privacy policy, also in the USA, and may store data in your browser. If you do not want that, do not start the video.',
            'Visit statistics: to know how many people visit, which pages they read and how long they stay, we record each page view in our own database — the page path, the time, the site that linked to us (its domain only), whether the device is a phone, tablet or desktop, and a random visitor identifier stored in your browser. That identifier is a random number; it is not derived from you or your device, it is not shared with anyone, and signing out replaces it. We do not store your IP address or your browser’s identification string. If you are signed in, a visit is linked to your account. With the same identifier we also record which steps of signing up and upgrading were reached — that the sign-up form or the upgrade offer was shown, that an account was created, that a first training session was completed and that a checkout was started — as the name of the step and the time only, with no further detail. Browsers that send the Global Privacy Control or Do Not Track signal are not counted at all. These statistics are kept for 13 months. We only do this if you agree: on your first visit a bar at the bottom of the page asks whether you accept cookies, and until you choose "Accept" nothing is recorded and no ID is stored. (Strictly it is an entry in the local storage of your browser rather than a cookie; we use the familiar word because it does the same job and falls under the same rules.) "Decline" removes an ID stored earlier. You can change your answer at any time under "Cookie settings" at the foot of every public page. A browser that sends Global Privacy Control or Do Not Track is treated as a "no" without being asked.',
            'Error reports: when a purchase or an account action (opening the billing portal, exporting or resetting your data, changing your name or picture) fails for a technical reason, we record the error message, the page you were on, the time, the version of the app and — if you were signed in — the link to your account, so that we can find and fix the fault. Anything in the message that looks like an e-mail address or an access token is removed before it is sent. These reports are kept for 90 days.',
            'Withdrawal from a contract: if you use the “Withdraw from contract” function in your account (or withdraw by e-mail), we store your name, your e-mail address, the contract (the subscription reference, the plan and its start date), the date and time we received your withdrawal, the country of your billing address if Stripe holds one, the amount paid and the refund we calculate, and whether our confirmation e-mail was sent. We need this to process your withdrawal and to be able to prove its receipt and handling. These records are kept for 3 years after receipt, also if you delete your account earlier, and then deleted.',
          ],
        },
      ],
    },
    {
      heading: '3. What we do not do',
      blocks: [
        'We do not sell your data. We do not use advertising networks, and we do not run third-party analytics or tracking that profiles you across the web. The visit statistics described above are collected by us alone, stay in our own database and are not combined with data from any other site.',
      ],
    },
    {
      heading: '4. Who processes data on our behalf',
      blocks: [
        'We use a small number of service providers that process data only on our instructions:',
        {
          list: [
            'Supabase — hosts our database, handles authentication, and runs our server-side functions.',
            'Stripe — processes subscription payments as an independent payment processor. Stripe handles your card details under its own privacy policy.',
            'Cloudflare — runs the bot check (Turnstile) on the sign-in, registration and password-reset forms.',
            'Resend (Resend, Inc., USA) — sends our e-mails, such as the confirmation of receipt of a withdrawal and the practice reminders you switched on, from its EU sending region. Where data is transferred to the USA, the transfer relies on the EU-U.S. Data Privacy Framework or on standard contractual clauses.',
          ],
        },
      ],
    },
    {
      heading: '5. Where your data is stored',
      blocks: [
        `Your account and training data are stored by Supabase in the ${M.hostingRegion} region. Where data is processed outside your own country, that transfer relies on the safeguards those providers offer (such as standard contractual clauses).`,
      ],
    },
    {
      heading: '6. How long we keep it',
      blocks: [
        'We keep your data for as long as your account exists. When you delete your account, the personal data linked to it is removed and any visit statistics are unlinked from it. Signing out clears the offline copy stored in your browser. Visit statistics are kept for 13 months and error reports for 90 days; both are deleted by a weekly job, so an entry can remain for up to a week beyond its period.',
        'Records of a withdrawal from a contract are kept for 3 years after receipt as proof, also if you delete your account earlier, and are then deleted.',
      ],
    },
    {
      heading: '7. How we protect it',
      blocks: [
        'Data is encrypted in transit (HTTPS). Access is restricted per user by database row-level security, so no account can read another account’s data. Passwords are hashed by our authentication provider.',
      ],
    },
    {
      heading: '8. Your rights',
      blocks: [
        'You can ask us to give you a copy of your data, correct it, delete it, export it, or restrict or object to certain processing, and you can withdraw consent at any time. Under the Swiss Federal Act on Data Protection (revDSG) and, for visitors in the EU/EEA, the GDPR, these rights apply to you.',
        `To exercise any of them, email ${M.contactEmail}. You also have the right to complain to your data protection authority.`,
      ],
    },
    {
      heading: '9. Children',
      blocks: [
        `${M.productName} is not intended for anyone under ${M.minimumAge}, and we do not knowingly collect data from them.`,
      ],
    },
    {
      heading: '10. Changes to this policy',
      blocks: [
        'If we change how we handle data, we will update this page and its "last updated" date. Significant changes will be highlighted where appropriate.',
      ],
    },
    {
      heading: '11. Contact',
      blocks: [
        `Questions about this policy or your data: ${M.contactEmail}.`,
      ],
    },
  ],
}
