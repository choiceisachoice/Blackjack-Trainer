import { describe, it, expect } from 'vitest'
import { LOCALES, LOCALE_NAMES, DEFAULT_LOCALE, resolveLocale, isLocale, localeFromPath, localizedPath, publicPathOf } from './locales'

// Suffixed on purpose: the Italian bundle imported as `it` shadows vitest's
// `it`, and every test in the file then fails with "is not a function".
import enMessages from './messages/en.json'
import deMessages from './messages/de.json'
import frMessages from './messages/fr.json'
import itMessages from './messages/it.json'
import esMessages from './messages/es.json'
import ptMessages from './messages/pt.json'
import trMessages from './messages/tr.json'

/**
 * The translations have to stay the same shape.
 *
 * Seven files edited by hand drift: a key added to English and forgotten in
 * Turkish renders as English for Turkish readers, which is survivable — but a
 * key *renamed* in one file and not the others renders the raw dotted path,
 * which is not. Neither failure produces an error at runtime, so nothing
 * catches it except a test that compares the sets.
 */

const BUNDLES = {
  en: enMessages, de: deMessages, fr: frMessages, it: itMessages,
  es: esMessages, pt: ptMessages, tr: trMessages,
} as const

/** Every leaf path in an object, as `a.b.c`. */
function keyPaths(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix]
  return Object.entries(value as Record<string, unknown>)
    .flatMap(([k, v]) => keyPaths(v, prefix ? `${prefix}.${k}` : k))
}

/** Placeholders like {{hand}} — these must survive translation verbatim. */
function placeholders(text: string): string[] {
  return [...text.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]).sort()
}

/**
 * Markup tags like <c>…</c> — the emphasis the Trans component fills in.
 *
 * Returned sorted and counted, because what matters is that a translation uses
 * the same set of tags as its English original: an unbalanced or invented tag
 * does not throw, it renders as literal text in the middle of a sentence.
 */
function tags(text: string): string[] {
  return [...text.matchAll(/<\/?(\w+)>/g)].map(m => m[0]).sort()
}

/** Every leaf string, keyed by path. */
function flatten(value: unknown, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  if (typeof value === 'string') { out[prefix] = value; return out }
  if (typeof value === 'object' && value !== null) {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      flatten(v, prefix ? `${prefix}.${k}` : k, out)
    }
  }
  return out
}

const enKeys = keyPaths(enMessages).sort()
const enFlat = flatten(enMessages)

describe('the set of languages', () => {
  it('has a bundle for every locale offered in the switcher', () => {
    // Offering a language with no messages would show a switcher entry that
    // silently does nothing but flip the page back to English.
    for (const locale of LOCALES) {
      expect(Object.keys(BUNDLES)).toContain(locale)
    }
  })

  it('names every language in its own words', () => {
    for (const locale of LOCALES) {
      expect(LOCALE_NAMES[locale]?.trim().length ?? 0).toBeGreaterThan(0)
    }
  })

  it('starts from English, because that is the fallback', () => {
    expect(DEFAULT_LOCALE).toBe('en')
    expect(LOCALES[0]).toBe('en')
  })
})

describe.each(LOCALES.filter(l => l !== 'en'))('the %s translation', locale => {
  const bundle = BUNDLES[locale]

  it('has exactly the same keys as English — none missing, none stray', () => {
    expect(keyPaths(bundle).sort()).toEqual(enKeys)
  })

  it('keeps every placeholder, so no number goes missing from a sentence', () => {
    // A dropped {{hand}} does not throw; it just leaves a sentence that reads
    // "Paused on hand ." to whoever speaks that language.
    const flat = flatten(bundle)
    for (const [path, english] of Object.entries(enFlat)) {
      expect(placeholders(flat[path] ?? ''), `${locale} · ${path}`).toEqual(placeholders(english))
    }
  })

  it('carries the same emphasis tags, so none renders as literal text', () => {
    // The Learn chapters and the paywall sentences put <c> and <g> inside the
    // prose so each language can emphasise its own words. A tag that is
    // mistyped or left unclosed is not an error — it is printed on the page.
    const flat = flatten(bundle)
    for (const [path, english] of Object.entries(enFlat)) {
      expect(tags(flat[path] ?? ''), `${locale} · ${path}`).toEqual(tags(english))
    }
  })

  it('translates rather than copying English wholesale', () => {
    // A few identical strings are correct — "Pro", "Casino", "Plan", "Bankroll".
    // A bundle that is mostly identical is an untranslated file that looks done.
    const flat = flatten(bundle)
    const paths = Object.keys(enFlat)
    const identical = paths.filter(p => flat[p] === enFlat[p])
    expect(identical.length / paths.length).toBeLessThan(0.35)
  })

  it('leaves no empty strings behind', () => {
    for (const [path, text] of Object.entries(flatten(bundle))) {
      expect(text.trim().length, `${locale} · ${path}`).toBeGreaterThan(0)
    }
  })
})

