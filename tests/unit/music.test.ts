import { beforeEach, describe, expect, it } from 'vitest';
import { pluck, type Instrument } from '../../src/audio/voices';
import { moveWorld } from '../../src/app/actions';
import { MISSIONS, nextMission } from '../../src/missions/catalog';
import { currentStepIndex } from '../../src/missions/missionEngine';
import { readyForHearts } from '../../src/missions/stableSystem';
import { FACES, faceAt, faceStep, facesOf, outlines } from '../../src/simulation/crystal';
import { FITS, HEART, Loom, fitDistance, keepsTime, pairsOf, partnerOf, ratioOf, settle } from '../../src/simulation/harmony';
import { RISE_SECONDS, hearts } from '../../src/simulation/hearts';
import {
  HUM_AFTER, HUM_EVERY, NOTES_PER_LAP, OrbitMusic, TUNE_RANGE, VOICES, hertz, homeStep, hums, isTuned, noteEvery, noteName, randomTune, stepOf, tuneOf, voiceOf,
} from '../../src/simulation/music';
import { orbitalPeriod } from '../../src/simulation/orbitalPhysics';
import { DISTANCE_SCALE, MAX_PLANETS, MAX_WORLDS, NEAR_SCALE, TRIO, TYPE_INFO, createPlanet, createTrio, initialPlanets } from '../../src/simulation/planetFactory';
import { canAddWater, canSeedLife, canThickenAir } from '../../src/simulation/terraforming';
import { captureSave } from '../../src/persistence/saveManager';
import { parseSave } from '../../src/persistence/schema';
import { initialMissions, useMissions } from '../../src/store/missionStore';
import { useSettings } from '../../src/store/settingsStore';
import { currentWarmth, initialUniverse, useUniverse } from '../../src/store/universeStore';
import type { Planet, PlanetType } from '../../src/types/planet';

const TAU = Math.PI * 2;
const at = (distance: number, extra: Partial<Planet> = {}) => createPlanet('rocky', { distance, seed: 7, ...extra });
const u = () => useUniverse.getState();
const m = () => useMissions.getState();

beforeEach(() => {
  u().replace(initialUniverse());
  m().replace(initialMissions());
  useSettings.setState({ music: false });
});

