import { useThree } from '@react-three/fiber';
import { Effect, EffectAttribute, EffectPass } from 'postprocessing';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { GAS, GAS_WOUND } from '../../shaders/gas';
import { orbitalPeriod } from '../../simulation/orbitalPhysics';
import { dustEdges } from '../../simulation/pull';
import { runtime } from '../../simulation/runtime';
import { MAX_STARS } from '../../simulation/stars';

/** A black hole as the picture needs to know it: where it is, and how wide its dark middle is drawn. */
export interface Bender {
  x: number;
  z: number;
  /** Of its dark middle, in scene units. */
  radius: number;
  /** How much of a black hole it is by now, 0–1: one takes a moment to come and to go. */
  strength: number;
  /** How brightly the ring of dust round it shines, 0–1. */
  fed: number;
  /** The gas close round it: how brightly it shines, 0–1, and how far out it goes. */
  glow: number;
  outer: number;
  /** How plainly its thin ring marks where it is from far off, 0–1. Less while somebody still has to find it. */
  plain: number;
}
/** One for each star there can be. The stars fill these in as they are drawn. */
export const benders: Bender[] = Array.from({ length: MAX_STARS }, () => ({ x: 0, z: 0, radius: 0, strength: 0, fed: 0, glow: 0, outer: 0, plain: 1 }));

/**
 * What is close round a black hole is gas, glowing, and so close that its light is bent right over the top and
 * round underneath. That can't be had by moving a finished picture about, so its light is followed, ray by ray.
 * Round a black hole by itself, dust from worlds soon turns into that gas too, and is not drawn as dust at all.
 * This is how much of the dust is drawn that way, 0–1, and how far round the gas has gone. Whoever draws the
 * star keeps it, and whatever draws the dust leaves that much of it out.
 */
export const followed = { amount: 0, turned: 0 };

/** The ring where light from straight behind arrives from every side at once, in widths of the dark middle. */
const RING = 1.3;
/** How far round the inside of the glowing gas goes in a simulation second: as fast as the dust it was. */
const TURN = (Math.PI * 2) / orbitalPeriod(0.014);
let clock = runtime.time;
/** The gas goes round with the clock of the system, so it stops when that does. Asked for once each time the picture is drawn. */
export function turnGas() {
  followed.turned = (followed.turned + Math.max(0, runtime.time - clock) * TURN) % (GAS_WOUND * 4096);
  clock = runtime.time;
}
/** Starlight that has gone round the black hole, and what dust glows like as it falls in. Linear, like the rest of the picture. */
export const RIM: readonly [number, number, number] = [0.5, 0.58, 0.74];
export const HOT: readonly [number, number, number] = [2.1, 1.55, 0.95];

/**
 * Light that passes a black hole is bent towards it, so whatever lies behind is seen out of place:
 * pushed outwards, smeared into arcs, and from straight behind drawn right round into a ring.
 * The picture is already drawn by now, so this moves it about: each point shows what its light,
 * bent, would have come from. Anything in front of the black hole is left as it is.
 */
