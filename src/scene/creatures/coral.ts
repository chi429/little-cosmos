/**
 * Corals that stand up out of the shallows of a Reef world, around somebody who has gone down to it. They grow in the
 * same gardens that can be seen through the water, and are the same colours.
 */
import * as THREE from 'three';
import { OUTPUT } from '../../shaders/noise';
import { TERRAIN } from '../../shaders/planet';
import { coralHue } from '../../shaders/reef';
import type { Ground } from '../../simulation/ground';
import { clamp, smoothstep } from '../../utils/math';
import { cross, plus, times, unit, type Point } from '../../utils/sphere';
import { plant } from './grass';

type V = readonly [number, number, number];
/** What each part is, for the shader: solid, the inside of a pipe, lace that can be seen through, a grooved boulder, a soft arm, a table top, or what shows of it under water. */
const [SOLID, INSIDE, LACE, GROOVED, SOFT, TABLE, SUNK] = [0, 1, 2, 3, 4, 5, 6] as const;

class Shape {
  at: number[] = []; out: number[] = []; bit: number[] = []; index: number[] = [];
  point(at: V, out: V, up: number, part: number) {
    this.at.push(...at); this.out.push(...out); this.bit.push(up, part);
    return this.at.length / 3 - 1;
  }
  /** Joins two rows of points. */
  strip(a: number, b: number, n: number, round = true) {
    for (let i = 0; i < (round ? n : n - 1); i++) { const j = (i + 1) % n; this.index.push(a + i, a + j, b + i, a + j, b + j, b + i); }
  }
  /** A stem through these points, this thick at each. `ups` says how far along its growth each is: 1 is the newest. */
  stem(path: readonly V[], thick: readonly number[], ups: readonly number[], sides: number, part: number = SOLID) {
    const p = (v: V): Point => ({ x: v[0], y: v[1], z: v[2] });
    const first = this.at.length / 3;
    path.forEach((v, i) => {
      const way = unit(plus(p(path[Math.min(i + 1, path.length - 1)]!), p(path[Math.max(i - 1, 0)]!), -1));
      const a = unit(cross(way, Math.abs(way.x) > 0.8 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 }));
      const b = cross(way, a);
      // Where it narrows to a round end, it looks onwards.
      const on = clamp((thick[Math.max(0, i - 1)]! - thick[i]!) / (thick[0]! * 0.4), 0, 1);
      for (let s = 0; s < sides; s++) {
        const round = (s / sides) * Math.PI * 2;
        const o = plus(times(a, Math.cos(round)), b, Math.sin(round));
        const n = unit(plus(times(o, 1 - on), way, on));
        this.point([v[0] + o.x * thick[i]!, v[1] + o.y * thick[i]!, v[2] + o.z * thick[i]!], [n.x, n.y, n.z], ups[i]!, part);
      }
      if (i) this.strip(first + (i - 1) * sides, first + i * sides, sides);
    });
  }
  /** What can be seen of it through the water around its foot. */
  sunk(wide: number) {
    const middle = this.point([0, 0, 0], [0, 1, 0], 0, SUNK);
    for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI * 2; this.point([Math.cos(a) * wide, 0, Math.sin(a) * wide], [0, 1, 0], 1, SUNK); if (i) this.index.push(middle, middle + i, middle + i + 1); }
    return this;
  }
  build() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.out, 3));
    g.setAttribute('aBit', new THREE.Float32BufferAttribute(this.bit, 2));
    g.setIndex(this.index);
    g.instanceCount = 0;
    return g;
  }
}

/** A row of numbers that look like luck, and are the same every time. */
const luck = (seed: number) => () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

