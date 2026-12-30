import * as THREE from 'three';
import { ageing } from '../../simulation/ageing';
import { surfaceTemperature } from '../../simulation/habitability';
import { orbitOrientation, pointOnOrbit, solveKepler } from '../../simulation/orbitalPhysics';
import { moonMotion } from '../../simulation/moons';
import { MAX_MOONS, isGiant, ringOuter } from '../../simulation/planetFactory';
import { LANTERNS, firstLights } from '../../simulation/firstLights';
import { auroraGlow, cloudCover } from '../../simulation/skies';
import { TOUCHES, seaGlow } from '../../simulation/seaGlow';
import { supportsLife } from '../../simulation/terraforming';
import { cloudSeed, cloudsOf } from '../../simulation/clouds';
import { hazeCold, hazeHeat, hazeOf } from '../../simulation/haze';
import { MAX_BANDS, ringBands, ringEdges, ringFill } from '../../simulation/rings';
import { FALL, falling } from '../../simulation/falling';
import { flash, heat, showing, spread, winding, type Wreck } from '../../simulation/wreck';
import { sharedUniforms } from '../shared';
import { FACES, facesOf } from '../../simulation/crystal';
import { LAYERS, MOST_LAYERS, NATURE, TREMOR, insideOf } from '../../simulation/insides';
import { insideFragment } from '../../shaders/inside';
import { CRYSTAL_FRAGMENT, CRYSTAL_VERTEX } from '../../shaders/crystal';
import { GAS_FRAGMENT, GAS_VERTEX, PLANET_VERTEX, RING_FRAGMENT, RING_VERTEX, SOLID_FRAGMENT, SOLID_VERTEX } from '../../shaders/planet';
import { CORONA_VERTEX, GLINT_FRAGMENT } from '../../shaders/space';
import type { LandKind, Likeness, Planet, PlanetType } from '../../types/planet';
import { clamp, damp, smoothstep } from '../../utils/math';
import { LIKENESSES, REAL } from '../../simulation/likeness';
import { lieOf, seaLevel, type Lie } from './seaLevel';

const target = new THREE.Color();

const icy = (p: Planet) => (p.type === 'ice' || p.type === 'aurora' ? 1 : 0);
/** Ice worlds grow their own aurora once they have thick air and living things. */
export const auroraStrength = (p: Planet) => (icy(p) ? auroraGlow(p) : 0);

const is = (p: Planet, type: PlanetType) => (p.type === type ? 1 : 0);
const isReal = (lie: Lie): lie is Likeness => LIKENESSES.includes(lie as Likeness);
/** Land like that of a real world is made in the way of the kind that comes nearest. */
const made = (lie: Lie, kind: LandKind) => ((isReal(lie) ? REAL[lie].kind : lie) === kind ? 1 : 0);
/** A dwarf planet has a heart of its own, unless its land is like that of a real world. */
const hearted = (p: Planet) => (p.land.like ? 0 : is(p, 'dwarf'));
/** What the palest and the darkest ground of a real world is like. */
function realGround(u: Pick<SurfaceUniforms, 'uLike' | 'uPale' | 'uStain'>, lie: Lie) {
  u.uLike.value.set(isReal(lie) ? 1 : 0, isReal(lie) ? REAL[lie].rust : 1);
  if (!isReal(lie)) return;
  u.uPale.value.set(REAL[lie].pale);
  u.uStain.value.set(...REAL[lie].stain);
}

/** Turns a dwarf planet's heart to the sunlit side the camera visits first. */
function heartBearing(p: Planet) {
  const at = pointOnOrbit(1, p.eccentricity, orbitOrientation(p.seed), solveKepler(p.phase, p.eccentricity));
  return Math.atan2(at.z, at.x) + Math.PI - 0.5;
}

/** Even the flattest land keeps a hint of shape, or it and the sea would lie at the same level. */
const landHeight = (p: Planet) => Math.max(0.1, p.land.height);
/** How far the land stands out from the edge of the world. Worlds left as they formed are perfectly smooth. */
const lift = (p: Planet) => 0.075 * (p.land.kind === 'natural' ? clamp(p.land.height - 1, 0, 1) : 1);

