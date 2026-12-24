/**
 * Where coral grows on a Reef world, and what colour it is there. Everything here is written twice: once for the
 * graphics card, which paints the gardens under the water, and once for the corals that stand up out of them, which
 * have to be planted before they are drawn. The two must always agree.
 */
import { lerp, smoothstep } from '../utils/math';
import type { Point } from '../utils/sphere';

/** Rose, coral, gold, cream, mint, blue, violet and magenta, and round to rose again. */
const HUES = [[0.93, 0.13, 0.27], [1, 0.30, 0.10], [1, 0.58, 0.07], [0.97, 0.80, 0.40], [0.22, 0.80, 0.52], [0.09, 0.36, 0.93], [0.47, 0.15, 0.86], [0.90, 0.11, 0.60], [0.93, 0.13, 0.27]] as const;
/** Everything from the shore to here is shallow enough for coral. Beyond it the bottom drops away, and waves break along the edge. */
export const REEF_EDGE = 0.112;

/** Needs NOISE, and uLife and uSeed declared. */
export const REEF = /* glsl */ `
const float REEF_EDGE=${REEF_EDGE};
/** Soft lumps, -1 to 1. They are worked out in whole numbers, so that they come out the same on every device. */
float lump(ivec3 i){
  uvec3 u=uvec3(i);uint h=(u.x*0x8da6b343u)^(u.y*0xd8163841u)^(u.z*0xcb1ab31fu);
  h=(h^(h>>15))*0x2c1b3c6du;h=(h^(h>>12))*0x297a2d39u;return float((h^(h>>15))>>8)/8388607.5-1.;
}
float lumps(vec3 p){
  ivec3 i=ivec3(floor(p));vec3 f=fract(p);f=f*f*(3.-2.*f);const ivec2 o=ivec2(1,0);
  return mix(mix(mix(lump(i),lump(i+o.xyy),f.x),mix(lump(i+o.yxy),lump(i+o.xxy),f.x),f.y),
    mix(mix(lump(i+o.yyx),lump(i+o.xyx),f.x),mix(lump(i+o.yxx),lump(i+o.xxx),f.x),f.y),f.z);
}
/** How far a place has been taken over by coral, 0-1. It spreads as the rest of life does. */
float garden(vec3 d,float rough,float depth){
  float suit=smoothstep(.0012,.010,depth)*smoothstep(REEF_EDGE+.006,REEF_EDGE-.040,depth);
  float patchy=.22+rough*.55+lumps(d*14.+uSeed)*.22+lumps(d*43.)*.13;
  float edge=.86-uLife*.47;
  return suit*smoothstep(edge-.03,edge+.06,patchy);
}
/** What colour some of it is. Neighbours take after one another, but every head has its own. */
vec3 coralHue(vec3 d,float own){
  float n=fract(.5+lumps(d*6.5+uSeed*1.3)*.62+lumps(d*21.)*.16+(own-.5)*.34)*${HUES.length - 1}.;
  vec3 c=vec3(${HUES[0].join(',')});
  ${HUES.slice(1).map((h, i) => `c=mix(c,vec3(${h.join(',')}),smoothstep(${i}.,${i + 1}.,n));`).join('\n  ')}
  return c;
}
/** Round heads of it: how far this is from the middle of the nearest, 1 at its edge, and a number of its own. */
vec2 heads(vec3 p){
  vec3 i=floor(p),f=fract(p);vec3 n=mix(vec3(-1.),vec3(1.),step(.5,f));vec2 best=vec2(9.,0.);
  for(int k=0;k<8;k++){
    vec3 g=n*vec3(k&1,(k>>1)&1,k>>2);vec3 r=hash33(i+g+uSeed);
    float e=length(g+.25+.5*r-f)/(.34+.34*r.z);
    if(e<best.x)best=vec2(e,fract(r.x*7.3+r.y*3.1));
  }
  return best;
}
`;

const lump = (x: number, y: number, z: number) => {
  let h = Math.imul(x, 0x8da6b343) ^ Math.imul(y, 0xd8163841) ^ Math.imul(z, 0xcb1ab31f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 8) / 8388607.5 - 1;
};
const soft = (f: number) => f * f * (3 - 2 * f);
function lumps({ x, y, z }: Point, often: number, from = 0) {
  const [px, py, pz] = [x * often + from, y * often + from, z * often + from];
  const [i, j, k] = [Math.floor(px), Math.floor(py), Math.floor(pz)];
  const [fx, fy, fz] = [soft(px - i), soft(py - j), soft(pz - k)];
  const row = (b: number, c: number) => lerp(lump(i, j + b, k + c), lump(i + 1, j + b, k + c), fx);
  return lerp(lerp(row(0, 0), row(1, 0), fy), lerp(row(0, 1), row(1, 1), fy), fz);
}
export function garden(d: Point, rough: number, depth: number, life: number, seed: number): number {
  const suit = smoothstep(0.0012, 0.010, depth) * smoothstep(REEF_EDGE + 0.006, REEF_EDGE - 0.040, depth);
  if (!suit) return 0;
  const edge = 0.86 - life * 0.47;
  return suit * smoothstep(edge - 0.03, edge + 0.06, 0.22 + rough * 0.55 + lumps(d, 14, seed) * 0.22 + lumps(d, 43) * 0.13);
}
export function coralHue(d: Point, own: number, seed: number): [number, number, number] {
  const turn = 0.5 + lumps(d, 6.5, seed * 1.3) * 0.62 + lumps(d, 21) * 0.16 + (own - 0.5) * 0.34;
  const n = (turn - Math.floor(turn)) * (HUES.length - 1);
  const i = Math.min(HUES.length - 2, Math.floor(n));
  const k = smoothstep(i, i + 1, n);
  const [a, b] = [HUES[i]!, HUES[i + 1]!];
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
}
