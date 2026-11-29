import { beforeAll, describe, it, expect } from 'vitest'
import i18next from 'i18next'
import { faqJsonLd, siteJsonLd, articleJsonLd, toolJsonLd, FAQ_COUNT } from './structured-data'
import { localeReady } from '../i18n'

// English is a locale chunk since 3f31b92, loaded after import; wait for it
// as the app does, or a slow machine reads keys before they exist.
beforeAll(() => localeReady)

describe('structured data', () => {
  it('builds a FAQPage with every question the page prints', () => {
    const data = faqJsonLd(i18next.t) as { '@type': string; mainEntity: { name: string; acceptedAnswer: { text: string } }[] }
    expect(data['@type']).toBe('FAQPage')
    expect(data.mainEntity).toHaveLength(FAQ_COUNT)
    for (const q of data.mainEntity) {
      expect(q.name.length).toBeGreaterThan(10)
      expect(q.acceptedAnswer.text.length).toBeGreaterThan(40)
      // A missing key would render as the key path, not a sentence.
      expect(q.name).not.toMatch(/^learn\./)
    }
  })

  it('describes a chapter as an Article with a breadcrumb back to the hub', () => {
    const data = articleJsonLd(i18next.t, {
      headline: 'True Count Explained',
      description: 'Running count divided by decks remaining.',
      url: 'https://black-jack-training.com/learn/true-count',
      hubUrl: 'https://black-jack-training.com/learn',
      hubName: 'Learn',
    }) as { '@graph': Record<string, unknown>[] }
    const [article, crumbs] = data['@graph']
    expect(article['@type']).toBe('Article')
    expect(article.headline).toBe('True Count Explained')
    expect(article.url).toBe('https://black-jack-training.com/learn/true-count')
    expect(crumbs['@type']).toBe('BreadcrumbList')
    const items = crumbs.itemListElement as { position: number; item: string }[]
    expect(items.map(i => i.item)).toEqual(['https://black-jack-training.com/learn', 'https://black-jack-training.com/learn/true-count'])
    // No invented author: the publisher is the site.
    expect(JSON.stringify(data)).not.toContain('"author"')
  })

  it('describes the site with the free tier as its one offer, and no invented Pro price or rating', () => {
    const data = siteJsonLd(i18next.t) as { '@graph': Record<string, unknown>[] }
    const json = JSON.stringify(data)
    expect(json).toContain('"@type":"WebSite"')
    expect(json).toContain('https://black-jack-training.com/')
    const app = data['@graph'].find(n => n['@type'] === 'SoftwareApplication')
    expect(app?.offers).toEqual({ '@type': 'Offer', price: '0', priceCurrency: 'CHF' })
    // The only price is the free one; Pro's comes from Stripe at runtime.
    expect(json.match(/"price"/g)).toHaveLength(1)
    expect(json).not.toMatch(/aggregateRating|review/i)
  })

  it('describes a free tool as a WebApplication at no cost, with a breadcrumb from home', () => {
    const data = toolJsonLd(i18next.t, {
      name: 'True Count Calculator',
      description: 'Running count divided by decks remaining.',
      url: 'https://black-jack-training.com/de/true-count-calculator',
      lang: 'de',
      homeUrl: 'https://black-jack-training.com/de',
    }) as { '@graph': Record<string, unknown>[] }
    const [app, crumbs] = data['@graph']
    expect(app['@type']).toBe('WebApplication')
    expect(app.inLanguage).toBe('de')
    expect(app.isAccessibleForFree).toBe(true)
    expect(app.offers).toEqual({ '@type': 'Offer', price: '0', priceCurrency: 'CHF' })
    const items = crumbs.itemListElement as { position: number; item: string }[]
    expect(items.map(i => i.item)).toEqual(['https://black-jack-training.com/de', 'https://black-jack-training.com/de/true-count-calculator'])
    expect(JSON.stringify(data)).not.toMatch(/aggregateRating|review/i)
  })
})
