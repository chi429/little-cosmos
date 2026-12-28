import { Plus, Trash2, Undo2, Wind } from 'lucide-react';
import { useId, useState } from 'react';
import { MISSIONS, hasGift } from '../../missions/catalog';
import { bringBack, changeStar, createSun, noMoreStars, removeChosenSun } from '../../app/actions';
import { focusStar } from '../../hooks/useFocusPlanet';
import { habitableZone } from '../../simulation/habitability';
import { lostWorlds } from '../../simulation/pull';
import { starKm } from '../../simulation/sizes';
import {
  MAX_STARS, STAR_INFO, WARMTH_LIMITS, brightnessFor, canResize, createStar, darkShare, fallsDark, heatStar, holeWeight, isAlone, isDark, isDarkSun, resizeSun, restStar, setGas, starRadius, starWarmth, sunsOf, warmthScale,
  type StarType, type Sun,
} from '../../simulation/stars';
import { useMissions } from '../../store/missionStore';
import { useUi } from '../../store/uiStore';
import { chosenSun, useUniverse } from '../../store/universeStore';
import { formatSpan, logScale } from '../../utils/math';
import { Button } from '../ui/Button';
import { Slider } from '../ui/Slider';
import { Toggle } from '../ui/Toggle';
import { HoleFacts } from './HoleFacts';
import { SkyColors } from './SkyColors';

/** A star in its own colour, drawn larger or smaller to match the real one. */
export function StarGlyph({ star, className }: { star: Sun; className?: string }) {
  const id = useId();
  const { color } = STAR_INFO[star.type];
  const r = Math.min(25, 5 + starRadius(star) * 4.2);
  // Gas on its way in shines, and its far side is seen over the top and underneath.
  if (star.gas)
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <g fill="none" strokeLinecap="round">
          <path d="M8 33C19 31 19 18 32 18S45 31 56 33" stroke="#e07a2c" strokeWidth="4.5" />
          <circle cx="32" cy="32" r={r + 2.6} stroke="#ffc47a" strokeWidth="4" />
          <circle cx="32" cy="32" r={r + 1} fill="#04060c" stroke="#fff0d6" strokeWidth="1.2" />
          <path d="M7 33.4Q32 38.6 57 33.4" stroke="#e07a2c" strokeWidth="4.2" />
          <path d="M19 34.6Q32 36.8 45 34.6" stroke="#ffe2b0" strokeWidth="2.6" />
        </g>
      </svg>
    );
  // Nothing to see of it but the dark, and the thin ring of starlight bent round it.
  if (isDarkSun(star))
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <circle cx="32" cy="32" r={r + 6} fill="none" stroke={color} strokeOpacity="0.16" strokeWidth="5" />
        <circle cx="32" cy="32" r={r + 3} fill="#04060c" stroke={color} strokeWidth="1.5" />
      </svg>
    );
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

/** A black hole's weight, which is all there is to choose about it. */
const holeSuns = (star: Sun) => Number(holeWeight(star).toPrecision(2));
const EARTHS_PER_SUN = 109;
/** A star's width, next to whichever familiar thing it is closest to. */
function starWidth({ type, size }: Sun): string {
  if (type === 'pulsar') return '24 km across';
  if (type === 'black-hole') return `${Math.round(starKm({ type, size }) * 2)} km across`;
  if (size < 0.05) return `${(size * EARTHS_PER_SUN).toFixed(1)}× Earth`;
  return `${size < 10 ? Number(size.toPrecision(2)) : Math.round(size)}× the Sun`;
}

/** Orbits of our own planets, in Suns' widths, that a swollen star would reach. */
const SWALLOWS = [['Mars', 328], ['Earth', 215], ['Venus', 155], ['Mercury', 83]] as const;

export function StarHeading({ star }: { star: Sun }) {
  return (
    <div className="min-w-0 flex-1 px-2">
      <h2 className="font-display text-[27px] leading-tight">{STAR_INFO[star.type].label}</h2>
      <p className="text-soft">{starWidth(star)}{isDarkSun(star) && `, as heavy as ${holeSuns(star)} Suns`}</p>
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
      <p className="mt-2 text-sm text-soft">{reason === 'story' ? `Others can join once ${MISSIONS[progress.missionId]!.title} is finished.` : COMPANY[suns.length - 1]}</p>
      {suns.length > 1 && (
        <Button tone="quiet" className="-ml-3 px-3 text-sm text-soft" icon={<Trash2 size={16} />} onClick={removeChosenSun}>Remove this star</Button>
      )}
    </section>
  );
}

const listed = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]);

