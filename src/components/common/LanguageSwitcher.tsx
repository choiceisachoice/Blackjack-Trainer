import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, ChevronDown, Languages } from 'lucide-react'
import { LOCALES, LOCALE_NAMES, resolveLocale, localizedPath, publicPathOf, localeFromPath, unprefixedPath, type Locale } from '../../i18n/locales'
import { setLocale } from '../../i18n'
import { hardNavigate } from '../../utils/hard-navigate'

/**
 * The screens where a round can be running: the four drills and the casino
 * table (their slugs in `MODE_SLUGS`, `hooks/use-mode-url.ts` — spelled out
 * here because that module brings the app's stores with it, and this control
 * is in the public header too; the test holds the two together).
 */
const ROUND_SCREEN = /^\/app\/(?:speed|flashcards|bet-spread|decks|casino)\/?$/

interface LanguageSwitcherProps {
  className?: string
  /**
   * Extra classes on the trigger. The public headers make it 40px tall on a
   * phone (`max-sm:h-10`), like the buttons beside it there; the app's nav bar
   * keeps the 32px of its icon buttons.
   */
  triggerClassName?: string
}

/**
 * Choosing the language.
 *
 * ## Why it looks like a language menu and not a hand of cards
 *
 * An earlier version drew each language as a playing-card corner — the code
 * where the rank goes, a suit beneath it. Seven languages over four suits meant
 * three pairs shared a card, which made the one control that must be legible
 * before anything else can be read into a puzzle. This is the plain form:
 * the current code on the trigger, every language named in itself in the list,
 * the code beside it, a tick on the chosen one.
 *
 * ## Why this is not a native `<select>`
 *
 * The native element used to be the whole argument: keyboard, screen reader and
 * a phone's own picker, all for free. Giving that up means re-earning it by
 * hand, which is what the semantics and key handling below are for — a
 * select-only combobox: the trigger is `role="combobox"` and keeps the focus,
 * it names the option the keyboard is on with `aria-activedescendant` (on the
 * focused element, where a screen reader looks for it — it used to sit on the
 * list, which never has the focus), the list is `role="listbox"`; arrows,
 * Home/End, Enter, Escape, click-outside, and focus returned to the trigger
 * on close. None of that is optional: this is the one control a visitor may need *before* they
 * can read anything else on the page.
 *
 * Each language is named in itself. Someone looking for their own scans for the
 * word they would use, and a list written in English only helps the people who
 * least need it.
 */