const cream = new THREE.Color().setRGB(1, 0.93, 0.8);
/** Colour of a stretch of ring: a world's own ice takes after the world, the rest after the moons it was. */
function bandColor(p: Planet, i: number, out: THREE.Vector4) {
  const moon = p.ringBands[Math.min(i, p.ringBands.length - 1)]?.color ?? null;
  const own = moon === null;
  target.set(moon ?? p.color);
  if (own) target.setRGB(target.r, target.g * 0.93, target.b * 0.84);
  target.lerp(cream, own ? 0.34 : 0.12);
  return out.set(target.r, target.g, target.b, own ? 1 : 0);
}
const bandEnd = (p: Planet, edges: readonly number[], i: number) => (p.ringBands.length ? (edges[i] ?? 1) : 1);
const settledRing = { angle: 0, wind: 0, spread: 9, showing: 1 };

/** Lights on show. They stay out of sight until a world's first ones have been lit in front of the player. */
function lightsShown(p: Planet) {
  if (firstLights.waiting.has(p.id)) return 0;
  const { current } = firstLights;
  return current?.planetId === p.id ? p.lights * smoothstep(7.5, 11, current.age) : p.lights;
}

function dye(p: Planet, out: THREE.Vector4) {
  target.set(p.sea ?? '#000000');
  return out.set(target.r, target.g, target.b, p.sea ? 1 : 0);
}

/** A colour somebody chose for part of a giant's clouds, and whether they did. */
function tint(color: string | undefined, out: THREE.Vector4) {
  target.set(color ?? '#000000');
  return out.set(target.r, target.g, target.b, color ? 1 : 0);
}
const hollow = (p: Planet) => (cloudsOf(p).like === 'jupiter' ? 1 : 0);
const weather = (p: Planet, out: THREE.Vector4) => {
  const { stripes, contrast, swirl, storms } = cloudsOf(p);
  return out.set(stripes, contrast, swirl, storms);
};

export const createSurfaceUniforms = (p: Planet, warmth: number) => ({
  ...sharedUniforms,
  uMap: { value: null as THREE.CubeTexture | null },
  /** What the player has shaped by hand, if anything. */
  uHand: { value: null as THREE.CubeTexture | null },
  uShaped: { value: 0 },
  uLamp: { value: new THREE.Vector4(0, 1, 0, 0) },
  uTool: { value: new THREE.Vector4() },
  uClear: { value: 0 },
  uSink: { value: 0 },
  uOpen: { value: 0 },
  uCut: { value: 0 },
  uSeed: { value: p.seed % 997 },
  uColor: { value: new THREE.Color(p.color) },
  uCenter: { value: new THREE.Vector3() },
  uPole: { value: new THREE.Vector3(0, 1, 0) },
  uRadius: { value: p.radius },
  uRings: { value: p.rings ? 1 : 0 },
  uRingOut: { value: ringOuter(p.type) },
  uRingFill: { value: ringFill(ringBands(p)) },
  uBands: { value: Array.from({ length: MAX_BANDS }, (_, i) => bandColor(p, i, new THREE.Vector4())) },
  uBandEnds: { value: Array.from({ length: MAX_BANDS }, (_, i) => bandEnd(p, ringEdges(p.ringBands), i)) },
  uWreck: { value: new THREE.Vector4(settledRing.angle, settledRing.wind, settledRing.spread, settledRing.showing) },
  uNewBand: { value: 2 },
  uHeat: { value: 0 },
  uBlast: { value: new THREE.Vector4() },
  /** Where something has just come down, and how hot the ground still is there. */
  uEmber: { value: new THREE.Vector4(FALL.x, FALL.y, FALL.z, 0) },
  uMoons: { value: Array.from({ length: MAX_MOONS }, () => new THREE.Vector4()) },
  uMoonCount: { value: 0 },
  uAtmos: { value: p.atmosphere },
  /** How far thick air hides what is under it, and the colour of its haze. */
  uVeil: { value: hazeOf(p) },
  uMurk: { value: hazeColor(p, new THREE.Color(), warmth) },
  uRim: { value: hazeRim(p, warmth) },
  /** What a giant's clouds are laid out by, which changes along with their map; then how they are arranged, and the colours somebody gave them. */
  uSky: { value: cloudSeed(p) % 997 },
  uWeather: { value: weather(p, new THREE.Vector4()) },
  uBelt: { value: tint(cloudsOf(p).belts, new THREE.Vector4()) },
  uSpot: { value: tint(cloudsOf(p).spots, new THREE.Vector4()) },
  uHollow: { value: hollow(p) },
  uFlat: { value: 1 - p.flattening },
  uTemp: { value: surfaceTemperature(p, warmth) },
  uWater: { value: p.water },
  uSea: { value: seaLevel(lieOf(p.land), p.water) },
  /** The colour somebody gave its water, and how far it has taken. */
  uDye: { value: dye(p, new THREE.Vector4()) },
  /** Whether its land is like a real world's, and how rusty that is; then its palest and its darkest ground. */
  uLike: { value: new THREE.Vector2(0, 1) },
  uPale: { value: new THREE.Color() },
  uStain: { value: new THREE.Vector3(1, 1, 1) },
  uHeight: { value: landHeight(p) },
  uLift: { value: lift(p) },
  uPeaks: { value: made(lieOf(p.land), 'mountains') },
  uStrata: { value: made(lieOf(p.land), 'canyons') },
  uVents: { value: made(lieOf(p.land), 'volcanoes') },
  uSand: { value: made(lieOf(p.land), 'dunes') },
  uLife: { value: p.life },
  uBloom: { value: is(p, 'bloom') },
  uLantern: { value: is(p, 'lantern') },
  uReef: { value: is(p, 'reef') },
  uLights: { value: lightsShown(p) },
  uFirst: { value: Array.from({ length: LANTERNS }, () => new THREE.Vector4()) },
  uTouch: { value: Array.from({ length: TOUCHES }, () => new THREE.Vector4()) },
  uTouches: { value: 0 },
  uDwarf: { value: hearted(p) },
  uHeart: { value: heartBearing(p) },
  uFurnace: { value: is(p, 'hot-jupiter') },
  uMethane: { value: is(p, 'ice-giant') },
  uPearl: { value: is(p, 'pearl') },
  uIce: { value: icy(p) },
  uAurora: { value: auroraStrength(p) },
  /** How cloudy it is, 0–1.5, and how far its clouds float over it rather than being painted on. */
  uCloudy: { value: cloudCover(p) },
  uFloat: { value: 0 },
});
export type SurfaceUniforms = ReturnType<typeof createSurfaceUniforms>;
/** How each solid world looks at the moment, for what stands on it. */
export const surfaces = new Map<string, SurfaceUniforms>();
/** The same for giants, for the clouds that somebody can go down into. */
export const giants = new Map<string, SurfaceUniforms>();

