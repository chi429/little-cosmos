import { ArrowDownToDot, Cloud, Droplets, Eclipse, Footprints, Minus, Moon, Orbit, Plus, Ruler, Sparkles, Sprout, Sun, Trash2, Undo2, Wind, ZoomIn } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { addWaterTo, bringBack, castShadow, moveToSafety, moveWorld, removeWorld, seedLifeOn, sendMoonIn, showNight, thickenAirOn, toggleSizes } from '../../app/actions';
import { canUseBasket, expectedOn, goDown, isTheirStory, setQuiet } from '../../app/wildlife';
import { useMissionStep } from '../../hooks/useMissionStep';
import { KINDS, belongs } from '../../simulation/creatures';
import { hasMet, pageOf } from '../../simulation/fieldGuide';
import {
  ENVIRONMENT_COPY, LIFE_MIN_C, environmentNote, environmentState, habitabilityScore, habitableZone, surfaceTemperature,
} from '../../simulation/habitability';
import {
  LIMITS, MAX_MOONS, MAX_NAME, MOON_SCALE, NEAR_SCALE, SIZE_SCALE, TYPE_INFO, compareSize, distanceScale, familiarSizes, hasGround, isGiant, missionScale, moonLook, moonName, radiusKm,
  restyleMoon, sceneRadius, tiltDegrees,
} from '../../simulation/planetFactory';
import { partnerWanted } from '../../missions/catalog';
import { isStillSecret } from '../../missions/deepSky';
import { FAMILIAR_DISTANCES, distanceNote } from '../../simulation/farAway';
import { partnerOf } from '../../simulation/harmony';
import { moonMotion } from '../../simulation/moons';
import { dustOf, pullOn } from '../../simulation/pull';
import { madeFrom, ringBands, ringEdges } from '../../simulation/rings';
import { FIRST_LIGHT, MAX_WATER_FOR_LIGHTS, canAddWater, canSeedLife, canThickenAir, supportsLife } from '../../simulation/terraforming';
import { useMissions } from '../../store/missionStore';
import { useAnimalsOut, useSettings } from '../../store/settingsStore';
import { useUi } from '../../store/uiStore';
import { useUniverse, useWarmth } from '../../store/universeStore';
import type { EnvironmentState, Planet, PlanetType } from '../../types/planet';
import { formatDistance, kmWide, type Scale } from '../../utils/math';
import { Button, IconButton } from '../ui/Button';
import { PlanetPortrait } from '../ui/PlanetPortrait';
import { Slider, trackPosition } from '../ui/Slider';
import { Toggle } from '../ui/Toggle';
import { EggTray } from './EggTray';
import { LandscapeControls } from './LandscapeControls';
import { LookInside } from './LookInside';
import { MusicControls } from './MusicControls';

const STATE_COLOR: Record<EnvironmentState, string> = {
  'too-hot': 'text-hot', 'too-cold': 'text-cold', frozen: 'text-cold', barren: 'text-soft',
  'potentially-habitable': 'text-star', habitable: 'text-leaf', 'life-detected': 'text-leaf', thriving: 'text-leaf',
};
const SWATCHES: Record<PlanetType, string[]> = {
  rocky: ['#a8765a', '#c2602f', '#8d8478', '#b99b6b', '#6f5a6b', '#7a8a86'],
  ocean: ['#8a9a5e', '#b59a66', '#6f8f78', '#a3705a', '#8c8794', '#c4b08a'],
  gas: ['#dcb57e', '#c98a6b', '#8fb0c9', '#a99bc4', '#d3a3a0', '#9db59a'],
  ice: ['#cfe6ee', '#b7cfe6', '#d9d6e6', '#c4e3d8', '#e8e0d2', '#a9bccb'],
  dwarf: ['#c9a88a', '#b98c6c', '#a8a29a', '#d8c3a0', '#9c7f86', '#8f9aa3'],
  'hot-jupiter': ['#b5523a', '#c9722f', '#8a3b52', '#4a63b0', '#7a4a8c', '#a88a6a'],
  'super-saturn': ['#cfa27a', '#c98a6b', '#a7b3c4', '#b69ac0', '#c9b98a', '#9fb39a'],
  'ice-giant': ['#4f8fd0', '#6fc3cf', '#3f66c4', '#7fb4e0', '#5fb39a', '#8a86d6'],
  bloom: ['#8fa06a', '#a08a72', '#7f94a0', '#b08a8a', '#9a9a5e', '#77907c'],
  aurora: ['#a9b8a8', '#8fa3a8', '#b4a98f', '#8d95a8', '#a8918f', '#7f9484'],
  lantern: ['#6f7f9c', '#7d7a8f', '#86937f', '#a08d78', '#5f7f86', '#8f8a80'],
  pearl: ['#e3d6dc', '#d3dfea', '#ecdcc2', '#cfe3d8', '#dccbea', '#cbc6cf'],
  crystal: ['#a98cf0', '#6fd3d8', '#f093b0', '#f0c264', '#78d79c', '#d5e2f2'],
  reef: ['#e8cfa4', '#d9a77e', '#c9d3a8', '#e6b3a0', '#b9c4bd', '#a98f7c'],
};