const FRAGMENT = /* glsl */ `
uniform int uCount;
uniform vec4 uAt[${MAX_STARS}];    // where on the screen, how far away, and how wide the dark middle is
uniform vec2 uTo[${MAX_STARS}];    // from the screen to scene units, at that distance
uniform vec4 uGive[${MAX_STARS}];  // how wide the ring of bent light is, how much of a black hole it is yet, how brightly it is fed, and which way we look at it from
uniform vec3 uRim;
uniform vec3 uHot;
uniform vec4 uLens;   // from the screen to a line of sight
uniform vec3 uMiddle; // the middle of the ring of dust, as we see it
uniform vec3 uEdges;  // the ring's inner and outer edge, and how much of a ring there is
uniform float uPlain[${MAX_STARS}]; // how plainly the thin ring shows from far off
uniform vec3 uGas[${MAX_STARS}];   // the gas close round each: its outer edge, how much there is, and how far round it has gone
${GAS}

/**
 * The ring of dust along this line of sight: how much of a ring there is, and how far beyond the black hole
 * it lies (less than nothing where it is nearer). Dust is too thin to say how far away it is, so this is
 * worked out from where the ring lies.
 */
vec2 ringAt(const in vec2 uv,const in vec4 at){
  if(uEdges.z<=0.)return vec2(0.);
  vec3 dir=vec3((uv*2.-1.)*uLens.xy+uLens.zw,-1.);
  float along=dot(uPlane.xyz,dir);
  if(abs(along)<1e-5)return vec2(0.);
  float t=uPlane.w/along;
  if(t<=0.)return vec2(0.);
  float r=length(dir*t-uMiddle);
  float on=smoothstep(uEdges.x*.86,uEdges.x*.98,r)*smoothstep(uEdges.y*1.04,uEdges.y*.92,r);
  return vec2(on*uEdges.z,t-at.z);
}
/** Where the ring passes in front of the black hole: 1 there, 0 anywhere else. */
float before(const in vec2 uv,const in vec4 at){
  vec2 g=ringAt(uv,at);
  return g.x*smoothstep(0.,at.w*.9,-g.y);
}
/** How much of the ring here is seen where it really is: all of it in front and to either side, none of it well behind. */
float held(const in vec2 uv,const in vec4 at){
  vec2 g=ringAt(uv,at);
  return g.x*(1.-smoothstep(0.,at.w*1.2,g.y));
}

/** How far behind the black hole whatever is drawn here lies: 0 beside it or in front, 1 well behind. */
float behind(const in vec2 uv,const in vec4 at){
  float z=-getViewZ(readDepth(uv));
  return smoothstep(0.,at.w*3.,z-at.z);
}

void mainUv(inout vec2 uv){
  vec2 from=uv;
  for(int i=0;i<${MAX_STARS};i++){
    if(i>=uCount)break;
    vec4 at=uAt[i];vec4 give=uGive[i];
    vec2 d=(from-at.xy)*uTo[i];
    float th=length(d);
    if(th<at.w||th>give.x*9.)continue;
    // Twice as close, twice the bend. Far enough out it is too little to see, and stops.
    float pull=give.y*give.x*give.x/(th*th)*smoothstep(give.x*9.,give.x*4.,th);
    // Light is bent more the further behind it comes from, and not at all from in front.
    float mine=behind(from,at)*(1.-held(from,at));
    vec2 to=from-d*pull*mine/uTo[i];
    // Nothing in front of the black hole is seen a second time beside itself. Close in is another matter:
    // light from the near side of the ring does go round the back, and comes out as a thin arc over the top.
    float theirs=behind(to,at)*(1.-held(to,at)*smoothstep(give.x*.9,give.x*1.25,th));
    if(theirs<mine)to=from-d*pull*theirs/uTo[i];
    uv+=to-from;
  }
}

void mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){
  vec3 col=inputColor.rgb;
  vec3 look=normalize(vec3((vUv*2.-1.)*uLens.xy+uLens.zw,-1.));
  for(int i=0;i<${MAX_STARS};i++){
    if(i>=uCount)break;
    vec4 at=uAt[i];vec4 give=uGive[i];vec3 own=uGas[i];
    vec2 d=(vUv-at.xy)*uTo[i];
    // How close this line of sight would pass, were it straight: in widths of the dark middle.
    vec3 hole=vec3((at.xy*2.-1.)*uLens.xy+uLens.zw,-1.)*at.z;
    float miss=length(cross(hole,look));
    float th=miss/at.w;
    bool gassy=own.y>0.;
    if(th>7.&&!gassy)continue;
    // Whatever is nearer than the black hole covers it.
    float z=-getViewZ(readDepth(vUv));
    float seen=smoothstep(-at.w,0.,z-at.z)*give.y*(1.-before(vUv,at));
    float w=uTo[i].y*texelSize.y/at.w;
    // The middle, where no light comes from at all. Its edge is a little soft, as it is in any picture of one.
    float soft=max(w,.022);
    float dark=smoothstep(1.+soft,1.-soft,th);
    col*=1.-seen*dark;
    // Round its edge, the light of the whole sky piles up into one thin ring.
    // It is brighter where there is more sky behind to gather, so it is never the same all the way round.
    float thin=max(.03,w*1.15);
    float ring=exp(-pow((th-1.025)/thin,2.));
    float a=atan(d.y,d.x)+give.w;
    ring*=.4+.6*(.5+.5*sin(a*2.+.9))*(.72+.28*sin(a*5.-1.3));
    float out_=step(1.,th);
    ring+=.09*exp(-max(th-1.,0.)*11.)*out_;
    // From far off that ring is all there is to find it by. From close by, the bent stars show where it is.
    float faint=mix(.2,1.,smoothstep(.012,.06,w)*uPlain[i]);
    // Beside glowing gas, that thin ring of starlight is far too faint to find.
    float lit=gassy?min(1.,own.y*3.):0.;
    col+=seen*ring*(uRim*faint*(1.-lit)+uHot*(gassy?0.:give.z)*1.3);
    if(gassy){
      // No light comes out of the middle. But beside gas this bright, whoever looks sees a little of its glare across it.
      col+=uHot*seen*dark*lit*(.006+.022*exp(-(1.-min(th,1.))*5.));
      // Right at its edge, light from all the gas has been round the back and comes out as one thin, bright ring.
      col+=uHot*seen*lit*1.3*exp(-pow((th-1.012)/max(.02,w*1.1),2.));
      float rs=at.w/DARK;
      vec4 gas=follow(-hole/rs,look,miss/rs,own,rs,at.z,-getViewZ(readDepth(uv)),w*DARK);
      col=col*(1.-gas.a)+gas.rgb;
    }
  }
  outputColor=vec4(col,inputColor.a);
}
`;

