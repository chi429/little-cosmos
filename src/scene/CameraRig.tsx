import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { OrbitControls as Controls } from 'three-stdlib';
import { beltEdges } from '../simulation/belts';
import { carryingStep } from '../missions/redGiant';
import { liningUp } from '../missions/twoMoons';
import { ageing, giantIs } from '../simulation/ageing';
import { isMild, living } from '../simulation/carrying';
import { habitableZone } from '../simulation/habitability';
import { MOON_LANES, TRIO, axialTilt, moonLook, moonOrbit, ringScale } from '../simulation/planetFactory';
import { fullReach, innerReach, isWide, leastReach, worldReach, type Scope } from '../simulation/reach';
import { runtime } from '../simulation/runtime';
import { LINEUP_POLAR, createLineup, exhibit, lineUp, standAt, trueRadius, trueStarRadius } from '../simulation/sizes';
import { eclipses } from '../simulation/eclipse';
import { grounds } from '../simulation/ground';
import { DOWN_BY, hatching } from '../simulation/hatching';
import { stroll } from '../simulation/stroll';
import { walk } from '../utils/sphere';
import { firstLights } from '../simulation/firstLights';
import { RISE_SECONDS, hearts } from '../simulation/hearts';
import { kindling } from '../simulation/kindling';
import { LOST_WORLD_RADIUS, visitors } from '../simulation/visitors';
import { wrecks } from '../simulation/wreck';
import { frameFor } from '../simulation/wallpaper';
import { auToScene } from '../simulation/orbitalPhysics';
import { STAR_INFO, isDark, isDarkSun, orbitRoom, orbitSize, starReach, starWarmth, type Star } from '../simulation/stars';
import { useMissions } from '../store/missionStore';
import { useUi, type Insets } from '../store/uiStore';
import { chosenSun, useUniverse, zoneOf, type UniverseState } from '../store/universeStore';
import { clamp, damp, easeInOutCubic, lerp } from '../utils/math';
import { framedPaper } from './lens';

const FOV = 38;
/** A long lens for comparing sizes: a wide one stretches whatever is near the edges. */
const LONG_FOV = 14;
const tanHalf = (fov: number) => Math.tan((fov * Math.PI) / 360);
/** One distance for every star, so a giant looks giant and a dwarf looks tiny. */
const STAR_SPAN = Math.max(...Object.values(STAR_INFO).map((s) => s.radius[2])) * 1.1;
const HOLE_SPAN = 2.6;
/** The same, with room for a world that has been handed to it. */
const HANDED_SPAN = 5;
/** Which side of the camera's way of looking the black hole's partner is kept on, in radians from straight behind it. */
const PARTNER_ASIDE = 0.9;

/** How far from straight up the whole system is seen: higher over a star at its real size, to see worlds pass behind it. */
const OVERVIEW_POLAR = { usual: 1.1, real: 0.78 };
/** A black hole is looked at from nearly side on: that is where a ring of dust is seen lifted over the top of it. */
const HOLE_POLAR = 1.4;

/** The camera can always go back at least this far, and further if there is more to see. */
const MAX_DISTANCE = 900;

const NOTHING_COVERED: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
/** The player has asked their device for less motion. */
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** What the interface covers. It fades out completely for the biggest moments, and for pictures; a wallpaper leaves out all that is past its frame. */
const covered = (width: number, height: number): Insets => {
  const { spectacle, photo, insets } = useUi.getState();
  const paper = framedPaper();
  return paper ? frameFor(paper, width, height) : spectacle || photo ? NOTHING_COVERED : insets;
};
/** The edges to fit a view inside: the panels', even while they are hidden for a picture, or a wallpaper's frame. */
const margins = (width: number, height: number): Insets => {
  const paper = framedPaper();
  return paper ? frameFor(paper, width, height) : useUi.getState().insets;
};
/** The shorter side of what is left inside those edges. */
const clearSpan = (width: number, height: number, i: Insets) => Math.min(width - i.left - i.right, height - i.top - i.bottom);

/** How large something will be once it has finished changing size. */
const settled = (radius: number) => (useUi.getState().realSizes ? trueRadius(radius) : radius);

/** Off to one side of the dark, where the star stays out of the picture and only a sliver of day shows. */
const NIGHT_VIEW = { turn: 0.78, rise: 0.2 };
/** From behind a living world, looking past it at the star that is about to breathe out. */
const CLOUD_VIEW = { wide: { turn: 0.4, rise: 0.15, span: 2.1 }, tall: { turn: 0.1, rise: 0.23, span: 1.75 } };
/** Nearly face on to the day side, with moons that stand in the starlight just clear of the world. */
const ECLIPSE_VIEW = { turn: 0.6, rise: 0.17, span: 1.74 };

const up = new THREE.Vector3(0, 1, 0);
const TAU = Math.PI * 2;
/** Heading in the same sense as THREE.Spherical's theta. */
const bearingOf = (b: { x: number; z: number }) => Math.atan2(b.x, b.z);
const shortest = (a: number) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;