describe('music of the orbits', () => {
  it('plays eight notes a lap: every 2.5 seconds close in, every 10 where Earth is', () => {
    expect(noteEvery(at(0.4))).toBeCloseTo(2.53, 1);
    expect(noteEvery(at(1))).toBeCloseTo(10, 5);
    expect(hums(at(4.5))).toBe(false);
    expect(hums(at(6))).toBe(true);
    expect(noteEvery(at(5.1))).toBeGreaterThan(HUM_AFTER);
  });

  it('only ever uses five notes, whatever is built', () => {
    const scale = [0, 2, 4, 7, 9];
    for (let s = -5; s < 32; s++) {
      const semitones = Math.round(12 * Math.log2(hertz(s) / 65.406));
      expect(scale).toContain(((semitones % 12) + 12) % 12);
    }
    for (let i = 0; i <= DISTANCE_SCALE.steps; i++) expect(Number.isInteger(homeStep(at(DISTANCE_SCALE.fromStep(i))))).toBe(true);
  });

  it('gives quick worlds high notes and slow ones deep notes', () => {
    const steps = [0.4, 0.7, 1, 1.6, 2.5, 4].map((d) => homeStep(at(d)));
    expect([...steps].sort((a, b) => b - a)).toEqual(steps);
    expect(new Set(steps).size).toBe(steps.length);
  });

  it('plays each note once as a world goes round, and nothing while time stands still', () => {
    const band = new OrbitMusic();
    const p = at(1, { moons: 2 });
    const bodies = new Map([[p.id, { phase: 0, anomaly: 0 }]]);
    band.advance([p], bodies, true, true, 1); // its opening note
    const beats: number[] = [];
    let chimes = 0;
    for (let i = 1; i <= 400; i++) {
      bodies.set(p.id, { phase: (i / 400) * TAU * 0.9999, anomaly: 0 });
      for (const n of band.advance([p], bodies, true, true, 0.05)) if (n.voice === 'chime') chimes++; else beats.push(n.beat);
    }
    expect(beats).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(chimes).toBe(2);
    for (let i = 0; i < 100; i++) expect(band.advance([p], bodies, true, false, 0.1)).toEqual([]);
  });

  it('strikes up from the star outwards when it is turned on, and is silent when off', () => {
    const band = new OrbitMusic();
    const worlds = [at(2), at(0.5), at(1), at(40)];
    const bodies = new Map(worlds.map((p) => [p.id, { phase: 1, anomaly: 1 }]));
    for (let i = 0; i < 50; i++) expect(band.advance(worlds, bodies, false, true, 0.1)).toEqual([]);
    const heard: string[] = [];
    for (let i = 0; i < 40; i++) for (const n of band.advance(worlds, bodies, true, true, 0.05)) if (n.voice !== 'hum') heard.push(n.planetId);
    expect(heard).toEqual([worlds[1]!.id, worlds[2]!.id, worlds[0]!.id]);
  });

  it('has a voice for every kind of world, none of them too loud or cut short', () => {
    for (const type of Object.keys(TYPE_INFO) as PlanetType[]) expect(VOICES[type]).toBeTruthy();
    for (const v of ['wood', 'bell', 'harp', 'glass', 'horn', 'crystal', 'chime', 'hum'] as Instrument[]) {
      const samples = pluck(v, hertz(12), 8000);
      const peak = samples.reduce((a, s) => Math.max(a, Math.abs(s)), 0);
      expect(peak).toBeGreaterThan(0.2);
      expect(peak).toBeLessThanOrEqual(1.0001);
      expect(Math.abs(samples[0]!)).toBeLessThan(0.2);
      expect(Math.abs(samples.at(-1)!)).toBeLessThan(0.001);
      expect(samples.every(Number.isFinite)).toBe(true);
    }
  });
});

