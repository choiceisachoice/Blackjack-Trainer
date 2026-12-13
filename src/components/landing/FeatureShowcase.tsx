import { useTranslation } from 'react-i18next'
import type { ReactNode } from 'react'
import { Trophy, Wallet } from 'lucide-react'
import { Reveal } from './Reveal'
import {
  SpeedDrillVisual,
  TrendVisual,
  FeltTableVisual,
  DeviationChartVisual,
  BankrollVisual,
} from './FeatureVisuals'
import { LandingPhoto } from './LandingPhoto'
import { LANDING_PHOTOS } from './landing-photos'

/**
 * The landing's feature showcase, told as a progression rather than a grid of
 * equal cards: what the free tier already gives you, then what Pro opens up.
 *
 * The tier is carried by the *structure* — two labelled bands — instead of a
 * "PRO" sticker on individual cards. A badge reads as a restriction and makes
 * the reader assemble the offer themselves; a band states the deal plainly and
 * hands the visitor to the pricing section with the split already understood.
 */
export function FeatureShowcase() {
  const { t } = useTranslation()
  return (
    <div className="mt-12 flex flex-col gap-5">
      {/* ── Free ─────────────────────────────────────────────── */}
      <Reveal>
        <BandHead
          label={t('landing.showcase.freeLabel')}
          headline={t('landing.showcase.freeHead')}
          sub={t('landing.showcase.freeSub')}
        />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Two columns wide from lg: words left, the cards right. Stacked
              the tile's right half stayed empty. */}
          <Tile className="lg:col-span-2 lg:flex lg:items-center lg:justify-between lg:gap-10">
            <div className="min-w-0"><TileText
              title={t('landing.showcase.t1title')}
              body={t('landing.showcase.t1body')}
            /></div>
            <div className="mt-6 lg:mt-0 lg:shrink-0 lg:pr-6 xl:pr-12"><SpeedDrillVisual /></div>
          </Tile>

          <Tile>
            <TileText
              title={t('landing.showcase.t2title')}
              body={t('landing.showcase.t2body')}
            />
            <div className="mt-6"><TrendVisual /></div>
          </Tile>

          <Strip
            icon={<Trophy size={20} />}
            title={t('landing.showcase.t3title')}
            body={t('landing.showcase.t3body')}
          />
        </div>
      </Reveal>

      {/* ── Pro ──────────────────────────────────────────────── */}
      <Reveal delay={0.06}>
        <div className="rounded-3xl border border-gold/25 p-5 md:p-6 bg-surface">
          <BandHead
            label={t('landing.showcase.proLabel')}
            gold
            headline={t('landing.showcase.proHead')}
            sub={t('landing.showcase.proSub')}
          />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Tile className="lg:col-span-2 flex flex-col">
              {/* The words, and beside them the real table the drawing below
                  is of: photo first, trainer second, so "this is what it
                  simulates" needs no sentence. Side by side from md, where
                  the photo fills the room the short text leaves; stacked on
                  a phone. Cropped to 2:1 everywhere (the 3:2 frame made the
                  header twice as tall as its text), keeping the dealer's
                  hands and the cards. */}
              <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
                <div className="min-w-0"><TileText
                  title={t('landing.showcase.t4title')}
                  body={t('landing.showcase.t4body')}
                /></div>
                <CasinoPhoto />
              </div>
              <div className="mt-6 flex-1"><FeltTableVisual phoneCloseUp /></div>
            </Tile>

            <Tile className="flex flex-col">
              <TileText
                title={t('landing.showcase.t5title')}
                body={t('landing.showcase.t5body')}
              />
              <div className="mt-6 flex-1 min-h-0"><DeviationChartVisual fill /></div>
            </Tile>

            <Strip
              icon={<Wallet size={20} />}
              title={t('landing.showcase.t6title')}
              body={t('landing.showcase.t6body')}
              aside={<BankrollVisual />}
            />
          </div>
        </div>
      </Reveal>
    </div>
  )
}

/**
 * A real casino table, captioned as the original the drawing below copies.
 *
 * `sizes` follows the figure's width, measured: the full tile below md
 * (viewport less 136px of section, band and tile padding — 254px on a
 * 390px phone), then a fixed column of 13rem / 15rem, which the fluid root
 * size makes 228px (768–1279) and 262–300px (1280 up). A 3× phone thus
 * takes the 800px file, as does a desktop at 1×.
 */
function CasinoPhoto() {
  const { t } = useTranslation()
  return (
    <figure className="shrink-0 md:w-52 xl:w-60" data-testid="casino-photo">
      <LandingPhoto
        photo={LANDING_PHOTOS.dealerCards}
        alt={t('landing.photos.casinoAlt')}
        sizes="(min-width: 1280px) 300px, (min-width: 768px) 230px, calc(100vw - 136px)"
        position="50% 70%"
        className="block w-full h-auto aspect-[2/1] object-cover rounded-xl border border-gold/15"
      />
      <figcaption className="mt-2 text-xs text-content/60">{t('landing.photos.casinoCaption')}</figcaption>
    </figure>
  )
}

/** Band label + headline, introducing what this tier covers. */
function BandHead({ label, headline, sub, gold = false }: {
  label: string
  headline: string
  sub: string
  gold?: boolean
}) {
  return (
    <div className="mb-5 flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
      <span className={`text-[0.75rem] font-extrabold tracking-[0.16em] uppercase rounded-full px-2.5 py-1 ${
        gold
          ? 'text-on-gold bg-gradient-to-b from-gold-bright to-gold'
          : 'text-content/60 bg-contrast/8 border border-contrast/12'
      }`}>
        {label}
      </span>
      <h3 className="text-xl md:text-2xl font-bold tracking-tight">{headline}</h3>
      <p className="text-sm text-content/50 basis-full sm:basis-auto">{sub}</p>
    </div>
  )
}

/** A showcase tile: text on top, a product glimpse underneath. */
function Tile({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`surface rounded-2xl p-[22px] ${className}`}>{children}</div>
}

function TileText({ title, body }: { title: string; body: string }) {
  return (
    <>
      <h4 className="text-base font-bold">{title}</h4>
      <p className="mt-2 text-sm text-content/60 leading-relaxed max-w-[42ch]">{body}</p>
    </>
  )
}

/** A wide, short tile — breaks the grid's rhythm so nothing reads as a uniform row. */
function Strip({ icon, title, body, aside }: {
  icon: ReactNode
  title: string
  body: string
  aside?: ReactNode
}) {
  return (
    <div className="surface rounded-2xl p-[22px] lg:col-span-3 flex items-center gap-5">
      <span className="grid place-items-center w-11 h-11 rounded-xl shrink-0
        bg-gold/12 border border-gold/20 text-gold">
        {icon}
      </span>
      <div className="min-w-0">
        <h4 className="text-base font-bold">{title}</h4>
        <p className="mt-1 text-sm text-content/60 leading-relaxed">{body}</p>
      </div>
      {aside && <div className="ml-auto hidden md:block">{aside}</div>}
    </div>
  )
}