/** What a world is made of decides how it is drawn. */
export type Family = 'gas' | 'solid' | 'crystal';
export const familyOf = (type: PlanetType): Family => (isGiant(type) ? 'gas' : type === 'crystal' ? 'crystal' : 'solid');

const SHADERS: Record<Family, readonly [string, string]> = {
  gas: [GAS_VERTEX, GAS_FRAGMENT], solid: [SOLID_VERTEX, SOLID_FRAGMENT], crystal: [CRYSTAL_VERTEX, CRYSTAL_FRAGMENT],
};
export function createSurfaceMaterial(p: Planet, surface: SurfaceUniforms) {
  const family = familyOf(p.type);
  const [vertexShader, fragmentShader] = SHADERS[family];
  const uniforms = family !== 'crystal' ? surface : {
    ...surface,
    uFaces: { value: facesOf(p.seed).map((f) => new THREE.Vector4(f.x, f.y, f.z, f.d)) },
    uLit: { value: Array.from({ length: FACES }, () => 0) },
  };
  return new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms });
}

/** What is inside a world, for when somebody opens it. It fills the hole, and nothing else. */
export function createInsideMaterial(p: Planet, surface: SurfaceUniforms) {
  const family = familyOf(p.type);
  const many = () => ({ value: Array.from({ length: MOST_LAYERS }, () => 0) });
  return new THREE.ShaderMaterial({
    vertexShader: family === 'solid' ? SOLID_VERTEX : PLANET_VERTEX,
    fragmentShader: insideFragment(family === 'solid' ? 'LAND' : family === 'gas' ? 'GAS' : 'GEM'),
    uniforms: {
      ...surface,
      uKinds: many(), uTops: many(), uSlow: many(), uWet: many(), uCount: { value: 0 }, uStep: { value: 0 }, uWhole: { value: 0 },
      uPicked: { value: 0 }, uPick: { value: 0 }, uKnock: { value: new THREE.Vector4(0, 1, 0, -1) }, uFine: { value: 1 },
      ...(family === 'crystal' && { uFaces: { value: facesOf(p.seed).map((f) => new THREE.Vector4(f.x, f.y, f.z, f.d)) } }),
    },
  });
}
/** Moves its layers to where they belong now. When there are different ones, there is nothing to move, so they are simply there. */
export function easeInside({ uniforms: u }: THREE.ShaderMaterial, p: Planet, warmth: number, dt: number) {
  const { layers, step, whole } = insideOf(p, warmth);
  const same = u.uCount!.value === layers.length && layers.every(({ id }, i) => u.uKinds!.value[i] === LAYERS.indexOf(id));
  const to = (was: number, now: number) => (same ? damp(was, now, 5, dt) : now);
  u.uCount!.value = layers.length;
  layers.forEach(({ id, top }, i) => {
    u.uKinds!.value[i] = LAYERS.indexOf(id);
    u.uTops!.value[i] = to(u.uTops!.value[i], top);
    u.uSlow!.value[i] = NATURE[id].slow * (TREMOR / 2);
    u.uWet!.value[i] = NATURE[id].wet ? 1 : 0;
  });
  u.uStep!.value = to(u.uStep!.value, step);
  u.uWhole!.value = to(u.uWhole!.value, whole);
}

