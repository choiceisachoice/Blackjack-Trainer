import { useEffect, useRef, type RefObject } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { useAppStore, type AppMode } from '../store/app-store'
import { useLiveSessionStore } from '../store/live-session-store'

/**
 * The address of every screen in the app.
 *
 * Until 15 Nov 2026 all thirteen modes lived at `/app`. The browser's Back
 * button left the app instead of going back a screen, a refresh threw the
 * learner onto the home screen, and no mode could be linked from a video, a
 * short or an email. The slugs are short, English in every language (the URL
 * a person shares should not change with their settings), and once published
 * they are a promise: rename one and every link to it breaks.
 */
export const MODE_SLUGS: Readonly<Record<AppMode, string>> = {
  home: '',
  plan: 'plan',
  speedDrill: 'speed',
  deviationTraining: 'flashcards',
  betSpread: 'bet-spread',
  deckEstimation: 'decks',
  casinoSession: 'casino',
  casinoSessionTracker: 'casino-log',
  bankrollSim: 'bankroll',
  analytics: 'analytics',
  strategyChart: 'strategy',
  achievements: 'awards',
  learn: 'learn',
}

const MODE_BY_SLUG: ReadonlyMap<string, AppMode> = new Map(
  (Object.entries(MODE_SLUGS) as [AppMode, string][]).map(([mode, slug]) => [slug, mode]),
)

/**
 * The URL of a mode, without the language prefix (the router adds it).
 *
 * @param mode - The screen
 * @returns `/app` for home, `/app/<slug>` for everything else
 */
export function modePath(mode: AppMode): string {
  const slug = MODE_SLUGS[mode]
  return slug ? `/app/${slug}` : '/app'
}

/**
 * The mode a pathname names.
 *
 * @param pathname - As the router reports it, prefix already removed
 * @returns The mode; `home` for `/app` itself; `null` for a path outside the
 *   app or a slug that does not exist
 */
export function modeFromPath(pathname: string): AppMode | null {
  const m = /^\/app(?:\/([^/]*))?\/?$/.exec(pathname)
  if (!m) return null
  return MODE_BY_SLUG.get(m[1] ?? '') ?? null
}

/**
 * The tab title of one screen of the app: its name in front of the product's.
 *
 * All thirteen `/app` addresses carried the same title ("Training — …"), so
 * the browser's history, a tab switcher and a screen reader could not tell
 * the Speed Drill from the analytics. The app's own title is "<section> —
 * <product>" in every language (a test holds the seven to that); the section
 * is swapped for the screen's name. Home keeps the title as it is.
 *
 * @param appTitle - `meta.pages.app.title` in the reader's language
 * @param screen - The screen's name as the navigation shows it, or null for home
 */
export function modeTitle(appTitle: string, screen: string | null): string {
  if (!screen) return appTitle
  const cut = appTitle.indexOf(' — ')
  return cut < 0 ? `${screen} — ${appTitle}` : `${screen}${appTitle.slice(cut)}`
}

/** How long a Back onto home keeps asking for its old scroll position. */
const RESTORE_WINDOW_MS = 1000

/**
 * Keep the app's mode and the address bar in step, both ways.
 *
 * The store stays the source of truth for navigation inside the app — 26 call
 * sites switch modes through `setMode`, and none of them has to know about
 * URLs. This hook listens to both sides:
 *
 * - **The URL on arrival** (a refresh, a link, a bookmark) sets the mode. A
 *   slug that does not exist is corrected to `/app` rather than left in the
 *   address bar.
 * - **A mode change** in the store becomes a history entry, so Back returns
 *   to the previous screen.
 * - **Back and Forward** change the URL, and the URL changes the mode — unless
 *   a casino hand is in play on screen, in which case the leave question is
 *   asked first (the same one the in-app buttons raise) and the address bar is
 *   put back until it is answered.
 *
 * It also starts each screen at the top. The inner scroller is shared by every
 * mode, so scrolling home down to the tools and opening Learn used to open
 * Learn half-way down. One exception: **Back (or Forward) onto the home
 * screen** returns to where the learner left it. The browser restores scroll
 * for a page, not for an inner scroller, so on a phone a drill opened from
 * the mode cards and left with Back dropped the learner 2,000 px above them.
 *
 * Inert outside `/app` (the trainer's tests render it at `/`).
 *
 * @param scrollerRef - The element the modes scroll in
 */