describe('music chosen for a world', () => {
  const TUNE = [0, 5, -1, 2, 4, 3, 1, 0];
  /** Everything a world plays in one lap, moons aside, or in this many seconds if it is too far out to wait for. */
  const listen = (p: Planet, seconds = 0) => {
    const band = new OrbitMusic();
    const bodies = new Map([[p.id, { phase: 0, anomaly: 0 }]]);
    if (seconds) return Array.from({ length: seconds }, () => band.advance([p], bodies, true, true, 1)).flat();
    band.advance([p], bodies, true, true, 1);
    return Array.from({ length: 400 }, (_, i) => {
      bodies.set(p.id, { phase: (((i + 1) / 400) * TAU) % TAU, anomaly: 0 });
      return band.advance([p], bodies, true, true, 0.05);
    }).flat().filter((n) => n.voice !== 'chime');
  };

  it('is what the world plays, one note after another', () => {
    const p = at(1, { voice: 'harp', tune: TUNE });
    const heard = listen(p);
    expect(heard.map((n) => n.step - homeStep(p))).toEqual([...TUNE.slice(1), TUNE[0]]);
    expect(new Set(heard.map((n) => n.voice))).toEqual(new Set(['harp']));
  });

  it('can change the instrument and leave the tune, or the tune and leave the instrument', () => {
    const own = at(1);
    expect(isTuned(own)).toBe(false);
    expect(tuneOf(at(1, { voice: 'bell' }))).toEqual(tuneOf(own));
    expect(voiceOf(at(1, { tune: TUNE }))).toBe(VOICES.rocky);
    expect(voiceOf({ ...own, type: 'ocean' })).toBe('bell');
    expect(voiceOf({ ...own, type: 'ocean', voice: 'horn' })).toBe('horn');
  });

  it('still sits higher the closer the world is', () => {
    const steps = [0.4, 1, 2.5].map((d) => stepOf(at(d, { tune: TUNE }), 1));
    expect([...steps].sort((a, b) => b - a)).toEqual(steps);
    expect(new Set(steps).size).toBe(3);
  });

  it('takes the place of the hum on a distant world, a note at a time', () => {
    const long = HUM_EVERY * (NOTES_PER_LAP + 1);
    expect(new Set(listen(at(200), long).map((n) => n.voice))).toEqual(new Set(['hum']));
    const heard = listen(at(200, { voice: 'glass', tune: TUNE }), long);
    expect(new Set(heard.map((n) => n.voice))).toEqual(new Set(['glass']));
    expect(heard.slice(0, 8).map((n) => n.beat)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(heard.slice(0, 8).map((n) => n.step - heard[0]!.step)).toEqual(TUNE);
    // Deep, but not so deep that a phone can't play it.
    for (const n of heard) expect(hertz(n.step)).toBeGreaterThan(90);
  });

  it('shuffles into tunes that move, stay on the pad and end near home', () => {
    const [low, high] = TUNE_RANGE;
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const tune = randomTune();
      seen.add(tune.join());
      expect(tune).toHaveLength(NOTES_PER_LAP);
      expect(tune.every((n) => Number.isInteger(n) && n >= low && n <= high)).toBe(true);
      expect(tune.every((n, k) => k === 0 || n !== tune[k - 1])).toBe(true);
      expect(tune[0]).toBe(0);
      expect(tune.at(-1)).toBeGreaterThanOrEqual(0);
      expect(tune.at(-1)).toBeLessThanOrEqual(2);
    }
    expect(seen.size).toBeGreaterThan(200);
    for (let seed = 0; seed < 60; seed++) expect(tuneOf({ seed, tune: null }).every((n) => n >= low && n <= high)).toBe(true);
  });

  it('names notes the way they sound', () => {
    expect([0, 1, 2, 3, 4, 5, -1].map(noteName)).toEqual(['C', 'D', 'E', 'G', 'A', 'C', 'A']);
  });
});

describe('worlds that keep time', () => {
  it('puts two laps to one at 1.59 times the distance', () => {
    const inner = at(0.8);
    const d = fitDistance(at(1), inner, HEART, 'outside');
    expect(d / 0.8).toBeCloseTo(1.587, 3);
    expect(orbitalPeriod(d) / orbitalPeriod(0.8)).toBeCloseTo(2, 9);
    expect(keepsTime(inner, at(d))).toBe(true);
    expect(keepsTime(inner, at(d * 1.004))).toBe(false);
  });

  it('allows for worlds that have been sped up or slowed down', () => {
    const inner = at(0.8, { orbitSpeed: 2 });
    const outer = at(1, { orbitSpeed: 0.5 });
    const d = fitDistance(outer, inner, HEART, 'outside');
    expect(ratioOf(inner, { ...outer, distance: d })).toBeCloseTo(2, 9);
  });

  it('finds pairs, but not the ones another world already joins up', () => {
    const a = at(0.7);
    const b = at(fitDistance(at(1), a, HEART, 'outside'));
    const c = at(fitDistance(at(1), b, HEART, 'outside'));
    expect(pairsOf([c, a, b]).map((p) => [p.inner, p.outer])).toEqual([[a.id, b.id], [b.id, c.id]]);
    expect(pairsOf([a, c]).map((p) => p.fit.quick)).toEqual([4]);
    expect(partnerOf([a, b], a.id)?.other.id).toBe(b.id);
    expect(partnerOf([a, at(1)], a.id)).toBeNull();
  });

  it('leaves the worlds a new game starts with out of step', () => {
    expect(pairsOf(initialPlanets())).toEqual([]);
  });

  it('strings a pattern once round, and closes it when the outer world has gone round often enough', () => {
    for (const fit of FITS) {
      const a = at(0.8);
      const b = at(fitDistance(at(1), a, fit, 'outside'));
      const loom = new Loom();
      const steps = 400;
      const turned = (TAU * fit.slow) / steps;
      let closed = 0;
      for (let i = 0; i < steps * 2.5; i++) {
        closed += loom.advance([a, b], new Map([[b.id, { turned }]]), true, 0.05).length;
        if (i < steps - 2) expect(closed).toBe(0);
      }
      expect(closed).toBe(1);
      expect(loom.slots[0]!.shown).toBeGreaterThan(0.95);
      // Out of step again, it fades away.
      for (let i = 0; i < 100; i++) loom.advance([a, { ...b, distance: b.distance * 1.05 }], new Map(), true, 0.05);
      expect(loom.slots.every((s) => s === null)).toBe(true);
    }
  });
});

