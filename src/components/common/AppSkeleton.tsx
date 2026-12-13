import { useTranslation } from 'react-i18next'

/**
 * The app's outline, shown while the app itself is on the way.
 *
 * What a signed-in visitor saw on every reload was an empty black screen, then
 * a full-screen spinner for a fraction of a second, then the app — three
 * different screens for one load. A skeleton is the third of those drawn
 * early: the bar where the bar will be, a card where the plan will be, rows
 * where the rail will be. When the real screen arrives nothing moves, it
 * fills in.
 *
 * The geometry is the trainer's own and has to stay that way — the same
 * `h-14` bar with the same border and the same breakpoints as `NavBar` (tabs
 * from `md`, the menu button alone below it, the wordmark from 1400px), and
 * the body on the home screen's frame (`HomeOutline`): heading on the left,
 * the plan card under it, the rail beside it from `xl`. It used to draw a
 * centred title over one centred column, with tab bones from `sm`; nothing
 * landed where its bone was. A skeleton that is off is worse than none: it
 * turns the handover into a jump.
 *
 * It is the fallback of every `/app` route, not only of home. The rail is
 * drawn for the home address only; a drill or the awards page gets the
 * heading and one card, which is the most all of them share.
 *
 * No delay before it appears, unlike `AppLoader`. A spinner that flashes
 * reads as a stutter, which is why that one waits; an outline of the page
 * that is about to be there reads as the page, however briefly it shows.
 *
 * @param label - What is being waited for, for a screen reader; defaults to
 *   the generic "loading your training"
 */
export function AppSkeleton({ label }: { label?: string }) {
  const { t } = useTranslation()
  // `/app` itself, with or without a language prefix in front.
  const home = typeof window !== 'undefined' && /(^|\/)app\/?$/.test(window.location.pathname)
  return (
    <div
      className="app-canvas h-screen h-dvh flex flex-col overflow-hidden"
      role="status"
      aria-busy="true"
      aria-label={label ?? t('common.loadingTraining')}
      data-testid="app-skeleton"
    >
      <div
        className="h-14 shrink-0 flex items-center gap-4 px-4 border-b border-contrast/10"
        style={{ backgroundColor: 'var(--color-topbar)' }}
        aria-hidden
      >
        <span className="flex items-center gap-2.5 shrink-0">
          <span className="w-8 h-8 rounded-lg bg-gold/15 border border-gold/30" />
          <Bone className="hidden min-[1400px]:block h-7 w-[7.125rem] rounded" />
        </span>
        <div className="hidden md:flex items-center gap-1 shrink-0" data-testid="skeleton-tabs">
          {[104, 118, 112, 104, 118].map((w, i) => <Bone key={i} className="h-8 rounded-lg" style={{ width: w }} />)}
        </div>
        {/* The menu button: all the navigation there is below `md`, "More" beside the tabs above it. */}
        <Bone className="h-10 md:h-8 w-[5.5rem] rounded-lg shrink-0" data-testid="skeleton-menu" />
        <span className="ml-auto flex items-center gap-2">
          <Bone className="h-8 w-[5.5rem] rounded-lg" />
          <Bone className="h-8 w-8 rounded-lg" />
        </span>
      </div>

      <div className="flex-1 min-h-0 overflow-hidden px-4" aria-hidden>
        <HomeOutline rail={home} />
      </div>
    </div>
  )
}

/**
 * The home screen's frame as bones: the same wrapper widths, padding and
 * columns as `HomeScreen` + `TrainingPlan`, so the real parts land on them.
 * The side padding (`px-4`) is the caller's, as it is the home screen's.
 *
 * Also what the plan shows while the session history loads (`PlanGate`).
 *
 * @param rail - Draw the right-hand rail (from `xl`; stacked two to a row on
 *   a tablet), as on the home screen. Without it: the heading and the card.
 */
export function HomeOutline({ rail = false }: { rail?: boolean }) {
  return (
    <div className="w-full pb-4" data-testid="home-outline">
      <div className="w-full pt-5 md:pt-6">
        <div
          className={`w-full mx-auto grid gap-5 items-start max-w-3xl lg:max-w-5xl ${
            rail ? 'xl:max-w-[96rem] xl:gap-x-8 xl:grid-cols-[minmax(0,1fr)_clamp(21rem,25vw,26rem)]' : ''
          }`}
        >
          <div className="min-w-0">
            <Bone className="h-8 w-56 max-w-[70%] rounded-lg" />
            <div className="mt-3 flex flex-wrap gap-2">
              <Bone className="h-7 w-40 rounded-full" />
              <Bone className="h-7 w-52 rounded-full" />
            </div>
            <div className="surface rounded-2xl p-6 mt-5 min-h-[24rem]">
              <Bone className="h-3 w-32 rounded" />
              <Bone className="mt-4 h-7 w-2/3 rounded" />
              <Bone className="mt-4 h-4 w-full max-w-[34rem] rounded" />
              <Bone className="mt-2 h-4 w-4/5 max-w-[28rem] rounded" />
              <Bone className="mt-8 h-12 w-full max-w-[22rem] rounded-xl" />
              <div className="mt-6 space-y-3">
                <Bone className="h-10 w-full rounded-lg" />
                <Bone className="h-10 w-full rounded-lg" />
              </div>
            </div>
          </div>
          {rail && (
            <div className="min-w-0 grid gap-4 content-start md:grid-cols-2 xl:grid-cols-1">
              <div className="surface rounded-2xl p-5 h-56">
                <Bone className="h-12 w-12 rounded-full" />
                <Bone className="mt-4 h-4 w-1/2 rounded" />
                <Bone className="mt-3 h-3 w-3/4 rounded" />
              </div>
              <div className="surface rounded-2xl p-5 h-56">
                <Bone className="h-3 w-28 rounded" />
                <Bone className="mt-4 h-4 w-2/3 rounded" />
                <Bone className="mt-3 h-3 w-full rounded" />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/** One placeholder block. The pulse is CSS, so the reduced-motion reset in `index.css` stops it. */
function Bone({ className = '', style, ...rest }: { className?: string; style?: React.CSSProperties; 'data-testid'?: string }) {
  return <span className={`block bg-contrast/[0.07] animate-pulse ${className}`} style={style} {...rest} />
}