/** Branches that fork, and fork again, like antlers. */
function antlers(low: boolean) {
  const s = new Shape();
  const r = luck(11);
  const grow = (from: V, lean: number, round: number, long: number, thick: number, forks: number) => {
    // They set out sideways and turn up towards the light.
    const to = (k: number): V => { const a = lean * (1.2 - k * 0.45); return [from[0] + Math.sin(a) * Math.cos(round) * long * k, from[1] + Math.cos(a) * long * k, from[2] + Math.sin(a) * Math.sin(round) * long * k]; };
    const end = 1 - thick / long;
    s.stem([from, to(end * 0.5), to(end), to(end + (thick * 0.62) / long), to(1)], [thick, thick * 0.92, thick * 0.80, thick * 0.56, 0], [0.35, 0.55, 0.74, 0.92, 1], low ? 4 : 6);
    if (!forks) return;
    const n = low ? 2 : 3;
    for (let i = 0; i < n; i++) grow(to(end * (0.36 + (i / n) * 0.62)), 0.42 + r() * 0.5, round + (i % 2 ? 1 : -1) * (0.7 + r() * 1.3), long * (0.52 + r() * 0.26) * (1 - i * 0.12), thick * 0.74, forks - 1);
  };
  for (let i = 0; i < 5; i++) grow([0, -0.06, 0], 0.22 + (i % 2) * 0.42 + r() * 0.12, i * 1.257 + r() * 0.5, 0.62 + r() * 0.26, 0.062, i < 3 && !low ? 2 : 1);
  return s.sunk(0.95).build();
}

/** Fans of lace, spread out across the current. */
function fans(low: boolean) {
  const s = new Shape();
  const [rows, across] = low ? [4, 14] : [6, 26];
  for (const [wide, tall, x, turned, back] of [[0.66, 1, 0, 0, 0], [0.46, 0.66, 0.34, 0.7, 0.26], [0.34, 0.46, -0.34, -0.6, 0.2]] as const) {
    const [c, n] = [Math.cos(turned), Math.sin(turned)];
    const put = (u: number, v: number): V => [x + u * wide * c - v * v * 0.1 * n, v * tall, back + u * wide * n + (u * u * 0.26 + v * v * 0.12) * c];
    s.stem([put(0, -0.06), put(0, 0.05), put(0, 0.16)], [0.055, 0.042, 0.02], [0, 0.1, 0.2], 5);
    let last = -1;
    for (let j = 0; j <= rows; j++) {
      const first = s.at.length / 3;
      const far = 0.05 + (j / rows) * 0.95;
      for (let i = 0; i <= across; i++) {
        const a = (i / across - 0.5) * 2.75;
        // Round lobes with a notch between them, and lower at the sides.
        const edge = far * (1 - (0.10 * (1 - Math.abs(Math.cos(a * 3.1 + turned))) + 0.10 * a * a * 0.5) * far);
        s.point(put(Math.sin(a) * edge, 0.07 + Math.cos(a) * edge * 0.93), [-n, 0.1, c], far, LACE);
      }
      if (last >= 0) s.strip(last, first, across + 1, false);
      last = first;
    }
  }
  return s.sunk(0.8).build();
}

/** A cluster of pipes, open at the top. */
function pipes(low: boolean) {
  const s = new Shape();
  const r = luck(5);
  const sides = low ? 7 : 12;
  const all = [[0, 0, 1, 0.135], [0.24, 0.06, 0.78, 0.115], [-0.19, 0.17, 0.66, 0.12], [-0.13, -0.22, 0.84, 0.105], [0.14, -0.24, 0.52, 0.11], [0.05, 0.28, 0.42, 0.10], [-0.33, -0.05, 0.36, 0.09], [0.36, -0.13, 0.30, 0.075]] as const;
  for (const [x, z, tall, wide] of all) {
    const [lx, lz] = [x * 1.55 + (r() - 0.5) * 0.10, z * 1.55 + (r() - 0.5) * 0.10];
    const up = (k: number): V => [x + (lx - x) * k * k, tall * k - 0.05, z + (lz - z) * k * k];
    s.stem([up(0), up(0.4), up(0.78), up(0.95), up(1)], [wide * 0.70, wide * 0.84, wide * 0.92, wide * 1.10, wide * 1.12], [0.1, 0.4, 0.62, 0.86, 1], sides);
    s.stem([up(1), up(0.985), up(0.9), up(0.55)], [wide * 1.12, wide * 0.92, wide * 0.72, wide * 0.6], [1, 0.92, 0.6, 0], sides, INSIDE);
  }
  return s.sunk(0.8).build();
}