describe('the catch on the distance slider', () => {
  const inner = at(0.7);
  const mine = at(1.4);
  const fit = fitDistance(mine, inner, HEART, 'outside');

  it('catches a dragged world gently near a fit, and leaves it alone elsewhere', () => {
    expect(settle([inner, mine], mine.id, fit * 1.03, true)).toBeCloseTo(fit, 9);
    expect(settle([inner, mine], mine.id, fit * 0.97, true)).toBeCloseTo(fit, 9);
    expect(settle([inner, mine], mine.id, fit * 1.07, true)).toBe(fit * 1.07);
    expect(settle([mine], mine.id, 1.3, true)).toBe(1.3);
  });

  it('holds out for the partner a mission asks for, whatever else is near', () => {
    const wanted = { id: inner.id, side: 'outside' as const };
    const other = { ...inner, id: 'other', distance: fit * 1.02 * 1.31 };
    for (const off of [0.96, 1.02, 1.04]) expect(settle([inner, mine, other], mine.id, fit * off, true, wanted)).toBeCloseTo(fit, 9);
    // Further off it stays where it was put, and is not taken by some other pattern.
    for (const off of [1.12, 1.2, 1.3, 1.4]) expect(settle([inner, mine, other], mine.id, fit * off, true, wanted)).toBe(fit * off);
  });

  it('never holds on to a world moved one step at a time', () => {
    let d: number = 0.75;
    let caught = 0;
    for (let i = 0; i < 200; i++) {
      const next = settle([inner, mine], mine.id, DISTANCE_SCALE.fromStep(DISTANCE_SCALE.toStep(d) + 1), false);
      expect(next).toBeGreaterThan(d);
      if (keepsTime(inner, at(next))) caught++;
      d = next;
    }
    expect(caught).toBe(1);
  });

  it('only acts while the music is on', () => {
    u().replace({ ...initialUniverse(), planets: [inner, mine] });
    moveWorld(mine.id, fit * 1.02, true);
    expect(u().planets[1]!.distance).toBe(fit * 1.02);
    useSettings.setState({ music: true });
    moveWorld(mine.id, fit * 1.02, true);
    expect(u().planets[1]!.distance).toBeCloseTo(fit, 9);
  });

  it('survives being saved, with its place kept exactly', () => {
    const exact = at(fit);
    u().replace({ ...initialUniverse(), planets: [inner, exact] });
    const back = parseSave(JSON.parse(JSON.stringify(captureSave())));
    expect(pairsOf(back.universe.planets)).toHaveLength(1);
  });
});

