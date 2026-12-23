import * as THREE from 'three';
import { BAKE_VERTEX } from '../../shaders/bake';
import { SCULPT_FRAGMENT, SCULPT_POINTS } from '../../shaders/sculpt';
import { passes } from '../../simulation/sculpt';
import type { SculptTool, Stroke } from '../../types/planet';
import { clamp } from '../../utils/math';

const CODES: Record<SculptTool, number> = { mountain: 0, volcano: 1, crater: 2, dig: 3, smooth: 4 };
/** Seconds for a new piece of land to rise or sink into place. */
const RISE = 0.7;

const box = new THREE.BoxGeometry(2, 2, 2);
export const sculptMaterial = new THREE.ShaderMaterial({
  vertexShader: BAKE_VERTEX,
  fragmentShader: SCULPT_FRAGMENT,
  uniforms: {
    uBefore: { value: null as THREE.CubeTexture | null }, uAny: { value: 0 }, uCount: { value: 0 },
    uPoints: { value: Array.from({ length: SCULPT_POINTS }, () => new THREE.Vector4()) },
    uGrown: { value: new Array<number>(SCULPT_POINTS).fill(1) },
  },
  side: THREE.BackSide,
  depthTest: false,
  depthWrite: false,
});
const scene = new THREE.Scene().add(new THREE.Mesh(box, sculptMaterial));

type Target = THREE.WebGLCubeRenderTarget;
const createTarget = (size: number): Target => new THREE.WebGLCubeRenderTarget(size, {
  type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false,
});

/** Draws strokes on top of an earlier map, into another one. */
function draw(gl: THREE.WebGLRenderer, before: Target | null, strokes: readonly Stroke[], ages: readonly number[][] | null, into: Target) {
  const u = sculptMaterial.uniforms;
  let n = 0;
  strokes.forEach(({ tool, size, path }, s) => {
    for (let i = 0; i < path.length && n < SCULPT_POINTS; i += 3, n++) {
      const ends = i + 3 >= path.length ? 1 : 0;
      (u.uPoints!.value as THREE.Vector4[])[n]!.set(path[i]!, path[i + 1]!, path[i + 2]!, CODES[tool] * 2 + ends + size);
      const t = clamp((ages?.[s]?.[i / 3] ?? RISE) / RISE, 0, 1);
      (u.uGrown!.value as number[])[n] = 1 - Math.pow(1 - t, 3);
    }
  });
  u.uCount!.value = n;
  u.uBefore!.value = before?.texture ?? null;
  u.uAny!.value = before ? 1 : 0;
  new THREE.CubeCamera(0.1, 10, into).update(gl, scene);
  u.uBefore!.value = null;
}

/**
 * The map of what a player has shaped on one world. Strokes that have finished
 * rising are settled into it for good, so only the newest are drawn again.
 */
export class Handmade {
  private strokes: readonly Stroke[] = [];
  private settled: Stroke[] = [];
  private map: Target | null = null;
  /** The settled map with the rising strokes on top. */
  private live: Target | null = null;
  private spare: Target | null = null;
  /** Seconds since each place in the rising strokes was touched. */
  private ages: number[][] = [];

  constructor(private readonly gl: THREE.WebGLRenderer, private readonly size: number) {}

  /** What to show, or null while there is nothing. */
  get texture(): THREE.CubeTexture | null {
    return (this.ages.length ? this.live : this.map)?.texture ?? null;
  }

  /**
   * Brings the map up to date. New strokes rise while the player is `shaping`, and are just there
   * otherwise. The last one may still grow while `drawing`. Returns whether the land has a new shape.
   */
  update(strokes: readonly Stroke[], dt: number, shaping: boolean, drawing: boolean): boolean {
    const changed = strokes !== this.strokes;
    if (!changed && !this.ages.length) return false;
    if (changed) {
      const undone = strokes.length < this.strokes.length;
      // Something already settled has been taken away, so it all has to be drawn again.
      const kept = this.settled.every((s, i) => strokes[i] === s);
      if (!kept) this.clear();
      const known = kept ? this.ages : [];
      const rise = shaping && kept && !undone;
      this.ages = strokes.slice(this.settled.length).map((s, i) =>
        Array.from({ length: s.path.length / 3 }, (_, k) => known[i]?.[k] ?? (rise ? 0 : RISE)));
      this.strokes = strokes;
    }
    for (const places of this.ages) for (let k = 0; k < places.length; k++) places[k]! += dt;
    // Settle those at the front that have risen and will not change again.
    let ready = 0;
    while (ready < this.ages.length && this.ages[ready]!.every((a) => a >= RISE) && !(drawing && ready === this.ages.length - 1)) ready++;
    if (ready) this.settle(strokes.slice(this.settled.length, this.settled.length + ready));
    this.ages.splice(0, ready);
    if (this.ages.length) {
      const [first, ...more] = passes(strokes.slice(this.settled.length), SCULPT_POINTS);
      this.live ??= createTarget(this.size);
      draw(this.gl, this.map, first!, this.ages, this.live);
      // Too much is rising at once to draw together, which takes a very quick hand: settle the oldest.
      if (more.length) {
        this.settle(first!);
        this.ages.splice(0, first!.length);
        draw(this.gl, this.map, more[0]!, this.ages, this.live);
      }
    }
    return changed || ready > 0;
  }

  /** Frees what is only needed while land is being shaped. */
  rest() {
    if (this.ages.length) return;
    this.live?.dispose();
    this.spare?.dispose();
    this.live = this.spare = null;
  }

  dispose() {
    this.ages = [];
    this.clear();
    this.rest();
    this.strokes = [];
  }

  private settle(strokes: Stroke[]) {
    for (const group of passes(strokes, SCULPT_POINTS)) {
      const into = this.spare ?? createTarget(this.size);
      draw(this.gl, this.map, group, null, into);
      this.spare = this.map;
      this.map = into;
    }
    this.settled.push(...strokes);
  }

  private clear() {
    this.settled = [];
    this.map?.dispose();
    this.map = null;
  }
}