export function LanguageSwitcher({ className = '', triggerClassName = '' }: LanguageSwitcherProps) {
  const { t, i18n } = useTranslation()
  const current = resolveLocale(i18n.language)

  const [open, setOpen] = useState(false)
  // Which option the keyboard is on. Kept separate from the chosen language:
  // arrowing through the list must not change the page's language until Enter.
  const [active, setActive] = useState<Locale>(current)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listId = useId()

  // Pointer down outside, not click: a click that starts inside and ends
  // outside would otherwise close the panel out from under its own selection.
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  const choose = (locale: Locale) => {
    setActive(locale)
    setOpen(false)
    triggerRef.current?.focus()
    /*
      On a public page, the language is part of the URL — `/learn` is English,
      `/de/learn` is German, each its own canonical page — so choosing a
      language means going to that page. A full navigation, because the
      router is rooted at the prefix and cannot step outside it. The choice is
      persisted first, so the page that loads already knows it. The query and
      the fragment go along: `/?ref=qr#pricing` is still that after the switch.

      Inside the app the address has no language of its own (`/app`), and the
      language just switches — unless the app was entered from a translated
      page and still carries that page's prefix (`/de/app`, `/de/account`).
      The prefix decides the language of every page load, so a switch that
      left it standing was undone by the next reload. There the same full
      navigation applies, to the same path under the new prefix.

      Except on a screen where a round may be running: a reload ends the
      drill at the card it is on, and a language is not worth that. There the
      language switches in place as before and the address is left alone.
    */
    if (typeof window !== 'undefined') {
      const { pathname, search, hash } = window.location
      const here = pathname.replace(/(.)\/$/, '$1')
      const publicPath = publicPathOf(pathname)
      const appPath = publicPath === null && localeFromPath(pathname) ? unprefixedPath(here) : null
      const path = publicPath ?? (appPath !== null && !ROUND_SCREEN.test(appPath) ? appPath : null)
      if (path !== null) {
        const target = localizedPath(path, locale)
        if (target !== here) {
          void setLocale(locale).then(() => hardNavigate(target + search + hash))
          return
        }
      }
    }
    void setLocale(locale)
  }

  const openWith = (locale: Locale) => {
    setActive(locale)
    setOpen(true)
  }

  const step = (delta: number) => {
    const i = LOCALES.indexOf(active)
    const next = LOCALES[(i + delta + LOCALES.length) % LOCALES.length]
    setActive(next)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        e.preventDefault()
        if (!open) openWith(current)
        else step(e.key === 'ArrowDown' ? 1 : -1)
        break
      }
      case 'Home':
        if (open) { e.preventDefault(); setActive(LOCALES[0]) }
        break
      case 'End':
        if (open) { e.preventDefault(); setActive(LOCALES[LOCALES.length - 1]) }
        break
      case 'Enter':
      case ' ':
        e.preventDefault()
        if (open) choose(active)
        else openWith(current)
        break
      case 'Escape':
        if (open) { e.preventDefault(); setOpen(false); triggerRef.current?.focus() }
        break
      case 'Tab':
        setOpen(false)
        break
    }
  }

  return (
    <div ref={rootRef} className={`relative ${className}`} onKeyDown={onKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => (open ? setOpen(false) : openWith(current))}
        data-testid="language-switcher"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-label={`${t('common.language')}: ${LOCALE_NAMES[current]}`}
        // `h-8` to sit at the same size as the icon buttons beside it in the
        // nav bar; the same height reads as one row of controls, not two.
        className={`inline-flex items-center gap-1.5 h-8 rounded-lg border px-2.5 cursor-pointer
          text-sm font-semibold text-content/80 transition-colors
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60
          ${open
            ? 'border-gold/60 text-content bg-contrast/5'
            : 'border-contrast/15 hover:border-gold/45 hover:text-content'} ${triggerClassName}`}
      >
        <Languages size={15} className="text-content/50" aria-hidden />
        <span className="tracking-wide">{current.toUpperCase()}</span>
        <ChevronDown
          size={14}
          aria-hidden
          className={`text-content/40 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={t('common.language')}
          data-testid="language-list"
          // Opaque, like the nav menu beside it: at 95% the page's headline
          // showed through as ghost letters behind the language names (the
          // list sits inside a header that has its own backdrop filter, so
          // its blur had nothing to blur).
          className="popover-in absolute right-0 top-full mt-2 z-50 min-w-[12.5rem] p-1.5 rounded-xl
            border border-contrast/10 bg-surface shadow-2xl"
        >
          {LOCALES.map(locale => {
            const selected = locale === current
            return (
              <li
                key={locale}
                id={`${listId}-${locale}`}
                role="option"
                aria-selected={selected}
                data-testid={`language-option-${locale}`}
                onClick={() => choose(locale)}
                onPointerEnter={() => setActive(locale)}
                className={`flex items-center gap-3 px-2.5 py-2 rounded-lg cursor-pointer transition-colors
                  ${locale === active ? 'bg-contrast/8' : ''}
                  ${selected ? 'text-content' : 'text-content/70'}`}
              >
                <span
                  aria-hidden
                  className={`w-7 shrink-0 text-[0.65rem] font-bold tracking-wider text-center
                    ${selected ? 'text-gold' : 'text-content/40'}`}
                >
                  {locale.toUpperCase()}
                </span>
                <span className="text-sm font-medium truncate">{LOCALE_NAMES[locale]}</span>
                {selected && <Check size={15} aria-hidden className="ml-auto text-gold shrink-0" />}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