/** The ring of dust round the star, and the worlds it was once. */
function DustRing() {
  const dark = useUniverse((s) => darkShare(s.star) > 0);
  const dust = useUniverse((s) => s.dust);
  const planets = useUniverse((s) => s.planets);
  const sweep = useUniverse((s) => s.sweepDust);
  const [asking, setAsking] = useState(false);
  if (!dust.length) return null;
  const lost = lostWorlds(dust, planets);
  const { length } = dust;
  return (
    <section aria-label="Dust ring">
      <h3 className="mb-1 text-lg">Dust ring</h3>
      <p className="text-sm text-soft" data-testid="dust-note">
        Made from {length > 5 ? `${length} worlds` : listed(dust.map((d) => d.world.name))}, pulled apart for coming too close.{' '}
        {dark
          ? 'Dust falls towards a black hole so fast that it rubs itself hot, and shines. It lights the worlds, but much of that light would really be X-rays, which are no good for anything alive.'
          : 'Real stars do this too: one called WASP-12 is slowly eating a giant world.'}
      </p>
      {lost.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1">
          {lost.map(({ world }) => (
            <li key={world.id} className="flex min-h-11 items-center gap-3 rounded-xl bg-raised pl-3">
              <span aria-hidden="true" className="size-5 shrink-0 rounded-full shadow-[inset_-4px_-4px_7px_rgb(4_6_12/0.6)]" style={{ background: world.color }} />
              <span className="min-w-0 flex-1 truncate">{world.name}</span>
              <Button tone="quiet" className="shrink-0 px-3 text-sm" icon={<Undo2 size={16} />} onClick={() => bringBack(world.id)}>Bring it back</Button>
            </li>
          ))}
        </ul>
      )}
      {asking ? (
        <div className="mt-1 flex items-center gap-1">
          <span className="mr-auto text-sm text-soft">{lost.length ? `${lost.length > 1 ? 'These worlds' : lost[0]!.world.name} can’t come back after that.` : 'Worlds that lost some of themselves will stay small.'}</span>
          <Button tone="quiet" className="px-3" onClick={() => setAsking(false)}>Keep</Button>
          <Button tone="danger" className="px-3" onClick={() => { setAsking(false); sweep(); }}>Sweep</Button>
        </div>
      ) : (
        <Button tone="quiet" className="-ml-3 px-3 text-sm text-soft" icon={<Wind size={16} />} onClick={() => setAsking(true)}>Sweep the dust away</Button>
      )}
    </section>
  );
}

export function StarControls() {
  const system = useUniverse((s) => s.star);
  const index = useUniverse((s) => s.starIndex);
  const star = useUniverse(chosenSun);
  const alone = isAlone(system);
  const dark = isDark(system);
  const hole = isDarkSun(star);
  const shining = sunsOf(system).some((s) => s.gas);
  const dusty = useUniverse((s) => s.dust.length > 0);
  const mode = useUniverse((s) => s.mode);
  const full = useMissions((s) => noMoreStars({ star: system, mode }, s.progress));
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
      <DustRing />
      <section aria-label="Kind of star">
        <h3 className="mb-2 text-lg">Kind of star</h3>
        <div className="-mx-1 grid grid-cols-3 gap-1">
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
          ? <Slider label={hole ? 'Weight' : 'Star size'} value={star.size} range={[least, most]} scale={logScale([[least, 0], [typical, 0.5], [most, 1]], 200)} display={hole ? `${holeSuns(star)} Suns · ${starWidth(star)}` : starWidth(star)} onChange={(size) => setStar(resizeSun(system, index, size))} />
          : <p className="text-sm text-soft">Pulsars are all about this small.</p>}
        {hole && <p className="text-sm text-soft">A black hole’s width goes with its weight: about 6 km for every Sun. Here it is drawn far larger, or there would be nothing to find.</p>}
        {hole && (
          <Toggle label="Glowing ring" checked={!!star.gas} onChange={(on) => setStar(setGas(system, index, on))}
            note={star.gas ? 'Gas going round it, rubbed so hot that it shines. A real one with nothing falling in is dark: turn this off to see.'
              : dusty && fallsDark(system) ? 'It has no gas of its own. What shines now is left of the worlds it pulled apart.'
              : 'It has nothing falling in, so it is dark. Most real ones are like this, and very hard to find.'} />
        )}
        {dark ? (
          <div data-testid="no-warm-zone">
            <h3 className="mb-1 text-lg">No warm zone</h3>
            <p className="text-sm text-soft">
              {alone ? 'A black hole gives' : 'Black holes give'} no light and no warmth, so nowhere here is mild enough for life.{' '}
              {shining ? 'The glowing gas lights the worlds, but much of that light would really be X-rays, which are no good for anything alive.' : 'The worlds keep to their orbits, only colder, with the far-off stars for light.'}
            </p>
            {sunsOf(system).length < MAX_STARS && (
              <Button className="mt-3 w-full" icon={<Plus size={17} />} disabled={full !== null} onClick={createSun}>Give it a partner</Button>
            )}
          </div>
        ) : (
          <div>
            <Slider label="Warm zone" value={warmth} range={WARMTH_LIMITS} scale={warmthScale} display={formatSpan(zone.inner, zone.outer)}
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
        )}
        {!dark && <p className="text-sm text-soft">A new star changes the climate of every world. Move them in or out to keep them mild.</p>}
      </section>
      {hole && <HoleFacts />}
      {skies && (
        <section aria-label="Night sky">
          <h3 className="mb-1 text-lg">Night sky</h3>
          <SkyColors className="-ml-1.5" />
        </section>
      )}
    </div>
  );
}