/** Boulders with grooves like a brain's. */
function boulders(low: boolean) {
  const s = new Shape();
  const [rows, around] = low ? [5, 11] : [8, 20];
  for (const [x, z, wide, tall] of [[0, 0, 0.60, 0.50], [0.60, 0.24, 0.34, 0.28], [-0.38, 0.50, 0.27, 0.20]] as const) {
    const first = s.at.length / 3;
    for (let j = 0; j <= rows; j++) {
      const a = (j / rows) * 1.55;
      for (let i = 0; i < around; i++) {
        const b = (i / around) * Math.PI * 2;
        const o: V = [Math.cos(a) * Math.cos(b), Math.sin(a), Math.cos(a) * Math.sin(b)];
        // Never quite round.
        const k = 1 + 0.06 * Math.sin(b * 3 + x * 9) * Math.cos(a) + 0.04 * Math.sin(b * 5 + a * 4);
        s.point([x + o[0] * wide * k, o[1] * tall * k - 0.03, z + o[2] * wide * k], [o[0], o[1] * 1.2, o[2]], o[1], GROOVED);
      }
      if (j) s.strip(first + (j - 1) * around, first + j * around, around);
    }
  }
  return s.sunk(0.98).build();
}

/** Soft arms that sway, each with a bead at the end. */
function anemones(low: boolean) {
  const s = new Shape();
  const r = luck(23);
  const many = low ? 13 : 23;
  for (let i = 0; i < many; i++) {
    const far = Math.sqrt((i + 0.4) / many);
    const round = i * 2.39996;
    const [x, z] = [Math.cos(round), Math.sin(round)];
    const [lean, tall] = [0.12 + far * 0.62, (0.86 - far * 0.30) * (0.86 + r() * 0.24)];
    const up = (k: number): V => [x * (far * 0.19 + lean * k * k * tall), k * tall - 0.05, z * (far * 0.19 + lean * k * k * tall)];
    s.stem([up(0), up(0.4), up(0.80), up(0.88), up(0.95), up(1.01)], [0.052, 0.042, 0.034, 0.060, 0.056, 0], [0, 0.4, 0.8, 0.9, 0.96, 1], low ? 4 : 6, SOFT);
  }
  return s.sunk(0.66).build();
}

/** Wide tables on a short foot, one above another. */
function tables(low: boolean) {
  const s = new Shape();
  // Enough of them that its edge waves and has no corners.
  const [around, waves] = low ? [24, 5] : [34, 7];
  for (const [x, z, high, wide] of [[0, 0, 0.56, 0.74], [0.40, 0.34, 0.30, 0.50], [-0.46, 0.10, 0.19, 0.40]] as const) {
    // Its foot stands upright under the table, or its rim would come out through the top.
    s.stem([[x * 0.7, -0.05, z * 0.7], [x, high * 0.45, z], [x, high * 0.8, z], [x, high - 0.005, z]], [0.17, 0.11, 0.15, 0.24], [0.1, 0.3, 0.38, 0.45], low ? 6 : 10);
    const first = s.at.length / 3;
    const rows = [[0, 0.035, 1, 0.45], [0.5, 0.045, 1, 0.6], [0.88, 0.085, 1, 0.82], [1, 0.085, 0.2, 1], [0.97, 0.045, -0.7, 0.8], [0.25, -0.02, -1, 0.3]] as const;
    rows.forEach(([out, up, look, grown], j) => {
      for (let i = 0; i < around; i++) {
        const a = (i / around) * Math.PI * 2;
        const [c, n] = [Math.cos(a), Math.sin(a)];
        const k = wide * out * (1 + (0.11 * Math.sin(a * 3 + x * 7) + 0.07 * Math.sin(a * waves + z * 9)) * out);
        s.point([x + c * k, high + up * (0.7 + wide * 0.4) + 0.03 * Math.sin(a * 2 + x * 5) * out, z + n * k], [c * (1 - Math.abs(look)), look, n * (1 - Math.abs(look))], grown, TABLE);
      }
      if (j) s.strip(first + (j - 1) * around, first + j * around, around);
    });
  }
  return s.sunk(0.9).build();
}