describe('A Stable Solar System', () => {
  const def = MISSIONS['stable-system']!;
  const step = () => def.steps[currentStepIndex(def, { planets: u().planets, selectedId: u().selectedId, progress: m().progress, warmth: currentWarmth(), star: u().star })]?.id;
  const evaluate = () => m().evaluate(u().planets, u().selectedId, true, currentWarmth());
  const find = (id: string) => u().planets.find((p) => p.id === id)!;
  const begin = () => {
    u().replace({ ...u(), mode: 'discovery' });
    m().start(def.id);
    expect(step()).toBe('create');
    expect(u().addWorlds(def.createWorlds(currentWarmth(), u().planets))).toBe(true);
    m().assignPlanet(def.mainWorld!);
    evaluate();
  };

  it('comes after Two Moons, plays through and unlocks the crystal', () => {
    expect(nextMission(['first-life', 'frozen-frontier', 'ring-maker', 'ocean-of-life', 'two-moons'])?.id).toBe(def.id);
    begin();
    expect(step()).toBe('listen');
    m().mark('music');
    evaluate();
    expect(step()).toBe('lyra');
    expect(readyForHearts(u(), m().progress)).toBe(false);
    const lyra = fitDistance(find('lyra'), find('pip'), HEART, 'outside');
    moveWorld('lyra', lyra * 1.06, true); // the mission's own fit catches from further off
    expect(find('lyra').distance).toBeCloseTo(lyra, 9);
    evaluate();
    expect(step()).toBe('bo');
    moveWorld('bo', fitDistance(find('bo'), find('lyra'), HEART, 'outside') * 0.95, true);
    evaluate();
    expect(step()).toBe('hearts');
    expect(readyForHearts(u(), m().progress)).toBe(true);
    expect(m().completed).not.toContain(def.id);
    m().mark('hearts');
    evaluate();
    expect(m().completed).toContain(def.id);
    expect(m().unlocked).toContain('crystal');
  });

  it('starts out of step, with each world well away from where it belongs', () => {
    begin();
    const [pip, lyra, bo] = TRIO.map(find) as [Planet, Planet, Planet];
    expect(pairsOf([pip, lyra, bo])).toEqual([]);
    expect(lyra.distance / pip.distance).toBeGreaterThan(1.25);
    expect(bo.distance / lyra.distance).toBeGreaterThan(1.25);
    // Neither should be caught just by being touched, and a finger has room to take hold: the slider is 260 pixels long on the smallest phone.
    for (const [w, inner] of [[lyra, pip], [bo, lyra]] as const) {
      const lined = fitDistance(w, { ...inner, distance: inner === lyra ? fitDistance(lyra, pip, HEART, 'outside') : inner.distance }, HEART, 'outside');
      expect(Math.abs(NEAR_SCALE.share(w.distance) - NEAR_SCALE.share(lined)) * 260).toBeGreaterThan(20);
    }
    expect(Math.abs(Math.log(lyra.distance / fitDistance(lyra, pip, HEART, 'outside')))).toBeGreaterThan(0.08);
  });

  it('can be reached one step at a time, for anyone using the keyboard', () => {
    begin();
    m().mark('music');
    for (const [id, inner] of [['lyra', 'pip'], ['bo', 'lyra']] as const) {
      const way = Math.sign(fitDistance(find(id), find(inner), HEART, 'outside') - find(id).distance);
      for (let i = 0; i < 60 && !keepsTime(find(inner), find(id)); i++) moveWorld(id, NEAR_SCALE.fromStep(NEAR_SCALE.toStep(find(id).distance) + way), false);
      expect(keepsTime(find(inner), find(id))).toBe(true);
    }
  });

  it('needs nobody to delete a world, and starts afresh when played again', () => {
    const full = Array.from({ length: MAX_PLANETS }, (_, i) => at(0.5 + i * 0.4, { id: `w${i}`, seed: i + 1 }));
    u().replace({ ...initialUniverse(), planets: full });
    begin();
    expect(u().planets).toHaveLength(MAX_WORLDS);
    const before = find('bo').distance;
    u().updatePlanet('bo', { distance: 9 });
    m().replace(initialMissions()); // finished, and played again
    begin();
    expect(u().planets).toHaveLength(MAX_WORLDS);
    expect(find('bo').distance).toBe(before);
    // And such a universe can be saved and opened again.
    expect(parseSave(JSON.parse(JSON.stringify(captureSave()))).universe.planets).toHaveLength(MAX_WORLDS);
  });

  it('leaves room round the orbits the three will end up on', () => {
    const [pip] = createTrio(initialPlanets());
    const goals = [pip!.distance, pip!.distance * 1.587, pip!.distance * 2.52];
    for (const p of initialPlanets()) for (const g of goals) expect(Math.abs(p.distance - g)).toBeGreaterThan(0.06);
  });

  it('turns both hearts the same way, closing the outer one last', () => {
    const bodies = new Map([['pip', { phase: 1.1, omega: 0.4 }], ['lyra', { phase: 4, omega: 2 }], ['bo', { phase: 2.2, omega: 5 }]]);
    expect(hearts.begin(TRIO, bodies)).toBe(true);
    const point = (a: string, b: string) => 2 * (bodies.get(b)!.phase + bodies.get(b)!.omega) - (bodies.get(a)!.phase + bodies.get(a)!.omega);
    let over = false;
    let seconds = 0;
    const laps = { lyra: 0, bo: 0 };
    let inner = 0;
    let outer = 0;
    while (!over && seconds < 60) {
      over = hearts.advance(1 / 60);
      seconds += 1 / 60;
      for (const [id, turn] of hearts.led) bodies.get(id)!.phase += turn;
      if (hearts.weaving) {
        laps.lyra += hearts.led.get('lyra')! / TAU;
        laps.bo += hearts.led.get('bo')! / TAU;
        if (!inner && laps.lyra >= 1) inner = seconds;
        if (!outer && laps.bo >= 1) outer = seconds;
        const off = Math.abs((((point('pip', 'lyra') - point('lyra', 'bo')) % TAU) + TAU + 3) % TAU - 3);
        if (seconds > RISE_SECONDS + 0.1) expect(off).toBeLessThan(0.01);
      }
    }
    expect(over).toBe(true);
    expect(inner).toBeGreaterThan(RISE_SECONDS + 3);
    expect(outer).toBeGreaterThan(inner + 4);
    expect(seconds).toBeGreaterThan(outer + 3);
    expect(seconds).toBeLessThan(28);
    hearts.reset();
  });
});