describe('resolveLocale', () => {
  it('accepts a plain language tag', () => {
    expect(resolveLocale('de')).toBe('de')
  })

  it('accepts a regional tag, because most browsers send one', () => {
    // Refusing `de-CH` would put a Swiss visitor on the English site — on a
    // Swiss company's product.
    expect(resolveLocale('de-CH')).toBe('de')
    expect(resolveLocale('pt-BR')).toBe('pt')
    expect(resolveLocale('en-GB')).toBe('en')
  })

  it('falls back to English for a language we do not have', () => {
    expect(resolveLocale('ja')).toBe('en')
    expect(resolveLocale('')).toBe('en')
    expect(resolveLocale(null)).toBe('en')
  })

  it('is not fooled by case or an underscore separator', () => {
    expect(resolveLocale('FR_ch')).toBe('fr')
  })
})

describe('language prefixes in the URL', () => {
  it('reads a prefix that is a whole segment, and nothing else', () => {
    expect(localeFromPath('/de/learn')).toEqual({ locale: 'de', basename: '/de' })
    expect(localeFromPath('/de')).toEqual({ locale: 'de', basename: '/de' })
    expect(localeFromPath('/learn')).toBeNull()
    expect(localeFromPath('/')).toBeNull()
    // `/deck…` is not German, and English has no prefix.
    expect(localeFromPath('/deck-estimation')).toBeNull()
    expect(localeFromPath('/en/learn')).toBeNull()
    expect(localeFromPath('/ja/learn')).toBeNull()
  })

  it('builds the URL of a page in a language', () => {
    expect(localizedPath('/learn', 'en')).toBe('/learn')
    expect(localizedPath('/learn', 'de')).toBe('/de/learn')
    expect(localizedPath('/', 'en')).toBe('/')
    expect(localizedPath('/', 'fr')).toBe('/fr')
  })

  it('knows which pages have language versions', () => {
    expect(publicPathOf('/de/learn')).toBe('/learn')
    expect(publicPathOf('/de')).toBe('/')
    expect(publicPathOf('/de/')).toBe('/')
    expect(publicPathOf('/terms')).toBe('/terms')
    expect(publicPathOf('/app')).toBeNull()
    expect(publicPathOf('/de/app')).toBeNull()
    // The chapter pages and the chart are public in every language too.
    expect(publicPathOf('/de/learn/hi-lo-system')).toBe('/learn/hi-lo-system')
    expect(publicPathOf('/learn/no-such-chapter')).toBeNull()
    expect(publicPathOf('/fr/strategy-chart')).toBe('/strategy-chart')
    expect(localizedPath('/learn/true-count', 'it')).toBe('/it/learn/true-count')
  })
})

describe('isLocale', () => {
  it('accepts what we support and rejects everything else', () => {
    expect(isLocale('tr')).toBe(true)
    expect(isLocale('ja')).toBe(false)
    expect(isLocale(42)).toBe(false)
    expect(isLocale(undefined)).toBe(false)
  })
})

describe('the document title', () => {
  it.each(Object.entries(BUNDLES))(
    'names the product and the system it teaches, in %s',
    (locale, bundle) => {
      const title = (bundle as { meta: { title: string } }).meta.title

      // The tab, the bookmark and the history entry. Someone with eight tabs
      // open sees the first thirty characters and nothing else, so the subject
      // has to be in front — not a tagline with the subject appended.
      expect(title.slice(0, 30)).toMatch(/blackjack/i)
      // Hi-Lo is the thing being taught and is spelled the same everywhere; a
      // title that omits it describes a different, vaguer product.
      expect(title).toMatch(/hi-lo/i)
      // Search results truncate around 60 characters. Past that the end of the
      // title is written for nobody.
      expect(title.length).toBeLessThanOrEqual(60)
      expect(locale).toBeTruthy()
    },
  )
})