export const CORAL_KINDS = [antlers, boulders, fans, pipes, tables, anemones] as const;
/** How many places around the player are looked at for one to stand, and how many of each kind there is room for. */
export const CORAL_SPOTS = { high: 5200, low: 2400 };
export const CORAL_ROOM = { high: 260, low: 110 };

const KINDS = CORAL_KINDS.length;
/** A number of its own for each question that is asked about a spot. */
const fate = (own: number, n: number) => { const x = Math.sin(own * 91.7 + n * 37.3) * 43758.5; return x - Math.floor(x); };

export interface Bed { spots: Float32Array; hues: Float32Array }
/** Finds somewhere for each of them in the shallows, and says how many there are of each kind. Each one always grows in the same place. */
export function plantCorals(focus: Point, places: Float32Array, beds: readonly Bed[], ground: Ground, seed: number): number[] {
  const counts = beds.map(() => 0);
  const n = plant(focus, places);
  for (let i = 0; i < n; i++) {
    const [x, y, z, own] = [places[i * 4]!, places[i * 4 + 1]!, places[i * 4 + 2]!, places[i * 4 + 3]!];
    const d = { x, y, z };
    // Where the garden is thickest.
    const grown = smoothstep(0, 0.35, (ground(d).coral ?? 0) - 0.12 - fate(own, 1) * 0.80);
    if (grown < 0.05) continue;
    const kind = Math.floor(fate(own, 2) * KINDS);
    const { spots, hues } = beds[kind]!;
    const at = counts[kind]! * 4;
    if (at >= spots.length) continue;
    // Most of them are small, and here and there is a giant.
    const big = (0.0085 + 0.0105 * fate(own, 3) + (fate(own, 4) > 0.9 ? 0.017 : 0)) * grown;
    spots.set([x, y, z, own], at);
    hues.set([...coralHue(d, fate(own, 5), seed), big], at);
    counts[kind]!++;
  }
  return counts;
}