describe('the Crystal world', () => {
  it('is a closed gem with every face in use', () => {
    for (const seed of [1, 58, 733, 9001]) {
      const faces = facesOf(seed);
      const sheets = outlines(faces);
      expect(faces).toHaveLength(FACES);
      expect(sheets.filter((s) => s.length >= 3).length).toBeGreaterThan(FACES - 3);
      for (const c of sheets.flat()) {
        const r = Math.hypot(c.x, c.y, c.z);
        expect(r).toBeGreaterThan(0.88);
        expect(r).toBeLessThan(1.16);
      }
    }
  });

  it('knows which face is under a finger', () => {
    const faces = facesOf(58);
    outlines(faces).forEach((corners, i) => {
      if (corners.length < 3) return;
      const f = faces[i]!;
      const middle = (k: 'x' | 'y' | 'z') => corners.reduce((a, c) => a + c[k], 0) / corners.length;
      const from = { x: middle('x') + f.x * 5, y: middle('y') + f.y * 5, z: middle('z') + f.z * 5 };
      expect(faceAt(faces, from, { x: -f.x, y: -f.y, z: -f.z })).toBe(i);
    });
    expect(faceAt(faces, { x: 5, y: 3, z: 0 }, { x: -1, y: 0, z: 0 })).toBe(-1);
    expect(faceAt(faces, { x: 5, y: 0, z: 0 }, { x: 1, y: 0, z: 0 })).toBe(-1);
    const steps = faces.map(faceStep);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(10);
    expect(Math.max(...steps)).toBeLessThanOrEqual(24);
  });

  it('has nothing to flood or plant, and can be saved', () => {
    const gem = createPlanet('crystal', { distance: 1.1 });
    for (const check of [canAddWater, canSeedLife, canThickenAir]) expect(check(gem).ok).toBe(false);
    u().replace({ ...initialUniverse(), planets: [gem] });
    expect(parseSave(JSON.parse(JSON.stringify(captureSave()))).universe.planets[0]!.type).toBe('crystal');
  });
});