class BentLightEffect extends Effect {
  private readonly eye: THREE.Camera;
  private readonly at = Array.from({ length: MAX_STARS }, () => new THREE.Vector4());
  private readonly to = Array.from({ length: MAX_STARS }, () => new THREE.Vector2(1, 1));
  private readonly give = Array.from({ length: MAX_STARS }, () => new THREE.Vector4());
  private readonly count = new THREE.Uniform(0);
  private readonly lens = new THREE.Vector4();
  private readonly plane = new THREE.Vector4();
  private readonly middle = new THREE.Vector3();
  private readonly edges = new THREE.Vector3();
  private readonly across = new THREE.Vector3();
  private readonly gas = Array.from({ length: MAX_STARS }, () => new THREE.Vector3());
  private readonly plain = Array.from({ length: MAX_STARS }, () => 1);
  private readonly point = new THREE.Vector4();
  private readonly up = new THREE.Vector3();

  constructor(eye: THREE.Camera) {
    const uniforms = new Map<string, THREE.Uniform>();
    super('BentLightEffect', FRAGMENT, { attributes: EffectAttribute.DEPTH, uniforms });
    this.eye = eye;
    uniforms.set('uCount', this.count);
    uniforms.set('uAt', new THREE.Uniform(this.at));
    uniforms.set('uTo', new THREE.Uniform(this.to));
    uniforms.set('uGive', new THREE.Uniform(this.give));
    uniforms.set('uRim', new THREE.Uniform(new THREE.Color(...RIM)));
    uniforms.set('uHot', new THREE.Uniform(new THREE.Color(...HOT)));
    uniforms.set('uLens', new THREE.Uniform(this.lens));
    uniforms.set('uPlane', new THREE.Uniform(this.plane));
    uniforms.set('uMiddle', new THREE.Uniform(this.middle));
    uniforms.set('uEdges', new THREE.Uniform(this.edges));
    uniforms.set('uAcross', new THREE.Uniform(this.across));
    uniforms.set('uGas', new THREE.Uniform(this.gas));
    uniforms.set('uPlain', new THREE.Uniform(this.plain));
  }

  /** Where each black hole is on the screen just now. Asked for each time the picture is drawn, a wallpaper included. */
  override update() {
    const { eye, point, up, middle } = this;
    const p = eye.projectionMatrix.elements;
    let n = 0;
    let fed = 0;
    for (const b of benders) {
      if (b.strength < 0.004 || b.radius <= 0) continue;
      fed = Math.max(fed, b.fed * b.strength);
      point.set(b.x, 0, b.z, 1).applyMatrix4(eye.matrixWorldInverse);
      const away = -point.z;
      // Behind us, or so close that we are inside it.
      if (away <= b.radius * 1.2) continue;
      point.applyMatrix4(eye.projectionMatrix);
      this.at[n]!.set((point.x / point.w) * 0.5 + 0.5, (point.y / point.w) * 0.5 + 0.5, away, b.radius);
      this.to[n]!.set((2 * away) / p[0]!, (2 * away) / p[5]!);
      this.give[n]!.set(b.radius * RING, b.strength, b.fed, Math.atan2(eye.matrixWorld.elements[12]! - b.x, eye.matrixWorld.elements[14]! - b.z));
      // Sizes are compared in front of an empty sky.
      const glow = b.glow * b.strength * (1 - runtime.gathered);
      this.plain[n] = b.plain;
      this.gas[n]!.set(b.outer, glow > 0.004 ? glow : 0, followed.turned);
      n++;
    }
    this.count.value = n;

    // The ring of dust lies flat, round the middle of the system. From here, that is where and which way up.
    const [inner, outer] = dustEdges(runtime.core);
    this.edges.set(inner, outer, n ? Math.min(1, fed * 4) * (1 - followed.amount) : 0);
    this.across.set(1, 0, 0).transformDirection(eye.matrixWorldInverse);
    this.lens.set(1 / p[0]!, 1 / p[5]!, p[8]! / p[0]!, p[9]! / p[5]!);
    middle.set(0, 0, 0).applyMatrix4(eye.matrixWorldInverse);
    up.set(0, 1, 0).transformDirection(eye.matrixWorldInverse);
    this.plane.set(up.x, up.y, up.z, up.dot(middle));
  }
}

/**
 * Bends the light of whatever is behind a black hole. Only there while there is one.
 * It is a step of its own, before the glow is added: glare belongs to whoever is looking, so it is worked out
 * from the picture as it arrives, bent already. That lets a little of it spill across the dark middle, as it would.
 */
export function BentLight() {
  const camera = useThree((s) => s.camera);
  const pass = useMemo(() => new EffectPass(camera, new BentLightEffect(camera)), [camera]);
  useEffect(() => () => pass.dispose(), [pass]);
  return <primitive object={pass} dispose={null} />;
}
