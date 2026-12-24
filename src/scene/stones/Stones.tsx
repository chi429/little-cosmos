import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ringStone, stoneChosen } from '../../app/stones';
import { FINDS, countryOf, hasFinds, sameCountry, scatter, type Country, type Find, type Stone } from '../../simulation/finds';
import { FALLEN, falling } from '../../simulation/falling';
import { grounds, type Ground } from '../../simulation/ground';
import { runtime } from '../../simulation/runtime';
import { stones } from '../../simulation/stones';
import { stroll } from '../../simulation/stroll';
import { useIsLowQuality } from '../../store/settingsStore';
import { currentWarmth, useUniverse } from '../../store/universeStore';
import type { Stroke } from '../../types/planet';
import { damp } from '../../utils/math';
import { apart, level, turn, walk, type Point } from '../../utils/sphere';
import { GRASS_REACH, needsPlanting, plant } from '../creatures/grass';
import { surfaces } from '../planets/appearance';
import { intoWorld, ontoLand } from '../planets/touch';
import { fallenOn } from '../../app/fallenStar';
import { FROM_GROUND, createStoneMaterial } from './look';
import { finishGrit } from './grit';
import { shapeOf } from './shapes';

/** How many places round the player are looked at for a stone, and for the crumbs that lie between them. */
const PLACES = { high: 300, low: 220 };
const CRUMBS = { high: 1100, low: 380 };
/** As many of one kind as there is room for, and as many crumbs of it. */
const ROOM = { high: 300, low: 220 };
const CRUMB_ROOM = { high: 900, low: 380 };
/** A crumb is this much smaller. A dune or a bead is no smaller than it is. */
const CRUMB = 0.34;
const WHOLE: readonly Find[] = ['singing-sand', 'glass-bead'];
/** Seconds for one lot to go and another to come, when the world changes. */
const CHANGE = 0.7;

/** Whether everything that is in only one of these is too far away to make any difference here. */
const outOfReach = (a: readonly Stroke[], b: readonly Stroke[], at: Point) => [...a.filter((s) => !b.includes(s)), ...b.filter((s) => !a.includes(s))].every(({ path, size }) => {
  for (let i = 0; i < path.length; i += 3) if (apart({ x: path[i]!, y: path[i + 1]!, z: path[i + 2]! }, at) < GRASS_REACH * 1.2 + size * 1.5) return false;
  return true;
});

/** Whether the land round here is as high as it was. */
const sameGround = (a: Ground | null, b: Ground | null, at: Point) => a === b || (!!a && !!b && [0, 1, 2, 3, 4, 5, 6].every((i) => {
  const q = i ? walk(at, turn(level({ x: 0, y: 1, z: 0 }, at), at, i * 1.047), GRASS_REACH * (i % 2 ? 0.9 : 0.5)).at : at;
  return Math.abs(a(q).lift - b(q).lift) < 1e-4;
}));

