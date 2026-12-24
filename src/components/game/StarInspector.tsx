import { Plus, Trash2, Undo2 } from 'lucide-react';
import { useId } from 'react';
import { hasGift } from '../../missions/catalog';
import { changeStar, createSun, noMoreStars, removeChosenSun } from '../../app/actions';
import { focusStar } from '../../hooks/useFocusPlanet';
import { habitableZone } from '../../simulation/habitability';
import {
  MAX_STARS, STAR_INFO, WARMTH_LIMITS, WARMTH_SCALE, brightnessFor, canResize, createStar, heatStar, isAlone, resizeSun, restStar, starRadius, starWarmth, sunsOf,
  type StarType, type Sun,
} from '../../simulation/stars';
import { useMissions } from '../../store/missionStore';
import { useUi } from '../../store/uiStore';
import { chosenSun, useUniverse } from '../../store/universeStore';
import { formatAu, logScale } from '../../utils/math';
import { Button } from '../ui/Button';
import { Slider } from '../ui/Slider';
import { SkyColors } from './SkyColors';

/** A star in its own colour, drawn larger or smaller to match the real one. */
export function StarGlyph({ star, className }: { star: Sun; className?: string }) {
  const id = useId();
  const { color } = STAR_INFO[star.type];
  const r = Math.min(25, 5 + starRadius(star) * 4.2);
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={`${id}h`}>
          <stop offset="0.3" stopColor={color} stopOpacity="0.55" /><stop offset="1" stopColor={color} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}s`}>
          <stop offset="0" stopColor="#fff" /><stop offset="0.45" stopColor={color} /><stop offset="1" stopColor={color} />
        </radialGradient>
      </defs>
      {star.type === 'pulsar' && <path d="M32 32 45 4l9 7zM32 32 19 60l-9-7z" fill={color} opacity="0.4" />}
      <circle cx="32" cy="32" r={Math.min(32, r * 1.6)} fill={`url(#${id}h)`} />
      <circle cx="32" cy="32" r={r} fill={`url(#${id}s)`} />
    </svg>
  );
}

const EARTHS_PER_SUN = 109;
/** A star's width, next to whichever familiar thing it is closest to. */
function starWidth({ type, size }: Sun): string {
  if (type === 'pulsar') return '24 km across';
  if (size < 0.05) return `${(size * EARTHS_PER_SUN).toFixed(1)}× Earth`;
  return `${size < 10 ? Number(size.toPrecision(2)) : Math.round(size)}× the Sun`;
}

/** Orbits of our own planets, in Suns' widths, that a swollen star would reach. */
const SWALLOWS = [['Mars', 328], ['Earth', 215], ['Venus', 155], ['Mercury', 83]] as const;

export function StarHeading({ star }: { star: Sun }) {
  return (
    <div className="min-w-0 flex-1 px-2">
      <h2 className="font-display text-[27px] leading-tight">{STAR_INFO[star.type].label}</h2>
      <p className="text-soft">{starWidth(star)}</p>
    </div>
  );
}

/** Something true about families of this many stars. */
const COMPANY = [
  'Nearly half of all stars like our Sun have at least one more for company. Give this one some, and they will circle each other.',
  'They circle each other, and every world goes round them both. The heavier one moves less.',
  'Our Sun’s nearest neighbours are a family of three as well: a close pair, and a small one circling far out.',
] as const;

/** The stars there are, to choose between, and room for more. */
function Company() {
  const system = useUniverse((s) => s.star);
  const index = useUniverse((s) => s.starIndex);
  const mode = useUniverse((s) => s.mode);
  const progress = useMissions((s) => s.progress);
  const suns = sunsOf(system);
  const reason = noMoreStars({ star: system, mode }, progress);
  return (
    <section aria-label="Stars in this system">
      <h3 className="mb-2 flex items-baseline justify-between text-lg">Stars<span className="text-sm text-soft tabular-nums">{suns.length} of {MAX_STARS}</span></h3>
      <div className="-mx-1 grid grid-cols-3 gap-1">
        {suns.map((sun, i) => (
          <button key={i} type="button" aria-pressed={i === index} aria-label={`Star ${i + 1}, ${STAR_INFO[sun.type].label}`} onClick={() => focusStar(i)}
            className={`flex flex-col items-center rounded-xl px-0.5 pt-1 pb-2 text-center text-[13px] leading-tight transition-colors ${i === index ? 'bg-raised-2' : 'text-soft hover:bg-raised hover:text-paper'}`}>
            <StarGlyph star={sun} className="size-12" />
            {STAR_INFO[sun.type].label}
          </button>
        ))}
        {suns.length < MAX_STARS && (
          <button type="button" disabled={reason !== null} onClick={createSun}
            className="flex flex-col items-center rounded-xl px-0.5 pt-1 pb-2 text-center text-[13px] leading-tight text-star transition-colors enabled:hover:bg-raised disabled:text-soft/50">
            <span className="grid size-12 place-items-center"><span className="grid size-9 place-items-center rounded-full border border-dashed border-current"><Plus size={18} /></span></span>
            Add a star
          </button>
        )}
      </div>
      <p className="mt-2 text-sm text-soft">{reason === 'story' ? 'The Red Giant is the story of one star. Others can join it once that is finished.' : COMPANY[suns.length - 1]}</p>
      {suns.length > 1 && (
        <Button tone="quiet" className="-ml-3 px-3 text-sm text-soft" icon={<Trash2 size={16} />} onClick={removeChosenSun}>Remove this star</Button>
      )}
    </section>
  );
}