export const createRingMaterial = (surface: SurfaceUniforms) => new THREE.ShaderMaterial({
  vertexShader: RING_VERTEX, fragmentShader: RING_FRAGMENT, uniforms: surface,
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
});

/** The point of light that stands in for a world too far off to see. */
export const createGlintMaterial = (surface: SurfaceUniforms) => new THREE.ShaderMaterial({
  vertexShader: CORONA_VERTEX, fragmentShader: GLINT_FRAGMENT,
  uniforms: { uColor: surface.uColor, uSize: { value: 1 }, uGlint: { value: 0 } },
  transparent: true, depthWrite: false,
});

/**
 * Ease every visual property towards the simulated one. `land` is the terrain
 * on show, which trails the player's choice until it has been baked.
 */
export function easeAppearance(u: SurfaceUniforms, p: Planet, dt: number, warmth: number, land: Lie) {
  const k = 3.2;
  u.uColor.value.lerp(target.set(p.color), 1 - Math.exp(-6 * dt));
  u.uWater.value = damp(u.uWater.value, p.water, k, dt);
  u.uSea.value = seaLevel(land, u.uWater.value);
  easeDye(u.uDye.value, p, dt);
  realGround(u, land);
  u.uHeight.value = damp(u.uHeight.value, landHeight(p), 4, dt);
  u.uLift.value = damp(u.uLift.value, lift(p), 4, dt);
  // These belong to the terrain itself, so they change along with it.
  u.uPeaks.value = made(land, 'mountains');
  u.uStrata.value = made(land, 'canyons');
  u.uVents.value = made(land, 'volcanoes');
  u.uSand.value = made(land, 'dunes');
  u.uFlat.value = damp(u.uFlat.value, 1 - p.flattening, 7, dt);
  u.uLife.value = damp(u.uLife.value, p.life, k, dt);
  u.uAtmos.value = damp(u.uAtmos.value, p.atmosphere, k, dt);
  // Worked out from the air as it is drawn, so that the haze gathers and clears along with it.
  u.uVeil.value = hazeOf({ type: p.type, atmosphere: u.uAtmos.value });
  u.uMurk.value.lerp(hazeColor(p, shade, warmth), 1 - Math.exp(-3 * dt));
  u.uRim.value = damp(u.uRim.value, hazeRim(p, warmth), 3, dt);
  u.uWeather.value.lerp(weather(p, blowing), 1 - Math.exp(-7 * dt));
  easeTint(u.uBelt.value, cloudsOf(p).belts, dt);
  easeTint(u.uSpot.value, cloudsOf(p).spots, dt);
  u.uHollow.value = damp(u.uHollow.value, hollow(p), 5, dt);
  u.uTemp.value = damp(u.uTemp.value, looksLike(p, warmth), k, dt);
  u.uRings.value = damp(u.uRings.value, p.rings ? 1 : 0, 4, dt);
  u.uRingOut.value = damp(u.uRingOut.value, ringOuter(p.type), 4, dt);
  easeRings(u, p, dt);
  u.uBloom.value = damp(u.uBloom.value, is(p, 'bloom'), k, dt);
  u.uLantern.value = damp(u.uLantern.value, is(p, 'lantern'), k, dt);
  u.uReef.value = damp(u.uReef.value, is(p, 'reef'), k, dt);
  easeNight(u, p, dt, warmth);
  u.uDwarf.value = damp(u.uDwarf.value, hearted(p), k, dt);
  u.uFurnace.value = damp(u.uFurnace.value, is(p, 'hot-jupiter'), k, dt);
  u.uMethane.value = damp(u.uMethane.value, is(p, 'ice-giant'), k, dt);
  u.uPearl.value = damp(u.uPearl.value, is(p, 'pearl'), k, dt);
  u.uIce.value = damp(u.uIce.value, icy(p), k, dt);
  u.uCloudy.value = damp(u.uCloudy.value, cloudCover(p), k, dt);
  u.uAurora.value = damp(u.uAurora.value, auroraStrength(p), k, dt);
}