/** A lagoon, the deep, algae, a rose lake and one from a dream. */
const WATER_SWATCHES = ['#12a5a0', '#2450b8', '#3f8f3a', '#e0709a', '#7a4fc0'];
/** What water looks like when it is left alone. */
const PLAIN_WATER = '#1c6f8c';

const MOON_SWATCHES = ['#c9c2b8', '#d9825a', '#e0c25e', '#6fb1d8', '#c68ad0'];

/** Colour the distance track by the climate a world would have there. */
function climateTrack(atmosphere: number, warmth: number, scale: Scale) {
  const at = (d: number) => trackPosition(d, LIMITS.distance, scale);
  const z = habitableZone(atmosphere, warmth);
  return `linear-gradient(90deg, #b9583a, #8a5a44 ${at(z.inner)}, var(--color-leaf) ${at(z.inner)}, var(--color-leaf) ${at(z.outer)}, #3f5f86 ${at(z.outer)}, #324766)`;
}

function useOrbitTuning() {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => { clearTimeout(timer.current); useUi.getState().setTuningOrbit(false); }, []);
  return {
    start: () => {
      clearTimeout(timer.current);
      const ui = useUi.getState();
      if (!ui.tuningOrbit) ui.setTuningOrbit(true);
      if (ui.view !== 'system' || ui.scope !== 'chosen') ui.setView('system', 'chosen'); // step back to see the whole orbit
      timer.current = setTimeout(() => useUi.getState().setTuningOrbit(false), 4000);
    },
    end: () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => useUi.getState().setTuningOrbit(false), 1400);
    },
  };
}

/** Shows a world's axis while its tilt is being set, from close enough to see it lean. */
function useTiltTuning() {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => { clearTimeout(timer.current); useUi.getState().setTuningTilt(false); }, []);
  const hideAfter = (ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => useUi.getState().setTuningTilt(false), ms);
  };
  return {
    start: () => {
      const ui = useUi.getState();
      if (!ui.tuningTilt) ui.setTuningTilt(true);
      if (ui.view !== 'planet') ui.setView('planet');
      hideAfter(4000);
    },
    end: () => hideAfter(1400),
  };
}

export function NameField({ id, name: current, label, onRename }: { id: string; name: string; label: string; onRename: (name: string) => void }) {
  const [draft, setDraft] = useState(current);
  useEffect(() => setDraft(current), [id, current]);
  const commit = () => {
    const name = draft.trim();
    if (name) onRename(name);
    else setDraft(current);
  };
  return (
    <input
      aria-label={label}
      value={draft}
      maxLength={MAX_NAME}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      className="h-11 w-full min-w-0 rounded-lg border border-transparent bg-transparent px-2 font-display text-[27px] leading-none hover:border-line focus:border-star focus:outline-none"
    />
  );
}

