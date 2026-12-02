import type { Translate } from '../i18n/translate'
import { SITE_ORIGIN } from '../hooks/use-page-meta'

/** How many FAQ pairs the Learn page carries — `learn.faq.q1` … `q7`. */
export const FAQ_COUNT = 7

/**
 * The Learn page's FAQ as schema.org `FAQPage`.
 *
 * The same seven questions the page prints, read through the same
 * translator, so the structured data can never say something the page does
 * not. Google may show these as expandable answers under the result.
 *
 * @param t - Translator for the reader's language
 */
export function faqJsonLd(t: Translate): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: Array.from({ length: FAQ_COUNT }, (_, i) => ({
      '@type': 'Question',
      name: t(`learn.faq.q${i + 1}`),
      acceptedAnswer: { '@type': 'Answer', text: t(`learn.faq.a${i + 1}`) },
    })),
  }
}

/** What an article's structured data needs to know about the page it is on. */
export interface ArticleInfo {
  headline: string
  description: string
  /** Absolute URL of the chapter. */
  url: string
  /** Absolute URL of the hub it belongs to, and the hub's name. */
  hubUrl: string
  hubName: string
}

/**
 * One chapter of the theory as schema.org `Article` plus the breadcrumb
 * back to the hub.
 *
 * The headline and description are the page's own meta, passed in rather
 * than re-read, so the structured data and the head can never disagree.
 * The publisher is the site, not a person: there is no author page to point
 * at and inventing one would be a claim the site cannot back.
 *
 * @param t - Translator for the reader's language
 * @param info - The page's headline, description and URLs
 */
export function articleJsonLd(t: Translate, info: ArticleInfo): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: info.headline,
        description: info.description,
        url: info.url,
        mainEntityOfPage: info.url,
        isPartOf: { '@type': 'WebSite', '@id': `${SITE_ORIGIN}/#website`, name: t('landing.brand') },
        publisher: { '@type': 'Organization', name: t('landing.brand'), url: `${SITE_ORIGIN}/` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: info.hubName, item: info.hubUrl },
          { '@type': 'ListItem', position: 2, name: info.headline, item: info.url },
        ],
      },
    ],
  }
}

/**
 * The site and the product, for the landing page.
 *
 * One `Offer`, the free tier at 0 USD — the only price that is a fact of the
 * product rather than a Stripe setting. The Pro prices come from Stripe at
 * runtime and are deliberately not written anywhere else, so a Pro price
 * here would be exactly the drift that was removed from the paywall in
 * August. No rating: there is no review data to back one.
 *
 * @param t - Translator for the reader's language
 */
export function siteJsonLd(t: Translate): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${SITE_ORIGIN}/#website`,
        url: `${SITE_ORIGIN}/`,
        name: t('landing.brand'),
        // What else people call it. Google picks the site name shown above a
        // result from these; without them it showed the bare domain.
        alternateName: ['Blackjack Card Counting Trainer', 'black-jack-training.com'],
        description: t('meta.description'),
        inLanguage: ['en', 'de', 'fr', 'it', 'es', 'pt', 'tr'],
      },
      {
        '@type': 'SoftwareApplication',
        name: t('landing.brand'),
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'Web',
        url: `${SITE_ORIGIN}/`,
        description: t('meta.description'),
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      },
    ],
  }
}

/** What a free tool page's structured data needs to know about the page. */
export interface ToolInfo {
  /** The tool's name: the page's `<h1>`. */
  name: string
  description: string
  /** Absolute URL of the page. */
  url: string
  /** The page's language (`de`, `en`, …). */
  lang: string
  /** Absolute URL of the home page in that language, the first breadcrumb. */
  homeUrl: string
}

/**
 * A free tool page (the counting drill, the true-count calculator) as
 * schema.org `WebApplication` plus the breadcrumb from the home page.
 *
 * Free is a fact of these pages — no account, nothing to buy — so the one
 * `Offer` is at 0, the same as the site's own. No rating: there is no review
 * data to back one.
 *
 * @param t - Translator for the reader's language
 * @param info - The page's name, description, URL and language
 */
export function toolJsonLd(t: Translate, info: ToolInfo): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: info.name,
        description: info.description,
        url: info.url,
        inLanguage: info.lang,
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'Web',
        browserRequirements: 'Requires JavaScript',
        isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        isPartOf: { '@type': 'WebSite', '@id': `${SITE_ORIGIN}/#website`, name: t('landing.brand') },
        publisher: { '@type': 'Organization', name: t('landing.brand'), url: `${SITE_ORIGIN}/` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: t('landing.brand'), item: info.homeUrl },
          { '@type': 'ListItem', position: 2, name: info.name, item: info.url },
        ],
      },
    ],
  }
}