const dyed = new THREE.Vector4();
const blowing = new THREE.Vector4();
const shade = new THREE.Color();
/** A new colour comes in over the old one. With none chosen, the last one is still there while it fades. */
function easeTint(now: THREE.Vector4, color: string | undefined, dt: number) {
  const to = tint(color, dyed);
  if (!color) to.set(now.x, now.y, now.z, 0);
  else if (now.w < 0.02) now.set(to.x, to.y, to.z, now.w);
  now.lerp(to, 1 - Math.exp(-5 * dt));
}
/** New colour spreads through the sea. The old one is still there while it washes out. */
function easeDye(now: THREE.Vector4, p: Planet, dt: number) {
  const to = dye(p, dyed);
  if (!p.sea) to.set(now.x, now.y, now.z, 0);
  else if (now.w < 0.02) now.set(to.x, to.y, to.z, now.w);
  now.lerp(to, 1 - Math.exp(-4 * dt));
}

/** Lamps on land, and the glow of a sea that has been touched. */
function easeNight(u: SurfaceUniforms, p: Planet, dt: number, warmth: number) {
  u.uLights.value = damp(u.uLights.value, lightsShown(p), 1.6, dt);
  const places = firstLights.places.get(p.id);
  const failing = !supportsLife(p, warmth);
  u.uFirst.value.forEach((v, i) => {
    const at = places?.[i];
    if (at && v.x !== at.x) v.w = 0; // a new place: this one has yet to be lit
    if (at) v.set(at.x, at.y, at.z, damp(v.w, firstLights.burning(p, i, failing), 5, dt));
    else v.w = 0;
  });
  const touches = seaGlow.planetId === p.id ? seaGlow.touches : [];
  touches.forEach((t, i) => u.uTouch.value[i]!.set(t.x, t.y, t.z, seaGlow.glow(i)));
  u.uTouches.value = touches.length;
}

const wanted = new THREE.Vector4();
function easeRings(u: SurfaceUniforms, p: Planet, dt: number) {
  const edges = ringEdges(p.ringBands);
  u.uRingFill.value = damp(u.uRingFill.value, ringFill(ringBands(p)), 2, dt);
  for (let i = 0; i < MAX_BANDS; i++) {
    u.uBands.value[i]!.lerp(bandColor(p, i, wanted), 1 - Math.exp(-6 * dt));
    // Older bands make room slowly, while the new one is still in pieces.
    u.uBandEnds.value[i] = damp(u.uBandEnds.value[i]!, bandEnd(p, edges, i), 1.3, dt);
  }
}

/** Tells a world where its moons are, so that their shadows fall on it. `shown` shrinks them away with the moons. */
export function castShadows(u: SurfaceUniforms, planetId: string, rotation: THREE.Euler, shown: number) {
  const moons = moonMotion.of(planetId);
  const r = u.uRadius.value;
  moons.forEach((m, i) => {
    const { x, y, z } = moonAt.set(m.x, m.y, m.z).applyEuler(rotation).multiplyScalar(r);
    u.uMoons.value[i]!.set(x, y, z, m.size * r * shown);
  });
  u.uMoonCount.value = shown > 0.001 ? moons.length : 0;
}
const moonAt = new THREE.Vector3();