/** The stones underfoot. They are only there while somebody is down among them. */
export function Stones() {
  const low = useIsLowQuality();
  const kind = low ? 'low' : 'high';
  const outer = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group>(null);
  const laid = useRef<{ at: Point; id: string; country: Country; life: number; ground: Ground | null; star: boolean } | null>(null);
  const grown = useRef(1);
  const { material, beds, places, crumbs } = useMemo(() => {
    const material = createStoneMaterial();
    const bed = (find: Find, detail: 'low' | 'high' | 'crumb', room: number) => {
      const geometry = shapeOf(find, detail);
      const spots = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(THREE.DynamicDrawUsage);
      const lies = new THREE.InstancedBufferAttribute(new Float32Array(room * 2), 2).setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('aSpot', spots);
      geometry.setAttribute('aLie', lies);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.raycast = () => {};
      mesh.visible = false;
      return { mesh, spots, lies, room };
    };
    // The large ones first, in the order of FINDS, and then the crumbs, which are made of far fewer triangles.
    const beds = [...FINDS.map((f) => bed(f, kind, ROOM[kind])), ...FINDS.map((f) => bed(f, 'crumb', CRUMB_ROOM[kind]))];
    laid.current = null;
    return { material, beds, places: new Float32Array(PLACES[kind] * 4), crumbs: new Float32Array(CRUMBS[kind] * 4) };
  }, [kind]);
  useEffect(() => () => { material.dispose(); for (const { mesh } of beds) mesh.geometry.dispose(); }, [material, beds]);
  const s = useMemo(() => ({ eye: new THREE.Vector3() }), []);

  useFrame(({ camera }, raw) => {
    const id = stroll.planetId ?? laid.current?.id;
    const b = id ? runtime.bodies.get(id) : undefined;
    const skin = id ? surfaces.get(id) : undefined;
    const planet = id ? useUniverse.getState().planets.find((p) => p.id === id) : undefined;
    if (!outer.current || !spin.current) return;
    // They are still there for a moment as somebody leaves.
    const shown = !!b && !!skin && hasFinds(planet) && skin.uClear.value > 0.02;
    outer.current.visible = shown;
    if (!shown) { if (!stroll.planetId) { laid.current = null; if (stones.planetId) stones.reset(); } return; }
    finishGrit();
    const dt = Math.min(raw, 0.1);
    stones.advance(dt);
    // Somebody has got to the one they were going to see.
    if (stones.due && !stroll.trip) { const there = stones.due; stones.due = null; if (stroll.planetId) ringStone(there); }
    outer.current.position.set(b.x, b.y, b.z);
    outer.current.rotation.set(b.lean, 0, b.roll);
    outer.current.scale.set(b.radius, b.radius * (1 - planet!.flattening), b.radius);
    spin.current.rotation.y = b.spin;
    const { uniforms: u } = material;
    for (const name of FROM_GROUND) u[name]!.value = skin[name].value;

    if (stroll.planetId) {
      const ground = grounds.get(id!)?.() ?? null;
      const country = countryOf(planet!, currentWarmth());
      const was = laid.current;
      const moved = !was || was.id !== id || needsPlanting(was.at, stroll.at);
      const star = fallenOn(id!);
      // Something came down over the horizon, and nothing here is any different.
      const farOff = !!was && was.id === id && (was.country.shaped !== country.shaped || was.ground !== ground) && sameCountry({ ...was.country, shaped: country.shaped }, country)
        && outOfReach(was.country.shaped, country.shaped, stroll.at) && sameGround(was.ground, ground, stroll.at);
      const changed = !farOff && !!was && was.id === id && (!sameCountry(was.country, country) || Math.abs(was.life - planet!.life) > 0.12 || was.ground !== ground);
      // What was here goes first, and then there is something else.
      grown.current = THREE.MathUtils.clamp(grown.current + ((changed ? -1 : 1) * dt * 2) / CHANGE, 0, 1);
      if (ground && (moved || farOff || was!.star !== star || (changed && grown.current === 0))) {
        // Walking on brings more of the same, until the old ones have gone.
        const [as, life] = changed && grown.current > 0 && was ? [was.country, was.life] : [country, planet!.life];
        laid.current = { at: stroll.at, id: id!, country: as, life, ground, star };
        const list = scatter(as, places, plant(stroll.at, places), ground, life);
        const small = scatter(as, crumbs, plant(stroll.at, crumbs), ground, life).filter((c) => !WHOLE.includes(c.kind) && list.every((o) => apart(o.at, c.at) > o.size * 0.7));
        // What fell is there as well, whatever else is.
        if (star) list.unshift(FALLEN);
        stones.lay(id!, list);
        const counts = beds.map(() => 0);
        const put = (stone: Stone, size: number, from: number) => {
          const i = from + FINDS.indexOf(stone.kind);
          const { spots, lies, room } = beds[i]!;
          const n = counts[i]!;
          if (n >= room) return;
          spots.setXYZW(n, stone.at.x, stone.at.y, stone.at.z, stone.own);
          lies.setXY(n, ground(stone.at).lift, size);
          counts[i]!++;
        };
        for (const stone of list) put(stone, stone.size, 0);
        for (const crumb of small) put(crumb, crumb.size * CRUMB, FINDS.length);
        beds.forEach(({ mesh, spots, lies }, i) => {
          mesh.geometry.instanceCount = counts[i]!;
          mesh.visible = counts[i]! > 0;
          spots.needsUpdate = lies.needsUpdate = true;
        });
      }
      u.uFocus!.value.copy(stroll.at as THREE.Vector3);
    }
    const { at, much } = falling.light;
    u.uFlare!.value.set(at.x, at.y, at.z, falling.planetId === id ? much : 0);
    u.uReach!.value = GRASS_REACH;
    u.uGrown!.value = grown.current;
    const { chosen, held, hop } = stones;
    if (chosen) u.uHop!.value.set(chosen.at.x, chosen.at.y, chosen.at.z, hop); else u.uHop!.value.set(0, 0, 0, 0);
    u.uPick!.value = damp(u.uPick!.value, chosen && stoneChosen() ? 1 : 0, 6, dt);
    if (held) u.uGone!.value.set(held.at.x, held.at.y, held.at.z, 1); else u.uGone!.value.set(0, 0, 0, 0);
    u.uStar!.value.copy(ontoLand(b, intoWorld(b, s.eye.set(-b.x, -b.y, -b.z).normalize())));
    u.uEyeAt!.value.copy(ontoLand(b, intoWorld(b, s.eye.copy(camera.position).sub(outer.current.position))).divideScalar(b.radius));
  });

  return <group ref={outer} visible={false}><group ref={spin} name="stones">{beds.map(({ mesh }, i) => <primitive key={i} object={mesh} />)}</group></group>;
}