export function StarControls() {
  const system = useUniverse((s) => s.star);
  const index = useUniverse((s) => s.starIndex);
  const star = useUniverse(chosenSun);
  const alone = isAlone(system);
  const setStar = useUniverse((s) => s.setStar);
  const skies = useMissions((s) => hasGift('sky', s.completed));
  const info = STAR_INFO[star.type];
  const warmth = starWarmth(system);
  const zone = habitableZone(undefined, warmth);
  // Step back from the star to see where the zone goes.
  const stepBack = () => { const { view, scope, setView } = useUi.getState(); if (view !== 'system' || scope !== 'chosen') setView('system', 'chosen'); };
  const swallowed = SWALLOWS.find(([, reach]) => star.size > reach)?.[0];
  const [least, typical, most] = info.size;
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-soft">{info.blurb}{swallowed && ` In place of our Sun, it would swallow ${swallowed}.`}</p>
      <Company />
      <section aria-label="Kind of star">
        <h3 className="mb-2 text-lg">Kind of star</h3>
        <div className="-mx-1 grid grid-cols-4 gap-1">
          {(Object.keys(STAR_INFO) as StarType[]).map((type) => (
            <button key={type} type="button" aria-pressed={type === star.type} onClick={() => changeStar(type)}
              className={`flex flex-col items-center rounded-xl px-0.5 pt-1 pb-2 text-center text-[13px] leading-tight transition-colors ${type === star.type ? 'bg-raised-2' : 'text-soft hover:bg-raised hover:text-paper'}`}>
              <StarGlyph star={createStar(type)} className="size-12" />
              {STAR_INFO[type].label}
            </button>
          ))}
        </div>
      </section>
      <section aria-label="Star size and warmth" className="flex flex-col gap-3">
        {canResize(star.type)
          ? <Slider label="Star size" value={star.size} range={[least, most]} scale={logScale([[least, 0], [typical, 0.5], [most, 1]], 200)} display={starWidth(star)} onChange={(size) => setStar(resizeSun(system, index, size))} />
          : <p className="text-sm text-soft">Pulsars are all about this small.</p>}
        <div>
          <Slider label="Warm zone" value={warmth} range={WARMTH_LIMITS} scale={WARMTH_SCALE} display={`${formatAu(zone.inner)} to ${formatAu(zone.outer)} AU`}
            onChange={(to) => setStar(heatStar(system, to))} onAdjustStart={stepBack} />
          <p data-testid="warm-zone" className="text-sm text-soft">
            {system.warmth === undefined
              ? alone ? 'Life can settle between these distances. Move the zone and the star’s heat changes to match.'
                : 'Life can settle between these distances, by the light of all the stars together. Move the zone and their heat changes to match.'
              : alone ? `For its warm zone to be here, a star needs ${brightnessFor(warmth)}.`
                : `For their warm zone to be here, these stars need ${brightnessFor(warmth)} between them.`}
          </p>
          {system.warmth !== undefined && (
            <Button tone="quiet" className="-ml-3 px-3 text-sm text-soft" icon={<Undo2 size={16} />} onClick={() => setStar(restStar(system))}>{alone ? 'Back to its own heat' : 'Back to their own heat'}</Button>
          )}
        </div>
        <p className="text-sm text-soft">A new star changes the climate of every world. Move them in or out to keep them mild.</p>
      </section>
      {skies && (
        <section aria-label="Night sky">
          <h3 className="mb-1 text-lg">Night sky</h3>
          <SkyColors className="-ml-1.5" />
        </section>
      )}
    </div>
  );
}