/** They take everything they know about the world from the meadow, which stands on the same one. */
export const createCoralMaterial = (uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, transparent: true, uniforms,
  vertexShader: /* glsl */ `
    attribute vec2 aBit;attribute vec4 aSpot,aHue;
    uniform samplerCube uMap;uniform float uReef,uLift,uClear,uTime,uReach;uniform vec3 uFocus,uEyeAt;
    ${TERRAIN}
    varying vec3 vCol,vNor,vRest,vUp,vEye,vSide;varying vec2 vBit;varying float vOwn;
    float luck(float n){return fract(sin(aSpot.w*91.7+n*37.3)*43758.5);}
    void main(){
      vec3 d=aSpot.xyz;
      float size=smoothstep(1.02,.86,distance(d,uFocus)/uReach)*uClear*uReef;
      if(size>.01){
        vec4 m=textureLod(uMap,d,0.);vec4 hand=HAND(d,0.);
        float depth=SEA-rawHeight(formed(m,hand,d),m,hand,.03);
        size*=smoothstep(.085,.045,depth)*smoothstep(.0035,.010,depth);
      }
      vec4 m3=textureLod(uMap,d,3.);
      float lift=uLift*(SEA-.5)+max(.1-uLift,0.)*(SEA-max(rawHeight(m3.r,m3,vec4(0.),0.),SEA));
      // None of them stands right in front of anybody's nose.
      size*=smoothstep(.030,.070,distance(uEyeAt,d*(1.+lift)));
      if(size<.05){gl_Position=vec4(2.,2.,2.,1.);return;}

      vec3 X=normalize(cross(vec3(.31,.93,.19),d));vec3 Z=cross(d,X);
      float round_=luck(12.)*6.283,c=cos(round_),s=sin(round_),big=aHue.a*size;
      vec3 q=position;q.xz*=mix(.8,1.25,luck(15.));
      float up=aBit.x,part=aBit.y;
      float sway=sin(uTime*1.1+dot(d,vec3(41.,23.,37.))+q.x*1.7);
      if(part>3.5&&part<4.5)q.xz+=vec2(sway,sin(uTime*.9+luck(16.)*9.+q.z*2.))*.13*up*up;
      if(part>1.5&&part<2.5)q.z+=sway*.07*up*up;
      vec3 n=normal;
      q.xz=mat2(c,-s,s,c)*q.xz;n.xz=mat2(c,-s,s,c)*n.xz;
      vec3 p=(X*q.x+d*q.y+Z*q.z)*big;
      // They lean a little, each its own way.
      p+=(X*(luck(17.)-.5)+Z*(luck(18.)-.5))*max(q.y,0.)*big*.4;
      vNor=normalize(X*n.x+d*n.y+Z*n.z);
      vCol=aHue.rgb;vRest=position;vBit=aBit;vOwn=luck(20.);vUp=d;vSide=X*c-Z*s;
      vec3 at=d*(1.+lift)+p;
      vEye=uEyeAt-at;
      if(part>5.5)at+=d*.0004;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(at,1.);
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vCol,vNor,vRest,vUp,vEye,vSide;varying vec2 vBit;varying float vOwn;
    uniform float uEncode,uTime,uAtmos,uLife;uniform vec3 uStar,uSun;
    // The way to the nearest of many tips that stand close together and in no order, and how far it is.
    vec3 tip(vec2 p){
      vec3 best=vec3(0.,0.,9.);
      for(int i=0;i<9;i++){
        vec2 c=floor(p)+vec2(float(i%3),float(i/3))-1.;
        vec2 to=c+.12+.76*fract(sin(vec2(dot(c,vec2(127.1,311.7)),dot(c,vec2(269.5,183.3))))*43758.5453)-p;
        float far=dot(to,to);
        if(far<best.z)best=vec3(to,far);
      }
      return vec3(best.xy,sqrt(best.z));
    }
    void main(){
      float part=floor(vBit.y+.5),up=clamp(vBit.x,0.,1.);
      vec3 V=normalize(vEye),N=normalize(vNor);if(dot(N,V)<0.)N=-N;
      // How much of it one pixel covers, so that a pattern too fine to be seen is left out.
      float fine=length(fwidth(vRest)),rings=fwidth(vBit.x*vBit.x*9.2);
      float alpha=1.,sheer=0.,dark=1.;
      // Older growth is darker, and the newest is pale.
      vec3 pale=mix(vCol,vec3(1.,.94,.86),.62);
      vec3 col=vCol*mix(.55,1.,smoothstep(0.,.75,up));
      if(part<.5)col=mix(col,pale,smoothstep(.80,1.,up)*.85);
      else if(part<1.5)dark=mix(.10,.8,up*up*up);
      else if(part<2.5){
        vec2 q=vec2(atan(vRest.x,vRest.y+.05),length(vRest.xy));
        float ribs=abs(fract(q.x*5.+sin(q.y*9.+vOwn*6.)*.10)-.5)*2.,net=sin(q.x*44.+sin(q.y*31.)*1.2)*sin(q.y*52.+sin(q.x*23.)*1.3);
        if(net>mix(.10,2.,smoothstep(.022,.050,fine))&&ribs>.14&&up<.95&&up>.10)discard;
        col*=mix(1.25,.88,smoothstep(.05,.4,ribs));col=mix(col,pale,smoothstep(.93,.99,up)*.55);sheer=.8;
      }else if(part<3.5){
        float maze=sin(vRest.x*24.+3.*sin(vRest.z*13.+vOwn*9.))*sin(vRest.z*24.+3.*sin(vRest.x*13.+vRest.y*9.));
        float ridge=smoothstep(.02,.34,abs(maze)),see=smoothstep(.040,.012,fine);
        dark=mix(.86,mix(.52,1.,ridge),see);col=mix(col,pale,ridge*see*.22);
      }else if(part<4.5){col=mix(vCol*mix(.45,.9,up),pale,smoothstep(.84,.90,up));sheer=.35;}
      else if(part<5.5){
        // Little branches all over the top, a ring for every year, and a pale edge where it is still growing.
        // Judged by the whole table and not by each flat piece of it, or they would stop along a line.
        float away=length(fwidth(V))*length(vEye)*fine/max(length(fwidth(vEye)),1e-7)/clamp(dot(N,V),.2,1.);
        float top=smoothstep(-.35,.15,dot(normalize(vNor),vUp)),see=smoothstep(.040,.011,away)*top;
        vec3 near=see>0.?tip(vRest.xz*19.+vOwn*9.):vec3(0.);
        N=normalize(N-(vSide*near.x+cross(vUp,vSide)*near.y)*1.1*see);
        float years=.5+.5*sin(up*up*58.+vOwn*9.+sin(vRest.x*9.+vOwn*20.)*.5+sin(vRest.z*8.)*.5);
        dark=mix(.42,mix(1.,.74+.26*years,smoothstep(.55,.2,rings))*mix(.88,mix(1.12,.40,smoothstep(.24,.62,near.z)),see),top);
        col=mix(col,pale,max(smoothstep(.78,.97,up)*.9,smoothstep(.34,.06,near.z)*see*.5));
      }else{
        // Through the water around its foot: its own shade, its colour spreading out from there, and rings where it breaks the surface.
        alpha=smoothstep(1.,.25,up)*.66;col=mix(vCol*.14+vec3(0.,.04,.05),mix(vCol*.9,vec3(.04,.48,.52),.42),smoothstep(.05,.8,up));N=vUp;
        float wave=fract(uTime*.16+vOwn*7.),ring=smoothstep(.055,.0,abs(up-mix(.45,1.,wave)))*(1.-wave)*smoothstep(.09,.03,fine);
        col=mix(col,vec3(.86,.96,.95),ring*.8);alpha=max(alpha,ring*.55);
      }
      float nl=dot(vUp,uStar),soft=.10+.16*uAtmos;
      float sunny=smoothstep(-soft*.4,soft,nl);
      float face=dot(N,uStar);
      float day=max(0.,mix(face,abs(face),sheer)*.78+.22)*sunny;
      vec3 SUN=vec3(1.,.955,.88)*uSun;
      // The water throws light back up at them.
      vec3 around=vec3(.055,.095,.150)*(.6+.4*dot(N,vUp))+vec3(.03,.13,.13)*max(0.,.55-.6*dot(N,vUp))*uSun;
      vec3 lit=col*dark*(SUN*day*.98+(around*smoothstep(-.12,.35,nl)*min(1.,uAtmos*2.2)+vec3(.010,.014,.024))*1.5);
      vec3 H=normalize(uStar+V);
      if(part<5.5)lit+=SUN*pow(max(dot(N,H),0.),38.)*.10*sunny*dark;
      // After dark they shine by themselves, their newest growth most of all.
      float night=smoothstep(.06,-.16,nl)*uLife;
      lit+=vCol*vCol*dark*night*(part>5.5?.16:mix(.05,.62,smoothstep(.15,1.,up)))*(.82+.18*sin(uTime*.8+vOwn*40.));
      // Still wet where they come out of the water.
      if(part<5.5)lit*=mix(.55,1.,smoothstep(-.02,.13,vRest.y));
      gl_FragColor=vec4(lit,alpha);
      ${OUTPUT}
    }`,
});