export function useModeUrl(scrollerRef: RefObject<HTMLElement | null>): void {
  const location = useLocation()
  const navigate = useNavigate()
  const navigationType = useNavigationType()
  /** Where the home screen was last scrolled to. */
  const homeTop = useRef(0)
  /** Set when the mode about to change was changed by Back or Forward. */
  const byHistory = useRef(false)
  const currentMode = useAppStore(s => s.currentMode)
  const setMode = useAppStore(s => s.setMode)
  const inApp = /^\/app(\/|$)/.test(location.pathname)

  // URL → mode, on arrival and on Back/Forward.
  const urlMode = inApp ? modeFromPath(location.pathname) : null
  const lastUrl = useRef<string | null>(null)
  useEffect(() => {
    if (!inApp) return
    if (lastUrl.current === location.pathname) return
    lastUrl.current = location.pathname

    if (urlMode === null) {
      // Not a screen we have: correct the address rather than show it.
      void navigate(modePath(useAppStore.getState().currentMode), { replace: true })
      return
    }
    const now = useAppStore.getState().currentMode
    if (urlMode === now) return
    if (useLiveSessionStore.getState().requestLeave(urlMode)) {
      // Remembered for the scroll effect below, which runs on the mode change
      // this causes. Asked here because only here is the navigation type the
      // one that moved the mode: an in-app switch changes the mode first and
      // pushes its URL afterwards, with the previous type still showing.
      byHistory.current = navigationType === 'POP'
      setMode(urlMode)
    } else {
      // The leave question is up. Show the screen that is still on screen;
      // if the player confirms, the dialog's `setMode` brings the URL along.
      lastUrl.current = modePath(now)
      void navigate(modePath(now), { replace: true })
    }
  }, [inApp, location.pathname, urlMode, navigate, setMode, navigationType])

  // Mode → URL, for every in-app switch.
  useEffect(() => {
    if (!inApp) return
    // The store's value, not this render's: on arrival the effect above has
    // just set the mode from the URL, and this render still holds the old one.
    // Reading the stale value pushed `/app` straight over a deep link.
    const path = modePath(useAppStore.getState().currentMode)
    if (path === lastUrl.current) return
    lastUrl.current = path
    void navigate(path)
  }, [inApp, currentMode, navigate])

  // Keep the home screen's position while it is the one on screen. Read off
  // the store, not this render: when home is left, its content is swapped out
  // and the scroller clamps before any effect of the new mode has run.
  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    const remember = () => {
      if (useAppStore.getState().currentMode === 'home') homeTop.current = el.scrollTop
    }
    el.addEventListener('scroll', remember, { passive: true })
    return () => el.removeEventListener('scroll', remember)
  }, [scrollerRef])

  // Each screen starts at the top — except home reached by Back or Forward.
  useEffect(() => {
    const restore = byHistory.current && currentMode === 'home'
    byHistory.current = false
    const el = scrollerRef.current
    if (!el) return
    if (!restore) {
      el.scrollTo?.({ top: 0, left: 0, behavior: 'auto' })
      return
    }

    // Home is not at its full height in the frame it comes back in (the mode
    // screens are loaded on demand, and so is home), so one `scrollTo` was
    // clamped to a page that was still short — measured in the browser: back
    // at 0 from 700. Ask again each frame until the page is long enough, for
    // a second at most, and stop the moment the learner scrolls themselves.
    const target = homeTop.current
    const until = performance.now() + RESTORE_WINDOW_MS
    let frame = 0
    const apply = () => {
      el.scrollTo?.({ top: target, left: 0, behavior: 'auto' })
      const short = el.scrollHeight - el.clientHeight < target
      if (short && performance.now() < until) frame = requestAnimationFrame(apply)
      else homeTop.current = target
    }
    const stop = () => cancelAnimationFrame(frame)
    apply()
    el.addEventListener('wheel', stop, { passive: true })
    el.addEventListener('touchstart', stop, { passive: true })
    return () => {
      stop()
      el.removeEventListener('wheel', stop)
      el.removeEventListener('touchstart', stop)
    }
  }, [currentMode, scrollerRef])

  // A refresh or a closed tab destroys a hand in progress, and there is no
  // in-app dialog that can stand in the way of either. The browser's own
  // question is the only one available; it is asked only while a hand exists.
  const casinoLive = useLiveSessionStore(s => s.activeMode === 'casinoSession')
  useEffect(() => {
    if (!casinoLive) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [casinoLive])
}