describe('the search-result descriptions', () => {
  it.each(Object.entries(BUNDLES))(
    'fit a result snippet and say enough, in %s',
    (_locale, bundle) => {
      const meta = (bundle as { meta: { description: string; pages: Record<string, { description: string }> } }).meta
      // Google cuts a snippet near 155 characters; the front page and the
      // Terms are the two a buyer is most likely to meet in a result.
      for (const d of [meta.description, meta.pages.terms.description]) {
        expect(d.length, d).toBeLessThanOrEqual(155)
        // Under ~120 the snippet is padded out by Google from page text.
        expect(d.length, d).toBeGreaterThanOrEqual(120)
      }
      expect(meta.description).toMatch(/hi-lo/i)
    },
  )
})

/**
 * One word for one thing, and one way to address the reader.
 *
 * The files were written by many hands over months: French said "votre" and
 * "ton" on one screen, Spanish had three words for the shoe, German spelled
 * "Schliessen" beside "heißt". Each word below is one that was replaced. The
 * withdrawal and consent texts are legal wording and are not judged here.
 */
describe('the wording inside one language', () => {
  const LEGAL = /^(account\.withdrawal|legal|consent)\b/
  const word = (list: string) => new RegExp(`(?<!\\p{L})(?:${list})(?!\\p{L})`, 'u')

  const RETIRED: Record<string, RegExp> = {
    // Swiss spelling, as in the legal pages: ss, never the sharp s.
    de: word('\\p{L}*ß\\p{L}*|Einsatzspanne'),
    // The app says "vous".
    fr: word('tu|toi|ton|tes|ta|compte courant d\\p{L}*|écart de mise|cartes mémoire'),
    es: word('sabot|mazos?|usted|cuenta corriente|[Cc]artas mnemotécnicas'),
    // "pedire" is not Italian for taking a card.
    it: word('shoe|ped(?:ire|isci|i)|carte mnemoniche|allenatore|abbandon\\p{L}*'),
    // The app says "você", in European Portuguese.
    pt: word('[Tt]u|[Tt]eus?|[Tt]uas?|contigo|shoe|sapato|rodadas?|rendição|desviaç\\p{L}*|cadastro'),
    // The app says "siz".
    tr: word('[Ss]en|[Ss]enin|[Ss]ana|[Ss]eni|eğitmen\\p{L}*|kumarhane\\p{L}*|sabot\\p{L}*|shoe|koşan|atık'),
  }

  it.each(Object.entries(RETIRED))('uses none of the retired words, in %s', (locale, retired) => {
    // A word in brackets is the explanation on first use: "running count (cuenta corriente)".
    const hits = Object.entries(flatten(BUNDLES[locale as keyof typeof BUNDLES]))
      .map(([key, text]) => [key, text.replace(/\([^)]*\)/g, '')] as const)
      .filter(([key, text]) => !LEGAL.test(key) && retired.test(text))
      .map(([key, text]) => `${key}: ${retired.exec(text)?.[0]}`)
    expect(hits).toEqual([])
  })

  // An ordinary space there lets the browser break before the mark: "?" stood
  // alone on the second line of a heading on a phone.
  it('keeps French punctuation on the line of its word', () => {
    const loose = Object.entries(flatten(frMessages)).filter(([, text]) => / [?!;:»]|« /.test(text)).map(([key]) => key)
    expect(loose).toEqual([])
  })

  it('calls the product by one name in every tab title', () => {
    for (const [locale, bundle] of Object.entries(BUNDLES)) {
      const flat = flatten(bundle)
      for (const key of ['notFound.metaTitle', ...['login', 'app', 'account', 'terms', 'privacy', 'contact'].map(p => `meta.pages.${p}.title`)]) {
        expect(flat[key], `${locale} ${key}`).toContain('Blackjack Trainer')
      }
    }
  })
})