/** The innermost bands have mixed to make room for one more, so the rest move up a place. */
export function shiftBands(u: SurfaceUniforms) {
  const { value: bands } = u.uBands;
  const { value: ends } = u.uBandEnds;
  for (let i = 0; i < MAX_BANDS - 1; i++) {
    bands[i]!.copy(bands[i + 1]!);
    ends[i] = ends[i + 1]!;
  }
}

/** Winds a broken moon into its place in the rings, and lights the world with it. */
export function showWreck(u: SurfaceUniforms, p: Planet, wreck: Wreck | null, rotation: THREE.Euler) {
  const ring = u.uWreck.value;
  if (!wreck) {
    ring.set(settledRing.angle, settledRing.wind, settledRing.spread, settledRing.showing);
    u.uNewBand.value = 2;
    u.uHeat.value = 0;
    u.uBlast.value.w = 0;
    return;
  }
  const { age, at } = wreck;
  ring.set(Math.atan2(at.z, at.x), winding(age), spread(age), showing(age));
  u.uNewBand.value = p.ringBands.length > 1 ? u.uBandEnds.value[p.ringBands.length - 2]! : -1;
  u.uHeat.value = heat(age);
  const { x, y, z } = blastAt.set(at.x, at.y, at.z).applyEuler(rotation).multiplyScalar(u.uRadius.value);
  u.uBlast.value.set(x, y, z, flash(age));
}
const blastAt = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Lights the ground with whatever is falling on it, and leaves it glowing where that landed. */
export function showFalling(u: SurfaceUniforms, id: string, rotation: THREE.Euler, spin: number) {
  const here = falling.planetId === id;
  u.uEmber.value.w = here ? falling.heat : 0;
  if (!here) return;
  const { at, much } = falling.light;
  if (much < 0.003) return;
  const { x, y, z } = blastAt.set(at.x, at.y, at.z).applyAxisAngle(UP, spin).applyEuler(rotation).multiplyScalar(u.uRadius.value);
  u.uBlast.value.set(x, y, z, much);
}

/** How warm a world looks. While its star grows old a living one shows the strain, and no more than that. */
const looksLike = (p: Planet, warmth: number) => {
  const t = surfaceTemperature(p, ageing.keptWarm(warmth));
  return ageing.sheltering && p.lifeSeeded ? Math.min(54, Math.max(-9, t)) : t;
};

export function airColor(p: Planet, out: THREE.Color, warmth: number) {
  const t = looksLike(p, warmth);
  if (p.type === 'hot-jupiter' && t > 45) return out.set('#ff7a3c');
  if (p.type === 'ice-giant') return out.set(p.color).lerp(target.set('#a8e6ff'), 0.5);
  if (p.type === 'pearl') return out.set(p.color).lerp(target.set('#e2ccff'), 0.6);
  if (p.type === 'crystal') return out.set(p.color).lerp(target.set('#ffffff'), 0.25);
  if (isGiant(p.type)) return out.set(p.color).lerp(target.set('#ffdfae'), 0.5);
  if (t > 60) return out.set('#ff9a5c');
  if (icy(p)) return out.set('#a9dcff').lerp(target.set('#6ff0c0'), auroraStrength(p) * 0.75);
  if (p.type === 'bloom') return out.set('#b79dff');
  if (p.type === 'lantern') return out.set('#4a72ff');
  if (p.type === 'reef') return out.set('#58c4ff');
  return out.set('#5f9cff');
}

const VENUS = new THREE.Color('#ecdfba');
const TITAN = new THREE.Color('#d8a04e');
const MILD = new THREE.Color('#dfe8f4');
const sky = new THREE.Color();
/**
 * What colour air is once it is thick enough to hide the ground. Hot, it is the cream of Venus, and far out in the
 * cold the orange of Titan. In between there is no real world to go by, so it is pale, with a little of the sky in it.
 */
export function hazeColor(p: Planet, out: THREE.Color, warmth: number) {
  const t = looksLike(p, warmth);
  return out.copy(MILD).lerp(airColor(p, sky, warmth), 0.22).lerp(VENUS, hazeHeat(t)).lerp(TITAN, hazeCold(t));
}

/**
 * How far the glow round a hazy world, seen from space, is the colour of its haze. Venus is cream right to its edge.
 * Titan is not: the thin top of its haze is blue, round an orange ball.
 */
export const hazeRim = (p: Planet, warmth: number) => 0.3 + 0.55 * hazeHeat(looksLike(p, warmth));