interface Move {
  t: number;
  seconds: number;
  fromTarget: THREE.Vector3;
  from: THREE.Spherical;
  to: THREE.Spherical;
  planetId: string | null;
  /** To something passing through, which carries on moving. */
  visitor: boolean;
  /** Bearing of the world from the star when the move was planned, or of the black hole's partner. */
  bearing: number;
  /** To beside a black hole, going round with its partner. */
  beside: boolean;
  /** To or from the line-up, so it keeps step with the worlds; holds how gathered they were at the start. */
  fromGathered: number | null;
  /** Which way the camera looked, if it is coming up from the ground and has been looking along it. */
  looking: THREE.Quaternion | null;
  /** Already with this world, so `fromTarget` is measured from it and the whole move travels along. */
  riding: boolean;
}

/** How far out living worlds have to follow the warm zone, or soon will. */
const zoneToFollow = (s: UniverseState) => {
  const c = ageing.current;
  if (c) return !ageing.calling ? 0 : auToScene(habitableZone(undefined, starWarmth(c.to)).outer, orbitRoom(c.to)) * 1.03;
  return carryingStep(s, useMissions.getState().progress) ? auToScene(zoneOf(s).outer, orbitRoom(s.star)) * 1.03 : 0;
};

/** How far out the overview has to reach, in scene units. */
const systemReach = (s: UniverseState, real: boolean, scope: Scope): number => {
  const { planets, belts, star } = s;
  const zone = auToScene(zoneOf(s).outer, orbitRoom(star, real));
  const calling = zoneToFollow(s);
  // The outermost world or belt, or the warm zone if that is being looked at.
  const all = Math.max(fullReach(planets, belts, star, real), s.showHabitableZone || s.starSelected ? zone : 0, calling);
  const least = leastReach(star, real);
  const chosen = () => {
    const p = planets.find((o) => o.id === s.selectedId);
    const b = belts.find((o) => o.id === s.selectedBeltId);
    if (p) {
      const orbit = worldReach(p, star, real) * 1.25;
      return Math.max(least, orbit, zone < orbit * 2.5 ? zone * 1.05 : 0);
    }
    return b ? Math.max(least, beltEdges(b, orbitRoom(star, real))[1] * 1.15) : s.starSelected ? Math.max(least, zone * 1.15) : all;
  };
  // Worlds that have to be carried come first, however far out others are.
  const part = calling ? Math.max(least, calling, ...living(planets).map((p) => worldReach(p, star, real)))
    : scope === 'near' ? innerReach(planets, star, real) : scope === 'chosen' ? chosen() : all;
  return isWide(all, part) ? part : all;
};

/** Distance at which the outermost orbit fits the clear part of the screen. */
function systemDistance(width: number, height: number, scope = useUi.getState().scope) {
  const { realSizes } = useUi.getState();
  const insets = margins(width, height);
  const u = useUniverse.getState();
  // Worlds that are to be carried, or soon will be, have to be clear of the panels, where a hand can get at them.
  const carrying = ageing.current !== null || carryingStep(u, useMissions.getState().progress) !== null;
  const reach = systemReach(u, realSizes, scope);
  const w = Math.max(200, width - insets.left - insets.right);
  const h = Math.max(200, height - insets.top - insets.bottom);
  const tan = Math.tan((FOV * Math.PI) / 360);
  const byWidth = reach / (tan * (w / height));
  const byHeight = (reach * (realSizes ? 0.84 : carrying ? 0.82 : 0.72)) / (tan * (h / height));
  // A wallpaper has room for every world, with some to spare for rings.
  if (framedPaper()) return Math.max(byHeight, (reach * 1.12 * height) / (tan * w), 30);
  // On tall phones, let the outer orbits run off the sides rather than shrink everything. If they are what there is to see, don't.
  const wide = scope !== 'near' && isWide(reach, innerReach(u.planets, u.star, realSizes));
  return Math.max(byHeight, byWidth * (carrying ? 1.05 : wide ? 0.98 : w < h ? 0.82 : 0.86), 30);
}

/** High enough above three worlds in step to see all that they draw. */
function heartsDistance(width: number, height: number) {
  const { planets, star } = useUniverse.getState();
  const reach = Math.max(...planets.filter((p) => TRIO.includes(p.id as never)).map((p) => orbitSize(p, star) * (1 + p.eccentricity)), 10);
  const free = Math.max(130, clearSpan(width, height, covered(width, height)));
  return clamp((reach * 1.12 * height) / (free * tanHalf(FOV)), 24, MAX_DISTANCE - 40);
}

/** Close enough to have a little star and everyone gathered round it to ourselves. */
function hearthDistance(width: number, height: number) {
  const { planets, star } = useUniverse.getState();
  const warmth = starWarmth(star);
  const home = living(planets).filter((p) => isMild(p, warmth));
  const reach = Math.max(5, ...home.map((p) => orbitSize(p, star) * (1 + p.eccentricity) + p.radius)) * 1.12;
  const i = covered(width, height);
  const w = Math.max(200, width - i.left - i.right);
  const h = Math.max(200, height - i.top - i.bottom);
  return Math.max((reach * 0.74 * height) / h, (reach * height) / w) / tanHalf(FOV);
}
/** The view that a mission ended with, until the player goes somewhere else. */
const byTheHearth = () => useUi.getState().viewNonce === ageing.hearth;

/**
 * How much has to fit in a close-up. Stars are all seen from as far, so that a giant looks like one.
 * A black hole has nothing to see but the light bent round it, which takes going closer.
 */