export function PlanetHeading({ planet }: { planet: Planet }) {
  const unlocked = useMissions((s) => s.unlocked);
  const changeType = useUniverse((s) => s.changeType);
  const update = useUniverse((s) => s.updatePlanet);
  return (
    <div className="min-w-0 flex-1">
      <NameField id={planet.id} name={planet.name} label="Planet name" onRename={(name) => update(planet.id, { name })} />
      <select
        aria-label="Planet type"
        value={planet.type}
        onChange={(e) => changeType(planet.id, e.target.value as PlanetType)}
        className="field-sizing-content h-11 max-w-full rounded-lg border border-transparent bg-ink px-1.5 text-soft hover:border-line hover:text-paper"
      >
        {(Object.keys(TYPE_INFO) as PlanetType[]).map((t) => (
          <option key={t} value={t} disabled={!unlocked.includes(t) && t !== planet.type}>
            {TYPE_INFO[t].label}{unlocked.includes(t) ? '' : ' (locked)'}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Conditions({ planet }: { planet: Planet }) {
  const warmth = useWarmth();
  const state = environmentState(planet, warmth);
  const score = habitabilityScore(planet, warmth);
  const { label } = ENVIRONMENT_COPY[state];
  return (
    <section aria-label="Conditions">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className={`font-display text-xl leading-tight ${STATE_COLOR[state]}`} data-testid="env-state">{label}</p>
          <p className="mt-1 text-sm text-soft">{environmentNote(planet, warmth)}</p>
        </div>
        <p className="font-display text-[34px] leading-none tabular-nums" data-testid="temperature">
          {Math.round(surfaceTemperature(planet, warmth))}°<span className="text-xl">C</span>
        </p>
      </div>
      <div className="mt-3">
        <div className="flex justify-between text-sm">
          <span className="text-soft">Habitability</span>
          <span className="tabular-nums"><span data-testid="habitability">{score}</span> of 100</span>
        </div>
        <div className="mt-1.5 h-[5px] overflow-hidden rounded-full bg-raised-2" role="meter" aria-label="Habitability" aria-valuenow={score} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full origin-left rounded-full bg-leaf transition-transform duration-500" style={{ transform: `scaleX(${score / 100})` }} />
        </div>
      </div>
    </section>
  );
}

/** What the star has done to a world that went too close, and the way out of it. */
function StarPull({ planet }: { planet: Planet }) {
  const taken = useUniverse((s) => dustOf(s.dust, planet.id)?.taken ?? 0);
  const paused = useUniverse((s) => s.paused);
  const pulling = pullOn(planet) > 0;
  if (!pulling && !taken) return null;
  const share = `${Math.max(1, Math.round(taken * 100))}%`;
  return (
    <section aria-label="The star’s pull" className="settle rounded-xl bg-raised p-3">
      <p className={`font-display text-lg leading-tight ${pulling ? 'text-hot' : ''}`}>{pulling ? 'The star is pulling it apart' : `The star took ${share} of it`}</p>
      {pulling && (
        <div className="mt-2 h-[5px] overflow-hidden rounded-full bg-raised-2" role="meter" aria-label="Turned to dust" aria-valuenow={Math.round(taken * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full origin-left rounded-full bg-hot transition-transform duration-300" style={{ transform: `scaleX(${taken})` }} />
        </div>
      )}
      <p className="mt-2 text-sm text-soft">
        {!pulling ? 'What is left is a world again, only smaller.'
          : paused ? 'Time is paused, so it is holding together for now.'
          : `Its near side is pulled harder than its far side, more than it can stand. ${share} of it is dust already.`}
      </p>
      {pulling
        ? <Button className="mt-2 w-full bg-raised-2 enabled:hover:bg-line" icon={<Undo2 size={17} />} onClick={() => moveToSafety(planet.id)}>Move it to safety</Button>
        : <Button className="mt-2 w-full bg-raised-2 enabled:hover:bg-line" icon={<Sparkles size={17} />} onClick={() => bringBack(planet.id)}>Put it back together</Button>}
    </section>
  );
}

/** Who lives here, once somebody does. They are only called by name once the player has met them. */
function Residents({ planet: { id, type, nests } }: { planet: Planet }) {
  const discoveries = useMissions((s) => s.discoveries);
  const secret = useMissions((s) => isStillSecret(s.progress, id));
  const here = nests?.filter((n) => belongs(n.kind, type)) ?? [];
  if (!here.length || secret) return null;
  const home = new Map<string, number>();
  for (const { kind, raised, stage } of here) {
    if (stage === 'egg') continue;
    const { id: sort, many } = pageOf(kind, raised);
    const who = hasMet(sort, discoveries) ? `${KINDS[kind].family}| of ${many}` : `${KINDS[kind].family}|`;
    home.set(who, (home.get(who) ?? 0) + 1);
  }
  const eggs = here.filter((n) => n.stage === 'egg').length;
  const parts = [...[...home].map(([who, n]) => (n > 1 ? `${n} ${who.replace('|', 's')}` : `a ${who.replace('|', '')}`)), ...(eggs ? [eggs > 1 ? `${eggs} eggs` : 'an egg'] : [])];
  return <p className="mt-1 text-sm text-soft" data-testid="residents">Living here: {parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]}.</p>;
}

/** Who lives here, and a switch for anybody who would rather have the place to themselves. Only a world with somebody on it, or on the way, has one. */
function Company({ planet }: { planet: Planet }) {
  const out = useAnimalsOut(planet);
  const everywhere = useSettings((s) => s.showAnimals);
  const story = useMissions((s) => isTheirStory(s.progress, planet.id));
  const lived = !!planet.nests?.some((n) => belongs(n.kind, planet.type));
  if (story) return out ? <Residents planet={planet} /> : null;
  return (
    <>
      {out && <Residents planet={planet} />}
      {planet.quiet && <p className="mt-1 text-sm text-soft" data-testid="residents">Nobody lives here, because you asked for quiet.{lived ? ' Its families are asleep, right where you left them.' : ''}</p>}
      {(planet.quiet || lived || expectedOn(planet).length > 0) && (
        <Toggle label="Creatures here" note={everywhere ? undefined : 'Animals are off in Settings.'} checked={out} onChange={(on) => setQuiet(planet.id, !on)} />
      )}
    </>
  );
}

/** What there is to do on worlds with no ground: giants, which are cloud all the way down, and crystals. */
function Visit({ planet }: { planet: Planet }) {
  const warmth = useWarmth();
  const completed = useMissions((s) => s.completed);
  const discoveries = useMissions((s) => s.discoveries);
  const animals = useAnimalsOut(planet);
  if (hasGround(planet.type)) return null;
  return (
    <section aria-label="Visit">
      <Company planet={planet} />
      <Button className="mt-2 w-full" icon={isGiant(planet.type) ? <Cloud size={17} /> : <Footprints size={17} />} onClick={() => goDown()}>{isGiant(planet.type) ? 'Go down into the clouds' : 'Go down'}</Button>
      <LookInside planet={planet} />
      {animals && canUseBasket(planet, warmth, completed, discoveries) && <EggTray planet={planet} className="mt-3 rounded-xl bg-raised/50 p-2" />}
    </section>
  );
}

/** Where a settled world is on its way from dark to fully lit. */
function lightsNote({ lights, water }: Planet) {
  if (lights >= 1) return 'Lights shine all across its night side.';
  if (water > MAX_WATER_FOR_LIGHTS) return 'The sea covers every island, so lights have nowhere to shine from.';
  if (lights < FIRST_LIGHT) return 'Life has settled everywhere it can. Watch for lights on its night side.';
  return lights < 0.4 ? 'Lights are following the shore.' : 'Lights are spreading inland and joining up.';
}

function Terraforming({ planet, guide, aside }: { planet: Planet; guide: boolean; aside: boolean }) {
  const warmth = useWarmth();
  const water = canAddWater(planet, warmth);
  const life = canSeedLife(planet, warmth);
  const air = canThickenAir(planet, warmth);
  const cold = surfaceTemperature(planet, warmth) < LIFE_MIN_C;
  const thickening = planet.airTarget > planet.atmosphere + 0.005;
  const paused = useUniverse((s) => s.paused);
  const night = useUi((s) => s.night && s.view === 'planet');
  const filling = planet.waterTarget > planet.water + 0.005;
  const growing = planet.lifeSeeded && planet.life < 1;
  const completed = useMissions((s) => s.completed);
  const discoveries = useMissions((s) => s.discoveries);
  const animals = useAnimalsOut(planet);
  if (!hasGround(planet.type)) return null;
  const message = paused && (filling || growing || thickening)
    ? 'Time is paused. Press play to let it unfold.'
    : filling ? `Oceans forming, ${Math.round(planet.water * 100)}% covered.`
    : thickening ? `The air is thickening, ${Math.round(planet.atmosphere * 100)}% dense.`
    : planet.lights > 0 && !supportsLife(planet, warmth) ? 'Its lights are going out. Give life what it needs and they will return.'
    : growing ? `Life is spreading, ${Math.round(planet.life * 100)}% settled.`
    : planet.life >= 1 ? lightsNote(planet)
    : cold ? (air.ok ? 'Thicker air would keep more warmth.' : air.reason)
    : !water.ok && planet.water < 0.3 ? water.reason
    : !life.ok ? life.reason : 'Ready for life.';
  return (
    <section aria-label="Terraforming" className={guide ? 'guide -m-2 p-2' : ''}>
      {/* Only a cold world has a use for it, so only a cold world shows it. */}
      {cold && air.ok && <Button icon={<Wind size={17} />} tone={aside ? 'plain' : 'primary'} className="mb-2 w-full" onClick={() => thickenAirOn(planet.id)}>Thicken air</Button>}
      <div className="grid grid-cols-2 gap-2">
        <Button icon={<Droplets size={17} />} disabled={!water.ok} tone={water.ok ? 'primary' : 'plain'} className="px-2" onClick={() => addWaterTo(planet.id)}>Add water</Button>
        <Button icon={<Sprout size={17} />} disabled={!life.ok} tone={life.ok ? 'primary' : 'plain'} className="px-2" onClick={() => seedLifeOn(planet.id)}>Seed life</Button>
      </div>
      <p className="mt-2 text-sm text-soft" aria-live="polite">{message}</p>
      <Company planet={planet} />
      <Button className="mt-2 w-full" icon={<Footprints size={17} />} onClick={() => goDown()}>Go down</Button>
      <LookInside planet={planet} />
      {planet.life > 0.1 && (
        <Button tone="quiet" className="mt-1 -ml-3 px-3 text-sm" icon={night ? <Sun size={16} /> : <Moon size={16} />} onClick={() => showNight(planet.id, !night)}>
          {night ? 'See its day side' : 'See its night side'}
        </Button>
      )}
      {animals && canUseBasket(planet, warmth, completed, discoveries) && <EggTray planet={planet} className="mt-3 rounded-xl bg-raised/50 p-2" />}
    </section>
  );
}

export function ColourField({ legend, prefix, colors, value, plain, onChange }: {
  legend: string;
  /** Names each swatch, e.g. "Colour #a8765a". */
  prefix: string;
  colors: string[];
  value: string;
  /** The colour it has by nature, offered first, for things that needn't be given one. */
  plain?: { color: string; chosen: boolean; onChoose: () => void };
  onChange: (color: string) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-soft">{legend}</legend>
      <div className="-mx-1.5 flex flex-wrap">
        {plain && (
          <button type="button" aria-label={`Natural ${prefix.toLowerCase()}`} title="Natural" aria-pressed={plain.chosen} onClick={plain.onChoose} className="grid size-11 place-items-center rounded-full">
            <span className={`size-7 rounded-full transition-shadow ${plain.chosen ? 'shadow-[0_0_0_3px_var(--color-ink),0_0_0_5px_var(--color-paper)]' : ''}`} style={{ background: `linear-gradient(135deg, #3fa3a0, ${plain.color} 45%, #0c2f52)` }} />
          </button>
        )}
        {colors.map((c) => (
          <button
            key={c} type="button" aria-label={`${prefix} ${c}`} aria-pressed={value === c}
            onClick={() => onChange(c)} className="grid size-11 place-items-center rounded-full"
          >
            <span className={`size-7 rounded-full transition-shadow ${value === c ? 'shadow-[0_0_0_3px_var(--color-ink),0_0_0_5px_var(--color-paper)]' : ''}`} style={{ background: c }} />
          </button>
        ))}
        <label className="grid size-11 place-items-center" title={`Custom ${prefix.toLowerCase()}`}>
          <span className="relative grid size-7 place-items-center overflow-hidden rounded-full border border-dashed border-soft text-soft focus-within:outline-2 focus-within:outline-star">
            <Plus size={14} />
            <input type="color" aria-label={`Custom ${prefix.toLowerCase()}`} value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
          </span>
        </label>
      </div>
    </fieldset>
  );
}

const kmAcross = (radius: number) => `${kmWide(radius)} across`;

/** Size in real terms, with worlds the player knows as shortcuts. */
function WorldSize({ planet }: { planet: Planet }) {
  const update = useUniverse((s) => s.updatePlanet);
  const km = radiusKm(planet.radius);
  const comparing = useUi((s) => s.view === 'sizes' || s.realSizes);
  const set = (radius: number) => update(planet.id, { radius });
  return (
    <div>
      <Slider label="Size" value={planet.radius} range={LIMITS.radius} scale={SIZE_SCALE} display={kmAcross(km)} onChange={set} />
      <p className="text-sm text-soft" data-testid="size-note">{compareSize(km)}</p>
      <div className="-mx-2 flex flex-wrap" role="group" aria-label="Match a real world">
        {familiarSizes(planet.type).map(({ name, km: like }) => {
          const same = Math.abs(like / km - 1) < 0.02;
          return (
            <button key={name} type="button" aria-label={`As big as ${name}`} aria-pressed={same} onClick={() => set(sceneRadius(like))}
              className={`min-h-11 min-w-11 rounded-xl px-2 text-sm transition-colors ${same ? 'text-star' : 'text-soft hover:bg-raised hover:text-paper'}`}>
              {name.replace('our ', '')}
            </button>
          );
        })}
      </div>
      {!comparing && (
        <Button tone="quiet" className="-ml-3 px-3 text-sm" icon={<Ruler size={16} />} onClick={toggleSizes}>Compare real sizes</Button>
      )}
    </div>
  );
}

/** The rings switch, and what they are made of once moons have gone into them. */
function Rings({ planet }: { planet: Planet }) {
  const update = useUniverse((s) => s.updatePlanet);
  const bands = ringBands(planet);
  const from = madeFrom(planet);
  const edges = ringEdges(bands);
  const stripes = bands.map((b, i) => `${b.color ?? planet.color} ${(edges[i - 1] ?? 0) * 100}% ${edges[i]! * 100}%`);
  return (
    <div>
      <Toggle label="Rings" checked={planet.rings} onChange={(rings) => update(planet.id, { rings })} />
      {planet.rings && from && (
        <div className="pb-1">
          <div aria-hidden="true" className="h-2 rounded-full" style={{ background: `linear-gradient(90deg, ${stripes.join(', ')})` }} />
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="min-w-0 text-soft wrap-break-word" data-testid="ring-note">Made from {from}</span>
            <Button tone="quiet" className="-mr-3 shrink-0 px-3 text-sm text-soft" onClick={() => update(planet.id, { ringBands: [] })}>Use plain rings</Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Moons start without a name of their own, so this one may be left empty. The label beside the moon follows every letter. */
function MoonName({ planet, moon }: { planet: Planet; moon: number }) {
  const update = useUniverse((s) => s.updatePlanet);
  const name = planet.moonLooks[moon]?.name ?? '';
  const rename = (to: string) => update(planet.id, { moonLooks: restyleMoon(planet, moon, { name: to || undefined }) });
  return (
    <label className="block">
      <span className="text-soft">Name</span>
      <input
        aria-label={`Moon ${moon + 1} name`} placeholder={`Moon ${moon + 1}`} value={name} maxLength={MAX_NAME} autoComplete="off" enterKeyHint="done"
        onChange={(e) => rename(e.target.value)}
        onBlur={() => { if (name !== name.trim()) rename(name.trim()); }}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        className="mt-1 h-11 w-full min-w-0 rounded-lg border border-line bg-ink px-3 font-display text-xl leading-none placeholder:text-soft/60 hover:border-soft/50 focus:border-star focus:outline-none"
      />
    </label>
  );
}

function Moons({ planet, guide }: { planet: Planet; guide: boolean }) {
  const update = useUniverse((s) => s.updatePlanet);
  const moon = useUi((s) => s.moon);
  const falling = useUi((s) => s.falling);
  const setMoon = useUi((s) => s.setMoon);
  useEffect(() => () => setMoon(null), [planet.id, setMoon]);
  const set = (patch: Partial<Planet>) => update(planet.id, patch);
  const open = moon !== null && moon < planet.moons ? moon : null;
  const look = open === null ? null : moonLook(planet, open);
  const choose = (i: number) => {
    if (open === i) return setMoon(null);
    setMoon(i);
    const ui = useUi.getState();
    if (ui.view !== 'planet') ui.setView('planet');
  };
  const remove = () => {
    if (open === planet.moons - 1) setMoon(null);
    set({ moons: planet.moons - 1 });
  };
  return (
    <div className={guide ? 'guide -m-2 p-2' : ''}>
      <div className="flex min-h-11 items-center justify-between">
        <span className="text-soft">Moons</span>
        <div className="flex items-center rounded-xl bg-raised">
          <IconButton label="Remove a moon" disabled={planet.moons === 0} className="disabled:opacity-35" onClick={remove}><Minus size={16} /></IconButton>
          <span className="w-6 text-center tabular-nums" data-testid="moon-count">{planet.moons}</span>
          <IconButton label="Add a moon" disabled={planet.moons === MAX_MOONS} className="disabled:opacity-35" onClick={() => set({ moons: planet.moons + 1 })}><Plus size={16} /></IconButton>
        </div>
      </div>
      {planet.moons > 0 && (
        <div className="-mx-1 flex flex-wrap items-center" role="group" aria-label="Moons to customise">
          {Array.from({ length: planet.moons }, (_, i) => {
            const m = moonLook(planet, i);
            return (
              <button key={i} type="button" aria-label={moonName(planet, i)} title={moonName(planet, i)} aria-pressed={open === i} onClick={() => choose(i)}
                className={`grid size-12 place-items-center rounded-xl transition-colors ${open === i ? 'bg-raised-2' : 'hover:bg-raised'}`}>
                <span className="rounded-full shadow-[inset_-4px_-4px_7px_rgb(4_6_12/0.6)]" style={{ width: 10 + m.size * 90, height: 10 + m.size * 90, background: m.color }} />
              </button>
            );
          })}
          {!look && <span className="ml-1 text-sm text-soft">Pick a moon to name or change it.</span>}
        </div>
      )}
      {look && open !== null && (
        <div className="mt-2 flex flex-col gap-2 rounded-xl bg-raised p-3">
          <MoonName planet={planet} moon={open} />
          <Slider label={`${moonName(planet, open)} size`} value={look.size} range={LIMITS.moonSize} scale={MOON_SCALE}
            display={kmAcross(look.size * radiusKm(planet.radius))}
            onChange={(size) => set({ moonLooks: restyleMoon(planet, open, { size }) })} />
          <ColourField legend={`${moonName(planet, open)} colour`} prefix="Moon colour" colors={MOON_SWATCHES} value={look.color}
            onChange={(color) => set({ moonLooks: restyleMoon(planet, open, { color }) })} />
          {falling === open
            ? <Button icon={<Undo2 size={17} />} className="bg-raised-2 enabled:hover:bg-line" onClick={() => moonMotion.release()}>Let it go</Button>
            : (
              <div className="grid grid-cols-[1.3fr_1fr] gap-2">
                <Button icon={<Eclipse size={17} />} className="bg-raised-2 px-2 text-sm enabled:hover:bg-line" onClick={() => castShadow(planet.id, open, true)}>Cast a shadow</Button>
                <Button icon={<ArrowDownToDot size={17} />} className="bg-raised-2 px-2 text-sm enabled:hover:bg-line" onClick={() => sendMoonIn(planet.id, open)}>Pull it in</Button>
              </div>
            )}
          <p className="text-sm text-soft">Or drag it yourself. Between {planet.name} and the star it casts a shadow; inside the glowing line it breaks into rings.</p>
        </div>
      )}
    </div>
  );
}

export function DeleteButton({ id, name, label, onDelete }: { id: string; name: string; label: string; onDelete: () => void }) {
  const [confirming, setConfirming] = useState(false);
  useEffect(() => setConfirming(false), [id]);
  if (!confirming)
    return <Button tone="quiet" className="-ml-4 text-soft" icon={<Trash2 size={16} />} onClick={() => setConfirming(true)}>{label}</Button>;
  return (
    <div className="flex items-center gap-2">
      <span className="mr-auto text-sm text-soft">Delete {name}?</span>
      <Button tone="quiet" className="px-3" onClick={() => setConfirming(false)}>Keep</Button>
      <Button tone="danger" className="px-3" onClick={onDelete}>Delete</Button>
    </div>
  );
}

/** Puts a distance into words. */
export const DistanceNote = ({ distance }: { distance: number }) => <p className="-mt-2 mb-2 text-sm text-soft" data-testid="distance-note">{distanceNote(distance)}</p>;

/** Real places to send a world to, from the closest planet to our Sun out to no end at all. */
function RealDistances({ distance, onGo }: { distance: number; onGo: (au: number) => void }) {
  return (
    <div className="-mx-2 -mt-2 flex flex-wrap" role="group" aria-label="Match a real distance">
      {FAMILIAR_DISTANCES.map(({ name, label, au }) => {
        const same = Math.abs(Math.log(au / distance)) < 0.02;
        return (
          <button key={name} type="button" aria-label={label} aria-pressed={same} onClick={() => onGo(au)}
            className={`min-h-11 min-w-11 rounded-xl px-2 text-sm transition-colors ${same ? 'text-star' : 'text-soft hover:bg-raised hover:text-paper'}`}>
            {name}
          </button>
        );
      })}
    </div>
  );
}

/** Says which world this one keeps time with, for anyone listening. */
function InStep({ planet, guided }: { planet: Planet; guided: boolean }) {
  const planets = useUniverse((s) => s.planets);
  const music = useSettings((s) => s.music);
  const found = music || guided ? partnerOf(planets, planet.id) : null;
  if (!found) return null;
  return <p className="settle text-sm text-star" aria-live="polite">In step with {found.other.name}. The light between them draws {found.fit.shape}.</p>;
}

export function PlanetControls({ planet }: { planet: Planet }) {
  const update = useUniverse((s) => s.updatePlanet);
  const view = useUi((s) => s.view);
  const setView = useUi((s) => s.setView);
  const { def, status, highlight, planetId, target } = useMissionStep();
  const guided = planetId === planet.id ? highlight : null;
  const tuning = useOrbitTuning();
  const tilting = useTiltTuning();
  const root = useRef<HTMLDivElement>(null);
  const sheet = useUi((s) => s.sheet);
  useEffect(() => {
    if (!guided || sheet === 'collapsed') return;
    // After the sheet has finished opening, bring the control the mission needs into view.
    const t = setTimeout(() => root.current?.querySelector('.guide')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 380);
    return () => clearTimeout(t);
  }, [guided, sheet]);
  const set = (patch: Partial<Planet>) => update(planet.id, patch);
  const solid = hasGround(planet.type);
  const warmth = useWarmth();
  const mode = useUniverse((s) => s.mode);
  const paired = useMissions((s) => !!partnerWanted(mode, s.progress, planet.id));
  // Kept for the whole mission, as a slider must not change its scale under a finger.
  const aiming = mode === 'discovery' && status === 'active' && planetId === planet.id && def.steps.some((s) => s.highlight === 'distance');
  const far = useMemo(() => (aiming ? missionScale(warmth) : null), [aiming, warmth]);
  const near = paired ? NEAR_SCALE : far ?? distanceScale;

  return (
    <div ref={root} className="flex flex-col gap-6">
      <Conditions planet={planet} />
      <StarPull planet={planet} />
      <Terraforming planet={planet} guide={guided === 'terraform'} aside={!!guided && guided !== 'terraform'} />
      <Visit planet={planet} />

      <section aria-label="Orbit">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-lg">Orbit</h3>
          <Button
            tone="quiet"
            className="-mr-3 px-3 text-sm"
            icon={view === 'planet' ? <Orbit size={16} /> : <ZoomIn size={16} />}
            onClick={() => setView(view === 'planet' ? 'system' : 'planet')}
          >
            {view === 'planet' ? 'See whole system' : 'Move in close'}
          </Button>
        </div>
        <div className="flex flex-col gap-2">
          <Slider
            label="Orbital distance" value={planet.distance} range={LIMITS.distance} scale={near} display={formatDistance(planet.distance)}
            track={(scale) => climateTrack(planet.atmosphere, warmth, scale)} guide={guided === 'distance'} target={guided === 'distance' ? target : undefined}
            onChange={(distance, dragged, scale) => moveWorld(planet.id, distance, dragged, scale)} onAdjustStart={tuning.start} onAdjustEnd={tuning.end}
          />
          <InStep planet={planet} guided={guided === 'distance'} />
          <DistanceNote distance={planet.distance} />
          {near === distanceScale && (
            <RealDistances distance={planet.distance} onGo={(au) => { tuning.start(); moveWorld(planet.id, au, false, distanceScale(au)); tuning.end(); }} />
          )}
          <Slider
            label="Eccentricity" value={planet.eccentricity} range={LIMITS.eccentricity}
            display={planet.eccentricity < 0.02 ? 'Circular' : planet.eccentricity.toFixed(2)}
            guide={guided === 'eccentricity'} target={guided === 'eccentricity' ? target : undefined}
            onChange={(eccentricity) => set({ eccentricity })} onAdjustStart={tuning.start} onAdjustEnd={tuning.end}
          />
        </div>
      </section>

      <section aria-label="World">
        <h3 className="mb-2 text-lg">World</h3>
        <div className="flex flex-col gap-2">
          <WorldSize planet={planet} />
          <Slider label="Tilt" value={Math.round(tiltDegrees(planet))} range={LIMITS.tilt} step={1} display={`${Math.round(tiltDegrees(planet))}°`}
            onChange={(tilt) => set({ tilt })} onAdjustStart={tilting.start} onAdjustEnd={tilting.end} />
          <Slider label="Flattening" value={planet.flattening} range={LIMITS.flattening} display={planet.flattening < 0.005 ? 'Round' : `${Math.round(planet.flattening * 100)}%`}
            onChange={(flattening) => set({ flattening })} onAdjustStart={() => { if (view !== 'planet') setView('planet'); }} />
          {solid && (
            <Slider label="Water" value={planet.water} range={LIMITS.water} display={`${Math.round(planet.water * 100)}%`} guide={guided === 'water'} target={guided === 'water' ? target : undefined}
              onChange={(water) => set({ water, waterTarget: water })} onAdjustStart={() => { if (view !== 'planet') setView('planet'); }} />
          )}
          {solid && (planet.water > 0.005 || planet.sea) && (
            <ColourField legend="Water colour" prefix="Water colour" colors={WATER_SWATCHES} value={planet.sea ?? PLAIN_WATER} plain={{ color: PLAIN_WATER, chosen: !planet.sea, onChoose: () => set({ sea: undefined }) }}
              onChange={(sea) => { if (view !== 'planet') setView('planet'); set({ sea }); }} />
          )}
          <ColourField legend={isGiant(planet.type) ? 'Cloud colour' : solid ? 'Surface colour' : 'Crystal colour'} prefix="Colour" colors={SWATCHES[planet.type]} value={planet.color} onChange={(color) => set({ color })} />
          <Rings planet={planet} />
          <Moons planet={planet} guide={guided === 'moons'} />
        </div>
      </section>

      {solid && <LandscapeControls planet={planet} />}

      <MusicControls planet={planet} />

      <details className="group -mt-4 border-t border-line pt-2">
        <summary className="flex min-h-11 list-none items-center justify-between font-display text-lg">
          Air and motion <Plus size={17} className="text-soft transition-transform group-open:rotate-45" />
        </summary>
        <div className="flex flex-col gap-2 pt-1">
          <Slider label="Atmosphere" value={planet.atmosphere} range={LIMITS.atmosphere} display={planet.atmosphere < 0.05 ? 'None' : `${Math.round(planet.atmosphere * 100)}%`} onChange={(atmosphere) => set({ atmosphere, airTarget: atmosphere })} />
          <Slider label="Orbital speed" value={planet.orbitSpeed} range={LIMITS.orbitSpeed} step={0.05} display={`${planet.orbitSpeed.toFixed(2)}×`} onChange={(orbitSpeed) => set({ orbitSpeed })} />
          <Slider label="Rotation" value={planet.rotationSpeed} range={LIMITS.rotationSpeed} display={planet.rotationSpeed < 0.01 ? 'Still' : `${(planet.rotationSpeed / 0.16).toFixed(1)}×`} onChange={(rotationSpeed) => set({ rotationSpeed })} />
        </div>
      </details>

      <div className="border-t border-line pt-4">
        <DeleteButton id={planet.id} name={planet.name} label="Delete planet" onDelete={() => removeWorld(planet.id)} />
        <p className="mt-3 text-xs text-soft">Habitability here is a simplified game rule, not a scientific prediction.</p>
      </div>
    </div>
  );
}

export function InspectorPortrait({ planetId, className }: { planetId: string; className: string }) {
  return <PlanetPortrait key={planetId} planetId={planetId} resolution={320} live className={className} />;
}
