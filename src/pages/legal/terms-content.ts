import { LEGAL_META as M } from './legal-meta'
import { CH_VAT_PERCENT } from '../../services/pro-features'
import type { LegalDoc } from './legal-types'

/**
 * Terms of Use. Written for what this product actually is — a simulated
 * training tool that takes a subscription — not a generic template. The
 * gambling framing matters: the app teaches card counting but offers no
 * real-money play, and the terms need to say so plainly to protect both sides.
 *
 * A solid draft; have a lawyer review it before launch, especially the
 * liability, refund and subscription clauses, which vary by jurisdiction.
 */
export const TERMS_DOC: LegalDoc = {
  title: 'Terms of Use',
  intro: `The rules for using ${M.productName}. Last updated ${M.lastUpdated}.`,
  sections: [
    {
      heading: '1. Agreement',
      blocks: [
        `By creating an account or using ${M.productName} (the "Service"), you agree to these Terms. If you do not agree, please do not use the Service.`,
        `The Service is operated by ${M.operator}, based in ${M.operatorLocation}.`,
      ],
    },
    {
      heading: '2. What the Service is — and what it is not',
      blocks: [
        'The Service is an educational training tool for learning blackjack basic strategy and card counting. All play is simulated.',
        'It is not gambling. It does not offer real-money betting, does not let you wager or win money, and is not a casino or a gambling service. No outcome in the Service has any monetary value.',
      ],
    },
    {
      heading: '3. Eligibility',
      blocks: [
        `You must be at least ${M.minimumAge} years old and able to enter into a binding agreement to use the Service.`,
      ],
    },
    {
      heading: '4. Your account',
      blocks: [
        'Keep your login details confidential and provide accurate information. You are responsible for activity under your account. Tell us promptly if you believe it has been accessed without your permission.',
      ],
    },
    {
      heading: '5. Acceptable use',
      blocks: [
        'The Service is for your personal, lawful use. You agree not to:',
        {
          list: [
            'resell, sublicense or commercially exploit the Service or its content;',
            'copy, scrape, reverse-engineer or attempt to extract the source or underlying data, except where the law expressly allows it;',
            'disrupt, overload or interfere with the Service or its security;',
            'use the Service to break the law or another person’s rights.',
          ],
        },
      ],
    },
    {
      heading: '6. Free and Pro subscriptions',
      blocks: [
        'The Service has a free tier and a paid "Pro" subscription. Pro is billed monthly or yearly through our payment processor, Stripe, and renews automatically until you cancel.',
        'You can cancel at any time from your account; your Pro access continues until the end of the period you have already paid for. We may change prices or features, and will give reasonable notice of material changes before they affect you.',
      ],
    },
    {
      // The statutory withdrawal information (Art. 6(1)(h) + Annex I CRD /
      // Anlage 1 und 2 EGBGB). Wording verified by the owner's advisor; the
      // button label is quoted exactly as the account page labels it.
      heading: '7. Right of withdrawal (consumers in the EU/EEA)',
      blocks: [
        'If you are a consumer resident in the European Union (EU) or the European Economic Area (EEA), you have the statutory right of withdrawal set out below. For customers resident elsewhere, see the last paragraph of this section.',
        `Right of withdrawal: You have the right to withdraw from this contract within 14 days without giving any reason. The withdrawal period expires 14 days after the day of the conclusion of the contract. To exercise the right of withdrawal, you must inform us (${M.operator}, ${M.operatorLocation}, ${M.contactEmail}) of your decision to withdraw from this contract by an unequivocal statement, for example by e-mail. The simplest way is the “Withdraw from contract” button in your account; you may also use the model withdrawal form below, but it is not obligatory. To meet the withdrawal deadline, it is sufficient for you to send your communication concerning your exercise of the right of withdrawal before the withdrawal period has expired. We confirm the receipt of your withdrawal by e-mail without delay.`,
        'Effects of withdrawal: If you withdraw from this contract, we shall reimburse to you all payments received from you without undue delay and in any event not later than 14 days from the day on which we are informed about your decision to withdraw from this contract. We will carry out such reimbursement using the same means of payment as you used for the initial transaction, unless you have expressly agreed otherwise; in any event, you will not incur any fees as a result of such reimbursement. Your subscription and your Pro access end with the withdrawal.',
        'If you requested that Pro begin during the withdrawal period, you shall pay us an amount which is in proportion to what has been provided until you have communicated to us your withdrawal from this contract, in comparison with the full coverage of the contract. We calculate it by days: the price of the paid period × days used ÷ days in that period, where every started day counts as a day used; you receive the rest. Example: a yearly subscription for USD 79, withdrawn after 13 days, is refunded USD 79 × (1 − 13/365) = USD 76.19. You only owe this amount if, before paying, you expressly requested at checkout that your Pro access start immediately and acknowledged that you pay for the time used if you withdraw; otherwise you receive a full refund.',
        'Model withdrawal form (complete and return this form only if you wish to withdraw from the contract):',
        {
          list: [
            `To ${M.operator}, ${M.operatorLocation}, ${M.contactEmail}:`,
            'I/We (*) hereby give notice that I/We (*) withdraw from my/our (*) contract of sale of the following goods (*)/for the provision of the following service (*):',
            'Ordered on (*)/received on (*):',
            'Name of consumer(s):',
            'Address of consumer(s):',
            'Signature of consumer(s) (only if this form is notified on paper):',
            'Date:',
          ],
        },
        '(*) Delete as appropriate.',
        'Customers outside the EU/EEA: If you are not a consumer resident in the EU or the EEA — in particular if you live in Switzerland — you have no statutory right of withdrawal. You can cancel your subscription at any time with effect from the end of the period already paid for (section 6); payments already made are not refunded.',
      ],
    },
    {
      // A section of its own, not a sentence tucked into the subscription
      // clause. Price-disclosure rules for consumers turn on this, and
      // an auditor asking "where do you state that your prices are gross?"
      // needs to be pointed at a heading, not at the middle of a paragraph.
      heading: '8. Prices, currency and VAT',
      blocks: [
        'All prices shown on this website and inside the Service are in US dollars (USD) and are final prices for consumers: the amount displayed is the amount charged, in US dollars. Nothing is added at checkout. If your card or payment account is in another currency, your bank or payment provider converts the charge and may add its own fee; that conversion is outside our control.',
        `For customers in Switzerland, these prices include Swiss value added tax (VAT) at the applicable statutory rate (currently ${CH_VAT_PERCENT}%). The VAT is contained in the price shown and is stated separately on your invoice and payment receipt.`,
        'The Service is offered to private individuals. Prices are therefore quoted inclusive of VAT and never exclusive of it.',
        'If taxes or duties apply where you live outside Switzerland, they are your responsibility.',
      ],
    },
    {
      heading: '9. No financial or gambling advice',
      blocks: [
        'Anything the Service shows — including strategy charts, bet-spread suggestions and bankroll figures — is for education only. It is not financial, investment or gambling advice, and it does not guarantee any result. Any decision you make about real gambling is entirely your own.',
        'Gamble only if it is legal where you are, only with money you can afford to lose, and responsibly.',
      ],
    },
    {
      heading: '10. Card counting and casinos',
      blocks: [
        'Counting cards mentally is legal — it is thinking. However, casinos are private businesses that set their own rules and may refuse or restrict play. We are not affiliated with any casino and are not responsible for how any casino treats you.',
      ],
    },
    {
      heading: '11. Intellectual property',
      blocks: [
        'The Service, its content and its design are owned by the operator or its licensors. We grant you a limited, personal, non-transferable right to use the Service under these Terms; no other rights are granted.',
      ],
    },
    {
      heading: '12. Disclaimers',
      blocks: [
        'The Service is provided "as is" and "as available". We do not warrant that it will be uninterrupted, error-free, or that its content is complete or accurate for any particular purpose.',
      ],
    },
    {
      heading: '13. Limitation of liability',
      blocks: [
        'To the fullest extent permitted by law, the operator is not liable for any indirect, incidental or consequential loss, or for any gambling losses, arising from your use of the Service. Nothing in these Terms limits liability that cannot be limited by law.',
      ],
    },
    {
      heading: '14. Suspension and termination',
      blocks: [
        'You may stop using the Service and delete your account at any time. We may suspend or end your access if you breach these Terms or misuse the Service.',
      ],
    },
    {
      heading: '15. Changes to these Terms',
      blocks: [
        'We may update these Terms. When we do, we will update this page and its date, and continued use after a change means you accept the updated Terms.',
      ],
    },
    {
      heading: '16. Governing law',
      blocks: [
        `These Terms are governed by the laws of ${M.governingLaw}, without affecting any mandatory consumer protections you have where you live.`,
      ],
    },
    {
      heading: '17. Contact',
      blocks: [
        `Questions about these Terms: ${M.contactEmail}.`,
      ],
    },
  ],
}