const closeUp = (star: Star) => (isDark(star) ? HOLE_SPAN : STAR_SPAN);

/**
 * Right beside the black hole that a giant has left, rather than looking at all that goes round there. The view goes
 * round with its partner, which would otherwise run into the camera, and so the sky drifts past behind it.
 */
function besideHole() {
  const { star, starSelected, starIndex, selectedId } = useUniverse.getState();
  const { view, realSizes, viewNonce } = useUi.getState();
  return view === 'star' && !realSizes && !ageing.current && giantIs(star) === 'dark' && (starSelected ? !starIndex : !!selectedId || viewNonce === kindling.view);
}

/** Close enough to watch the star's surface boil, and with room for every star if there are more. */
function starDistance(width: number, height: number) {
  const { realSizes } = useUi.getState();
  const free = Math.max(130, clearSpan(width, height, margins(width, height)));
  const { star } = useUniverse.getState();
  const reach = starReach(star, realSizes) * 1.1;
  const span = besideHole() ? (useUniverse.getState().selectedId ? HANDED_SPAN : HOLE_SPAN) : Math.max(realSizes ? 2 : closeUp(star), reach);
  return (span * height) / (free * 0.86 * Math.tan((FOV * Math.PI) / 360));
}

/** Lines the worlds up in the space there is. Returns the distance at which the line-up fills it. */
function sizesDistance(width: number, height: number) {
  const line = runtime.lineup;
  if (!line) return 60;
  const i = margins(width, height);
  const { planets } = useUniverse.getState();
  const small = Math.min(width, height) < 540;
  const worlds = planets.map((p) => {
    const b = runtime.bodies.get(p.id);
    return exhibit(p, trueRadius(b?.size ?? p.radius), b ?? axialTilt(p), line);
  });
  line.plan = lineUp(worlds, trueStarRadius(chosenSun(useUniverse.getState())), {
    width: Math.max(200, width - i.left - i.right) - (small ? 16 : 40),
    height: Math.max(130, height - i.top - i.bottom),
    gap: small ? 8 : 22,
    header: 38,
    label: small ? { width: 76, height: 50 } : { width: 96, height: 56 },
  });
  return height / (2 * tanHalf(LONG_FOV) * line.plan.scale);
}

/** On its way down to a world, all in that world's own turning space and measured in its radii. */
interface Descent { t: number; seconds: number; way: THREE.Vector3; high: number; looking: THREE.Quaternion }
/** A wider view for standing on the ground, and wider still where there is little room to either side. */
const GROUND_FOV = { wide: 44, tall: 56 };
/** Seconds to get down to the ground. */
const DESCENT = 2.6;
/** The land can come no closer to the camera than this, in world radii. */
const CLEARANCE = 0.012;

export function CameraRig() {
  const controls = useRef<Controls>(null);
  const { camera, size } = useThree();
  const move = useRef<Move | null>(null);
  const last = useRef<{ id: string; x: number; z: number } | null>(null);
  /** Where the visitor being followed was a frame ago. */
  const trail = useRef<THREE.Vector3 | null>(null);
  const waiting = useRef(false);
  const shift = useRef({ x: 0, y: 0 });
  const target = useRef(new THREE.Vector3());
  const offset = useRef(new THREE.Vector3());
  /** Where a black hole's partner was a frame ago, as a bearing. */
  const partner = useRef<number | null>(null);
  const descent = useRef<Descent | null>(null);
  /** How far the view has changed over to the one from the ground, 0–1, and how high the land is there. */
  const grounded = useRef({ share: 0, eye: 0, at: 0, moment: null as unknown, on: '' });
  /** Default overview distance the current view was framed for. */
  const framed = useRef(0);
  /** How much closer or further the camera still has to glide after a resize, or a change of frame. */
  const rescale = useRef(1);

  /** Default distance for looking at the star or the whole system. */
  const overview = () => {
    const { view } = useUi.getState();
    return (view === 'sizes' ? sizesDistance : view === 'star' ? (byTheHearth() ? hearthDistance : starDistance) : hearts.framing ? heartsDistance : systemDistance)(size.width, size.height);
  };

  /** Room to work in for standing on the ground. */
  const [low] = useState(() => ({
    own: new THREE.Quaternion(), lean: new THREE.Quaternion(), spun: new THREE.Quaternion(), turned: new THREE.Quaternion(), look: new THREE.Quaternion(), from: new THREE.Quaternion(),
    eye: new THREE.Vector3(), at: new THREE.Vector3(), aim: new THREE.Vector3(), m: new THREE.Matrix4(), angles: new THREE.Euler(),
  }));

  const start = (usual: number) => {
    const c = controls.current;
    if (!c || useUi.getState().down) return; // down on the ground, the view goes wherever the player walks
    // A star takes its time to grow old, and so does the view.
    const unhurried = ageing.current ? (ageing.current.stage === 'cloud' ? 4.2 : 2.8) : kindling.current ? 3.4 : byTheHearth() ? 3.8 : 0;
    const seconds = unhurried ? (calm() ? 0.01 : unhurried) : usual;
    const { view, night, moon, spectacle, photo, realSizes, sculpting } = useUi.getState();
    const cloudView = CLOUD_VIEW[size.width < size.height ? 'tall' : 'wide'];
    const lighting = spectacle && firstLights.current !== null;
    const crossing = (spectacle && eclipses.current !== null) || (photo && eclipses.lined);
    const shaded = (eclipses.lined && eclipses.lingering) || (eclipses.placed.helped && !eclipses.placed.shown && eclipses.placed.ago < 0.5);
    const visitor = view === 'visitor' ? visitors.current : null;
    const { selectedId } = useUniverse.getState();
    const b = view === 'planet' && selectedId ? runtime.bodies.get(selectedId) : undefined;
    const beside = besideHole();
    // A world created this instant has no position yet; go as soon as it does.
    waiting.current = view === 'planet' && !!selectedId && !b;
    if (waiting.current) return;
    rescale.current = 1;
    const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(c.target));
    let to: THREE.Spherical;
    if (view === 'sizes') {
      // Straight ahead, unless the worlds are still on their way back from the last one.
      if (!runtime.gathered || !runtime.lineup) runtime.lineup = createLineup(from.theta);
      framed.current = overview();
      to = new THREE.Spherical(framed.current, LINEUP_POLAR, runtime.lineup.heading);
    } else if (b) {
      const planet = useUniverse.getState().planets.find((p) => p.id === selectedId);
      // Sunlit side, turned towards the terminator so the world keeps its volume.
      const sun = new THREE.Vector3(-b.orbit.x, 0, -b.orbit.z).normalize();
      const { turn, rise } = ageing.current?.stage === 'cloud' ? cloudView : firstLights.aim?.planetId === selectedId ? firstLights.aim : NIGHT_VIEW;
      const offset = night
        ? sun.negate().applyAxisAngle(up, turn).multiplyScalar(Math.sqrt(1 - rise * rise)).setY(rise)
        : crossing || shaded
          ? sun.applyAxisAngle(up, ECLIPSE_VIEW.turn).setY(ECLIPSE_VIEW.rise).normalize()
          : sun.applyAxisAngle(up, 0.92).setY(planet?.rings ? 0.42 : 0.3).normalize();
      if (planet?.rings) {
        // Rise clear of the ring plane; seen edge-on, rings all but vanish.
        const { lean, roll } = axialTilt(planet);
        const pole = up.clone().applyEuler(new THREE.Euler(lean, 0, roll));
        const height = offset.dot(pole);
        const clear = spectacle ? 0.56 : 0.38;
        if (Math.abs(height) < clear) offset.addScaledVector(pole, clear - height).normalize();
      }
      // Fill most of the space the interface leaves, whatever its shape.
      const free = Math.max(130, clearSpan(size.width, size.height, covered(size.width, size.height)));
      let span = ageing.current ? (ageing.ofGiant ? 1.5 : cloudView.span) : lighting ? 0.86 : crossing ? ECLIPSE_VIEW.span : sculpting ? 0.98 : planet?.rings ? 2.15 * ringScale(planet) : 1.16;
      // Its field reaches far beyond the world itself.
      if (planet?.sky?.lines && !spectacle && !sculpting && !crossing && !ageing.current) span = Math.max(span, 2.5);
      if (planet && moon !== null && moon < planet.moons)
        span = Math.max(span, moonOrbit(planet, moon) + moonLook(planet, moon).size);
      // Every moon has to be in reach of a hand.
      if (planet && !crossing && liningUp(useUniverse.getState(), useMissions.getState().progress))
        for (let k = 0; k < Math.min(planet.moons, MOON_LANES); k++) span = Math.max(span, moonOrbit(planet, k) + moonLook(planet, k).size);
      const reach = settled(b.size) * span;
      const fit = (reach * size.height) / (free * 0.86 * Math.tan((FOV * Math.PI) / 360));
      to = new THREE.Spherical().setFromVector3(offset.multiplyScalar(Math.min(fit, 70)));
    } else if (visitor) {
      const { from: side, reach: usual } = visitors.viewpoint();
      const reach = visitor.kind === 'lost-world' ? (usual * settled(LOST_WORLD_RADIUS)) / LOST_WORLD_RADIUS : usual;
      const free = Math.max(130, clearSpan(size.width, size.height, covered(size.width, size.height)));
      const fit = (reach * size.height) / (free * 0.86 * Math.tan((FOV * Math.PI) / 360));
      to = new THREE.Spherical().setFromVector3(new THREE.Vector3(side.x, side.y, side.z).multiplyScalar(Math.min(fit, 80)));
    } else {
      framed.current = overview();
      to = hearts.framing && view === 'system' ? new THREE.Spherical(framed.current, 0.12, hearts.bearing) : new THREE.Spherical(framed.current, (beside || (view === 'star' && !realSizes && isDarkSun(chosenSun(useUniverse.getState())) && !giantIs(useUniverse.getState().star))) ? HOLE_POLAR : OVERVIEW_POLAR[realSizes ? 'real' : 'usual'], from.theta);
      if (beside) to.theta = bearingOf(runtime.suns[1]!) + Math.PI + PARTNER_ASIDE;
    }
    // Take the short way round, and never swing far from a moon that is breaking up.
    const swing = shortest(to.theta - from.theta);
    to.theta = from.theta + (spectacle && !lighting && !crossing && !hearts.current && !ageing.current ? clamp(swing, -0.7, 0.7) : swing);
    const riding = !!b && (last.current?.id === b.id || move.current?.planetId === b.id);
    const fromTarget = c.target.clone();
    if (b && riding) fromTarget.sub(new THREE.Vector3(b.x, b.y, b.z));
    const fromGathered = view === 'sizes' || runtime.gathered > 0 ? runtime.gathered : null;
    // The further there is to go, the longer it takes.
    const long = clamp((Math.abs(Math.log(from.radius / to.radius)) - 4) * 0.12, 0, 1.2) + (b && !riding ? clamp(Math.log10(fromTarget.distanceTo(target.current.set(b.x, b.y, b.z)) / 60) * 0.35, 0, 1.2) : 0);
    move.current = { t: 0, seconds: seconds < 0.1 ? seconds : seconds + long, fromTarget, from, to, planetId: b ? selectedId : null, visitor: !!visitor, bearing: b ? bearingOf(b.orbit) : beside ? bearingOf(runtime.suns[1]!) : 0, beside, fromGathered, riding, looking: grounded.current.share > 0.01 ? camera.quaternion.clone() : null };
    descent.current = null;
    last.current = null;
    trail.current = null;
    partner.current = null;
  };

  /** Fit the space there is now, keeping the angle and zoom the player chose. */
  const reframe = () => {
    const fit = overview();
    if (framed.current) rescale.current *= fit / framed.current;
    framed.current = fit;
  };

  /** Lets the picture slide only as far as zooming in has pushed parts of it off the screen. */
  const keepInSight = (c: Controls) => {
    const line = runtime.lineup;
    if (!line?.plan) return;
    offset.current.copy(c.target).sub(line.centre as THREE.Vector3);
    const { right, up: rise, plan } = line;
    const spare = clamp(1 - camera.position.distanceTo(c.target) / framed.current, 0, 1);
    const x = clamp(offset.current.dot(right as THREE.Vector3), -plan.reach.x * spare, plan.reach.x * spare);
    const y = clamp(offset.current.dot(rise as THREE.Vector3), -plan.reach.y * spare, plan.reach.y * spare);
    offset.current.copy(standAt(line, { x, y }) as THREE.Vector3).sub(c.target);
    c.target.add(offset.current);
    camera.position.add(offset.current);
  };

  const nonce = useUi((s) => s.viewNonce);
  const view = useUi((s) => s.view);
  const count = useUniverse((s) => s.planets.length);
  const introOpen = useUi((s) => s.dialog === 'intro');
  const cinematic = useUi((s) => s.dialog === 'intro' || s.dialog === 'complete');
  const insets = useUi((s) => s.insets);
  const moon = useUi((s) => s.moon);
  const spectacle = useUi((s) => s.spectacle);
  // Coarse, so the overview only reframes when the system has clearly grown or shrunk.
  const realSizes = useUi((s) => s.realSizes);
  const scope = useUi((s) => s.scope);
  const extent = useUniverse((s) => Math.round(Math.log(systemReach(s, realSizes, scope)) / 0.06));
  // Nor while the warm zone is held, or it would slide out from under the finger.
  const holdingZone = useUi((s) => s.holdingZone || s.carrying !== null);
  const settledExtent = useRef(extent);
  if (!holdingZone) settledExtent.current = extent;
  const reach = settledExtent.current;
  const crowd = useUniverse((s) => (realSizes ? 0 : Math.round(Math.log(Math.max(closeUp(s.star), starReach(s.star) * 1.1)) / 0.06)));

  useEffect(() => {
    if (!hearts.current) hearts.framing = false; // being sent somewhere else
    start(nonce === 0 ? 3.2 : useUi.getState().night ? 2.4 : 1.7);
  }, [nonce]); // eslint-disable-line
  useEffect(() => { if (!introOpen && useUi.getState().view === 'system') start(2.4); }, [introOpen]); // eslint-disable-line
  useEffect(() => { if (useUi.getState().view === 'planet') start(1.4); }, [moon]); // eslint-disable-line
  // Glide back to take in the whole ring; after the moon effect, so this move wins.
  const seen = useRef(false);
  useEffect(() => {
    // The camera has been brought out to catch the moment, so the view stays as it is.
    const keep = !spectacle && useUi.getState().photo;
    if (spectacle && hearts.current) start(calm() ? 0.01 : RISE_SECONDS);
    if ((spectacle || seen.current) && !keep) { if (useUi.getState().view === 'planet') start(!spectacle ? 1.8 : eclipses.current ? (calm() ? 0.01 : 2.8) : firstLights.current ? (calm() ? 0.01 : 4.4) : 6); }
    seen.current = spectacle;
  }, [spectacle]); // eslint-disable-line
  // Step back to the overview when the number of worlds changes.
  useEffect(() => {
    const { view } = useUi.getState();
    if (view === 'sizes' || view === 'visitor') return; // the line-up makes room as it goes
    if (view !== 'planet') start(1.2);
    else if (move.current) start(1.7);
  }, [count]); // eslint-disable-line
  // When the free space changes, a flight sets off again for the right place, but a resting camera must not:
  // the rise in a flight would make the whole system bounce on every resize.
  useEffect(() => {
    if (useUi.getState().view === 'sizes') return; // set out afresh each frame anyway
    const { view } = useUi.getState();
    if (move.current) start(view === 'planet' || view === 'visitor' ? 1.7 : 1.2);
    else if (view !== 'planet' && view !== 'visitor') reframe();
  }, [size.width, size.height, insets]); // eslint-disable-line
  // Fit the wallpaper's frame as well as the space between the panels was filled, and that space again afterwards.
  const wallpaper = useUi((s) => (s.photo ? s.wallpaper : null));
  const span = useRef(0);
  const shape = useRef(wallpaper);
  useEffect(() => {
    const before = span.current;
    span.current = clearSpan(size.width, size.height, margins(size.width, size.height));
    if (shape.current === wallpaper) return;
    shape.current = wallpaper;
    const { view } = useUi.getState();
    if (view === 'planet' || view === 'visitor') rescale.current *= before / span.current;
    else reframe();
  }, [wallpaper, size.width, size.height, insets]); // eslint-disable-line
  // Changing to real sizes comes with a move of its own.
  const scaled = useRef(realSizes);
  useEffect(() => {
    const { view } = useUi.getState();
    if (scaled.current === realSizes && (view === 'system' || (view === 'star' && realSizes))) start(1.2);
  }, [reach]); // eslint-disable-line
  // Up close, make room for a star that has just joined the others.
  useEffect(() => { if (useUi.getState().view === 'star' && !byTheHearth()) start(1.4); }, [crowd]); // eslint-disable-line
  useEffect(() => { scaled.current = realSizes; }, [realSizes]);

  /** Stands on the ground of the world being visited, or carries on down to it. */
  const stand = (c: Controls, dt: number) => {
    const b = stroll.planetId ? runtime.bodies.get(stroll.planetId) : undefined;
    const planet = b && useUniverse.getState().planets.find((p) => p.id === b.id);
    if (!b || !planet) return false;
    const g = grounded.current;
    const { own, lean, spun, eye, at, look, aim, m } = low;
    const flat = 1 - planet.flattening;
    lean.setFromEuler(low.angles.set(b.lean, 0, b.roll));
    own.copy(lean).multiply(spun.setFromAxisAngle(up, b.spin));
    c.target.set(b.x, b.y, b.z);

    // Set off from wherever the camera is now, whether that is up above or somewhere else down here.
    const moment = hatching.current;
    if (g.on !== b.id || g.moment !== moment) {
      if (g.on !== b.id || moment) {
        eye.copy(camera.position).sub(c.target).applyQuaternion(spun.copy(own).invert());
        const high = Math.max(eye.length() / b.radius, 1.001);
        descent.current = { t: 0, seconds: calm() ? 0.01 : moment ? DOWN_BY : DESCENT, way: eye.normalize().clone(), high, looking: spun.multiply(camera.quaternion).clone() };
        g.on = b.id;
      }
      g.moment = moment;
    }

    const ground = grounds.get(b.id)?.();
    const lift = (p: { x: number; y: number; z: number }) => ground?.(p).lift ?? 0;
    const { back, up: rise, aim: over } = stroll.stance(size.width < size.height);
    const behind = walk(stroll.at, { x: -stroll.facing.x, y: -stroll.facing.y, z: -stroll.facing.z }, back);
    // High enough to see over whatever is in between.
    const here = lift(stroll.at);
    let clear = lift(behind.at) + rise;
    for (const part of [0, 0.2, 0.4, 0.6, 0.8]) {
      const between = lift(walk(behind.at, { x: -behind.heading.x, y: -behind.heading.y, z: -behind.heading.z }, back * part).at) + CLEARANCE + (part * (1 - part) * back * back) / 2;
      clear = Math.max(clear, (between - (here + over) * part) / (1 - part));
    }
    const settle = descent.current ? 9 : 3.4;
    const first = descent.current?.t === 0;
    g.eye = first ? clear : damp(g.eye, clear, clear > g.eye ? settle * 1.8 : settle, dt);
    g.at = first ? here : damp(g.at, here, settle, dt);
    eye.copy(behind.at as THREE.Vector3).multiplyScalar(1 + Math.max(g.eye, lift(behind.at) + CLEARANCE));
    at.copy(stroll.at as THREE.Vector3).multiplyScalar(1 + g.at + over);
    look.setFromRotationMatrix(m.lookAt(eye, at, aim.copy(eye).normalize()));

    const d = descent.current;
    if (d) {
      d.t = Math.min(1, d.t + dt / d.seconds);
      const k = easeInOutCubic(d.t);
      const high = eye.length();
      const way = eye.normalize();
      const angle = d.way.angleTo(way);
      low.from.copy(d.looking);
      if (angle > 1e-4) {
        // First round the world, then down to it.
        const round = easeInOutCubic(Math.min(1, d.t * 1.15));
        aim.crossVectors(d.way, way).normalize();
        way.copy(d.way).applyAxisAngle(aim, angle * round);
        low.from.premultiply(low.turned.setFromAxisAngle(aim, angle * round));
      }
      way.multiplyScalar(1 + Math.exp(lerp(Math.log(d.high - 1), Math.log(high - 1), k * k * (1.6 - 0.6 * k))));
      // It looks down at the world for most of the way, and up at the horizon as it arrives.
      look.copy(low.from.slerp(look, easeInOutCubic(clamp(d.t * 1.7 - 0.7, 0, 1))));
      if (d.t >= 1) descent.current = null;
    }
    g.share = damp(g.share, 1, 2.6, dt);
    if (calm()) g.share = 1;
    eye.y *= flat;
    camera.position.copy(eye).multiplyScalar(b.radius).applyQuaternion(own).add(c.target);
    camera.quaternion.copy(own).multiply(look);
    last.current = { id: b.id, x: b.x, z: b.z };
    return true;
  };

  useFrame((_, rawDt) => {
    const c = controls.current;
    if (!c) return;
    const dt = Math.min(rawDt, 0.05);
    const down = useUi.getState().down && stand(c, dt);
    if (!down && grounded.current.on) { grounded.current.on = ''; descent.current = null; stroll.leave(); }
    if (!down) grounded.current.share = calm() ? 0 : damp(grounded.current.share, 0, 3.2, dt);
    if (down) move.current = null;
    if (waiting.current) start(1.7);
    const m = move.current;
    const comparing = view === 'sizes';

    if (m) {
      m.t = Math.min(1, m.t + dt / m.seconds);
      let k = easeInOutCubic(m.t);
      if (m.fromGathered !== null) {
        // The worlds are travelling too, so go exactly as fast as they do.
        const goal = comparing ? 1 : 0;
        k = m.fromGathered === goal ? k : clamp((runtime.gathered - m.fromGathered) / (goal - m.fromGathered), 0, 1);
        m.t = k < 1 ? 0 : 1;
        if (comparing) m.to.radius = framed.current = overview();
      }
      const b = m.planetId ? runtime.bodies.get(m.planetId) : null;
      const visitor = m.visitor ? visitors.focus() : null;
      if ((m.planetId && !b) || (m.visitor && !visitor)) {
        move.current = null;
      } else {
        if (comparing && runtime.lineup) target.current.copy(runtime.lineup.centre as THREE.Vector3);
        else target.current.set((visitor ?? b)?.x ?? 0, (visitor ?? b)?.y ?? 0, (visitor ?? b)?.z ?? 0);
        const turned = b ? shortest(bearingOf(b.orbit) - m.bearing) : m.beside ? shortest(bearingOf(runtime.suns[1]!) - m.bearing) : 0;
        const { from: { radius: before }, to: { radius: after } } = m;
        const gone = m.riding ? m.fromTarget.length() : m.fromTarget.distanceTo(target.current);
        // Rise slightly mid-flight so long moves arc instead of sliding. With next to nowhere to go, as when leaving
        // the title for the same view, that would only tip the whole system up and straight back, like a bounce.
        const far = Math.max(gone / Math.max(before, after), Math.abs(Math.log(before / after)), Math.abs(m.to.theta - m.from.theta));
        const arc = Math.sin(k * Math.PI) * 0.14 * THREE.MathUtils.smoothstep(far, 0.5, 1.5);
        // Between worlds that are a long way apart, step back on the way to see where the journey goes.
        const peak = m.riding || m.fromGathered !== null ? 0 : gone * 0.6;
        const hopping = peak > Math.max(36, before * 1.5, after * 1.5);
        const s = new THREE.Spherical(
          hopping ? Math.pow(peak, Math.sin(k * Math.PI)) * Math.pow(k < 0.5 ? before : after, 1 - Math.sin(k * Math.PI))
            : Math.exp(THREE.MathUtils.lerp(Math.log(before), Math.log(after), k)),
          clamp(THREE.MathUtils.lerp(m.from.phi, m.to.phi, k) - arc, Math.min(0.1, m.from.phi), Math.max(1.54, THREE.MathUtils.lerp(m.from.phi, 1.54, k))),
          THREE.MathUtils.lerp(m.from.theta + (m.riding ? turned : 0), m.to.theta + turned, k),
        );
        // Turn towards the subject as fast as the view closes in, so it stays on screen throughout.
        const zoom = before - after;
        const left = hopping ? (k < 0.5 ? 1 - (0.5 * (s.radius - before)) / (peak - before) : (0.5 * (s.radius - after)) / (peak - after))
          : Math.abs(zoom) > 0.01 && m.fromGathered === null ? (s.radius - after) / zoom : 1 - k;
        if (m.riding) c.target.copy(m.fromTarget).multiplyScalar(left).add(target.current);
        else c.target.lerpVectors(target.current, m.fromTarget, left);
        camera.position.setFromSpherical(s).add(c.target);
        camera.lookAt(c.target); // the controls are off during a move, so they won't
        if (m.looking) camera.quaternion.copy(m.looking.clone().slerp(camera.quaternion, easeInOutCubic(clamp(m.t * 1.35, 0, 1))));
        if (m.t >= 1) {
          move.current = null;
          last.current = b ? { id: b.id, x: b.x, z: b.z } : null;
          trail.current = visitor ? target.current.clone() : null;
        }
      }
    } else if (!down) {
      if (view === 'planet') {
        const { selectedId } = useUniverse.getState();
        const b = selectedId ? runtime.bodies.get(selectedId) : undefined;
        if (b) {
          if (last.current?.id === b.id) {
            // Travel round the star with the world, so its lighting holds still.
            const turn = shortest(bearingOf(b) - bearingOf(last.current));
            offset.current.copy(camera.position).sub(c.target).applyAxisAngle(up, turn);
            c.target.set(b.x, 0, b.z);
            camera.position.copy(c.target).add(offset.current);
          }
          last.current = { id: b.id, x: b.x, z: b.z };
        }
      } else if (view === 'visitor') {
        const v = visitors.focus();
        if (v && trail.current) {
          offset.current.set(v.x, v.y, v.z).sub(trail.current);
          c.target.add(offset.current);
          camera.position.add(offset.current);
          trail.current.set(v.x, v.y, v.z);
        }
      } else if (besideHole()) {
        const star = runtime.suns[1]!;
        const now = bearingOf(star);
        if (partner.current !== null) camera.position.applyAxisAngle(up, shortest(now - partner.current));
        partner.current = now;
        // Looked at from the other side, the view stays clear of the partner: nearer than it, or further off.
        const far = camera.position.length();
        const clear = star.radius * 2;
        if (camera.position.distanceTo(offset.current.set(star.x, 0, star.z)) < clear) {
          const along = camera.position.dot(offset.current) / far;
          const half = Math.sqrt(Math.max(0, along * along - offset.current.lengthSq() + clear * clear));
          camera.position.multiplyScalar((far > along ? along + half : along - half) / far);
        }
      } else if (comparing) reframe(); // worlds may be growing, arriving or leaving, so the line-up is set out afresh each frame
      if (Math.abs(rescale.current - 1) > 1e-4) {
        const step = Math.pow(rescale.current, 1 - Math.exp(-7 * dt));
        camera.position.sub(c.target).multiplyScalar(step).add(c.target);
        rescale.current /= step;
      }
      if (comparing) keepInSight(c);
    }
    c.enabled = !move.current && !down;
    // The line-up is a flat picture: dragging slides it, and zooming heads for the pointer.
    const flat = comparing && !move.current;
    c.enableRotate = !flat;
    c.enablePan = flat;
    c.zoomToCursor = flat;
    c.mouseButtons.LEFT = flat ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
    c.touches.ONE = flat ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
    c.autoRotate = cinematic && !hearts.framing; // hearts stay the right way up
    const b = view === 'planet' && last.current ? runtime.bodies.get(last.current.id) : undefined;
    c.minDistance = move.current ? 0 : flat ? framed.current / 16 : view === 'visitor' ? 3.4 : b ? b.radius * 2.4 : besideHole() ? 3.2 : Math.max(isDark(useUniverse.getState().star) ? 3.2 : 8, runtime.starRadius * 2.4);
    c.maxDistance = move.current ? Infinity : flat ? framed.current * 1.15 : b || view === 'visitor' ? 90 : Math.max(MAX_DISTANCE, systemDistance(size.width, size.height, 'all') * 1.3);
    // Limits are for where a glide ends. Cutting one short on the way would leave it too close.
    c.minDistance /= Math.max(1, rescale.current);
    c.maxDistance /= Math.min(1, rescale.current);

    // Slide the picture so the subject sits in the space the interface leaves.
    const edge = covered(size.width, size.height);
    const sx = (edge.right - edge.left) / 2;
    const sy = (edge.bottom - edge.top) / 2;
    const slide = (firstLights.current || eclipses.current || hearts.current || ageing.current) && calm() ? 1e3 : 4;
    shift.current.x = damp(shift.current.x, sx, slide, dt);
    shift.current.y = damp(shift.current.y, sy, slide, dt);
    // A jolt when a moon breaks, unless the player has asked for less motion.
    const age = wrecks.current?.age ?? 9;
    const shake = age < 2 && !calm() ? size.height * 0.011 * Math.exp(-age * 3.2) : 0;
    // Worlds at their real sizes can be so small that the camera comes closer than it usually sees.
    let nearest = Infinity;
    for (const w of runtime.bodies.values()) nearest = Math.min(nearest, Math.hypot(camera.position.x - w.x, camera.position.y - w.y, camera.position.z - w.z) - w.radius);
    // Far back there is nothing near to see, and starting further out keeps what is there in the right order.
    const away = camera.position.length();
    const clear = Math.min(nearest, away - runtime.starRadius, useUniverse.getState().belts.length || useUniverse.getState().dust.length ? Math.abs(camera.position.y) : Infinity);
    (camera as THREE.PerspectiveCamera).near = clear > 100 ? clear * 0.02 : clamp(nearest * (down ? 0.14 : 0.4), down ? 0.0002 : 0.001, 0.1);
    (camera as THREE.PerspectiveCamera).far = Math.max(7600, away * 8);
    (camera as THREE.PerspectiveCamera).fov = lerp(lerp(FOV, LONG_FOV, runtime.gathered), GROUND_FOV[size.width < size.height ? 'tall' : 'wide'], easeInOutCubic(grounded.current.share));
    (camera as THREE.PerspectiveCamera).setViewOffset(
      size.width, size.height, shift.current.x + shake * Math.sin(age * 61), shift.current.y + shake * Math.cos(age * 47), size.width, size.height,
    );
  }, -2);

  return (
    <OrbitControls
      ref={controls as never}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.055}
      rotateSpeed={0.55}
      zoomSpeed={0.7}
      minPolarAngle={0.12}
      maxPolarAngle={Math.PI * 0.86}
      autoRotateSpeed={0.35}
    />
  );
}
export { FOV };
