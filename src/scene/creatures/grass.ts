/** Grass and flowers around somebody who has gone down to a world. They grow where its plants do, and are the same colour. */
import * as THREE from 'three';
import { NOISE, OUTPUT } from '../../shaders/noise';
import { HAZE_FAR, PLANTS, TERRAIN } from '../../shaders/planet';
import { apart, type Point } from '../../utils/sphere';
import { sharedUniforms } from '../shared';

/** How far off grass can be seen, in radians, and how much further it is planted, so that there is time to plant more. */
export const GRASS_REACH = 0.27;
const MARGIN = 0.035;
export const TUFTS = { high: 17000, low: 6200 };

const BLADES = 5;
/** One tuft: a few bent blades, and a flower head that most of them never open. */
export function tuftGeometry(blades = BLADES) {
  const at: number[] = [];
  const bits: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < blades; i++) {
    const round = (i / blades) * Math.PI * 2 + i * 0.7;
    const start = at.length / 3;
    // across, up, and which way it leans; the shader bends it
    for (const [x, y] of [[-1, 0], [1, 0], [-0.72, 0.5], [0.72, 0.5], [0, 1]] as const) { at.push(x, y, round); bits.push(i / blades, 0); }
    index.push(start, start + 1, start + 2, start + 1, start + 3, start + 2, start + 2, start + 3, start + 4);
  }
  const middle = at.length / 3;
  at.push(0, 0, 0);
  bits.push(0, 1);
  const petals = 10;
  for (let i = 0; i < petals; i++) { at.push(i % 2 ? 1 : 0.62, 0, (i / petals) * Math.PI * 2); bits.push(1, 1); index.push(middle, middle + 1 + i, middle + 1 + ((i + 1) % petals)); }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('aBit', new THREE.Float32BufferAttribute(bits, 2));
  g.setIndex(index);
  return g;
}

const SKIN = ['uShaped', 'uHeight', 'uSea', 'uLift', 'uWater', 'uLife', 'uBloom', 'uIce', 'uLantern', 'uReef', 'uTemp', 'uSeed', 'uAtmos', 'uPeaks', 'uClear', 'uVeil'] as const;
/** Everything the grass takes from the world it grows on. */
export const FROM_WORLD = ['uMap', 'uHand', 'uLike', 'uMurk', ...SKIN] as const;

export const createMeadowMaterial = () => new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  uniforms: {
    uTime: sharedUniforms.uTime, uSun: sharedUniforms.uSun, uEncode: sharedUniforms.uEncode, uMap: { value: null }, uHand: { value: null }, uLike: { value: new THREE.Vector2(0, 1) }, uMurk: { value: new THREE.Color() },
    // What the world itself looks like, copied from it in every frame.
    ...Object.fromEntries(SKIN.map((name) => [name, { value: 0 }])),
    uFocus: { value: new THREE.Vector3(0, 0, 1) }, uStar: { value: new THREE.Vector3(1, 0, 0) }, uEyeAt: { value: new THREE.Vector3(0, 0, 2) },
    uReach: { value: GRASS_REACH }, uBig: { value: 1 },
  },
  vertexShader: /* glsl */ `
    attribute vec2 aBit;
    /** Where it grows, and a number of its own. */
    attribute vec4 aSpot;
    uniform samplerCube uMap;uniform float uWater,uLife,uBloom,uIce,uLantern,uLift,uTemp,uSeed,uPeaks,uClear,uTime,uReach,uBig,uAtmos,uVeil;uniform vec3 uFocus,uStar,uEyeAt,uSun,uMurk;
    ${TERRAIN}${NOISE}${PLANTS}
    varying vec3 vLit;
    float luck(float n){return fract(sin(aSpot.w*91.7+n*37.3)*43758.5);}
    void main(){
      vec3 d=aSpot.xyz;
      float off=distance(d,uFocus)/uReach;
      // Fewer of them further away, where they stand closer together anyway.
      float size=smoothstep(0.,.12,mix(1.,.30,smoothstep(.15,.8,off))-luck(1.))*smoothstep(1.,.82,off)*uClear;
      vec4 m=vec4(0.);float veg=0.,raw=0.,sea=SEA;vec3 green=vec3(0.);
      if(size>.01){
        m=textureLod(uMap,d,0.);vec4 hand=HAND(d,0.);
        raw=rawHeight(formed(m,hand,d),m,hand,.03);
        green=plants(d,m,raw,sea,0.,veg);
        float cap=max(uPeaks,hand.a)*smoothstep(.66,.78,raw+(m.g-.5)*.16)*smoothstep(32.,8.,uTemp);
        // Sparser towards the beach, and none on it.
        float dry=sea<0.?1.:smoothstep(.007,.020,raw-sea);
        size*=smoothstep(.0,.5,veg*dry-luck(2.)*.5)*(1.-cap)*(1.-smoothstep(.2,.6,icing(d,m,raw,0.)));
      }
      if(size<.02){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec4 m3=textureLod(uMap,d,3.);vec4 h3=HAND(d,1.5);
      float h=max(rawHeight(formed(m3,h3,d),m3,h3,0.),SEA);
      float lift=uLift*(h-.5)+max(.1-uLift,0.)*(h-max(rawHeight(m3.r,m3,vec4(0.),0.),SEA));

      vec3 X=normalize(cross(vec3(.31,.93,.19),d));vec3 Z=cross(d,X);
      float tall=(.0030+.0036*luck(3.)+.0030*smoothstep(.1,.6,snoise(d*26.)))*size*uBig;
      float flower=step(luck(4.),mix(.05,.16,uBloom)+.10*smoothstep(.25,.6,snoise(d*17.+4.)));
      float gust=sin(uTime*1.5+dot(d,vec3(31.,17.,23.)))*.5+sin(uTime*3.1+luck(5.)*6.)*.22;
      vec3 p;vec3 glow=vec3(0.);vec3 base=green*mix(.62,.80,luck(6.));vec3 col;
      if(aBit.y<.5){
        float round_=position.z+luck(7.)*6.283;float up=position.y;
        vec3 out_=X*cos(round_)+Z*sin(round_);vec3 side=X*-sin(round_)+Z*cos(round_);
        float long_=mix(.7,1.1,fract(aBit.x*7.3+luck(8.)));
        p=out_*(.10+up*up*(.62+.15*gust))*tall+side*position.x*tall*.115*(1.-up*.35)+d*up*tall*long_;
        p+=X*gust*up*up*tall*.16;
        // Dark between the blades, lighter where they reach the sun.
        col=base*mix(.58,1.62,up)+vec3(.035,.035,-.004)*up*up*(1.-uLantern);
      }else{
        float open_=flower*(.8+.5*luck(9.));
        float r=position.x*open_*tall*.27*step(.5,aBit.x);
        vec3 lean=normalize(d+X*(luck(10.)-.5)*.9+Z*(luck(11.)-.5)*.9);
        vec3 fx=normalize(cross(lean,Z));vec3 fz=cross(lean,fx);
        p=d*tall*mix(.0,1.18,flower)+X*gust*tall*.18+(fx*cos(position.z)+fz*sin(position.z))*r+lean*r*.35;
        float kind=luck(12.);
        vec3 petal=kind<.4?vec3(.95,.92,.86):kind<.7?vec3(.98,.72,.16):vec3(.93,.40,.55);
        petal=mix(petal,kind<.5?vec3(1.,.93,.95):vec3(.62,.36,.90),uBloom);
        petal=mix(petal,vec3(.35,.80,.95),uLantern);
        col=mix(vec3(.92,.55,.08),petal,step(.5,aBit.x));
        // Some of them hold a little light after dark.
        glow=col*mix(.10,.85,step(.45,luck(13.)))*(.75+.25*sin(uTime*1.3+luck(14.)*40.));
      }
      float nl=dot(d,uStar);float soft=.10+.16*uAtmos;
      float day=max(0.,nl)*smoothstep(-soft*.4,soft,nl);
      // The sun shows through them from behind.
      vec3 V=normalize(uEyeAt-d*(1.+lift));
      float through=pow(max(dot(-V,uStar),0.),3.)*smoothstep(-.05,.2,nl)*(aBit.y<.5?position.y:.6);
      vec3 SUN=vec3(1.,.955,.88)*uSun;
      vLit=col*(SUN*(day*1.85+through*.9)+vec3(.010,.014,.024)*(1.+uAtmos)+vec3(.050,.080,.130)*smoothstep(-.12,.35,nl)*min(1.,uAtmos*2.2));
      vLit+=(col*vec3(.09,.15,.26)+vec3(.0010,.0022,.0046)+glow*.55)*smoothstep(.06,-.16,nl)*uLife;
      // Thick air takes the far ones, as it takes the ground they grow on.
      if(uVeil>.001){
        float away=length(uEyeAt-d*(1.+lift))/${HAZE_FAR.toFixed(2)};
        vLit=mix(uMurk*(SUN*smoothstep(-.32,.88,nl)*1.18+vec3(.012,.016,.026)),vLit,exp(-uVeil*2.3*away*away));
      }
      gl_Position=projectionMatrix*modelViewMatrix*vec4(d*(1.+lift-.0003)+p,1.);
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vLit;uniform float uEncode;
    void main(){gl_FragColor=vec4(vLit,1.);
      ${OUTPUT}
    }`,
});

const mix32 = (a: number, b: number, c: number) => {
  let h = Math.imul(a + 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 1, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
/** The six sides of a box around the world, and which way each lies. */
const SIDES = [0, 1, 2].flatMap((axis) => [1, -1].map((sign) => ({ axis, sign })));

/** Plants everything within reach of here. A tuft always grows in the same place, whoever comes by. */
export function plant(focus: Point, into: Float32Array): number {
  const reach = GRASS_REACH + MARGIN;
  const far = Math.cos(reach);
  const most = into.length / 4;
  // As close together as they can stand if there are to be enough for everywhere in sight.
  const step = Math.sqrt((Math.PI * 2 * (1 - far)) / (most * 0.95));
  const f = [focus.x, focus.y, focus.z];
  let n = 0;
  for (let side = 0; side < 6; side++) {
    const { axis, sign } = SIDES[side]!;
    const [ua, va] = [(axis + 1) % 3, (axis + 2) % 3];
    const deep = f[axis]! * sign;
    if (deep < 0.2) continue; // too far round to have any of it
    const [cu, cv] = [f[ua]! / deep, f[va]! / deep];
    const wide = reach * 1.35 * (1 + cu * cu + cv * cv);
    const from = (c: number) => Math.max(Math.ceil(-1 / step), Math.floor((c - wide) / step));
    const to = (c: number) => Math.min(Math.floor(1 / step) - 1, Math.ceil((c + wide) / step));
    for (let i = from(cu); i <= to(cu); i++) for (let j = from(cv); j <= to(cv); j++) {
      const own = mix32(i, j, side);
      const u = (i + own) * step;
      const v = (j + mix32(j, i, side + 9)) * step;
      const k = 1 / Math.sqrt(1 + u * u + v * v);
      if ((f[axis]! * sign + f[ua]! * u + f[va]! * v) * k < far) continue;
      // The corners of a box are further out than the middles of its sides, so its squares are smaller from here.
      if (mix32(i, j, side + 20) > k * k * k) continue;
      if (n >= most) return n;
      into[n * 4 + axis] = sign * k;
      into[n * 4 + ua] = u * k;
      into[n * 4 + va] = v * k;
      into[n * 4 + 3] = own;
      n++;
    }
  }
  return n;
}
/** Whether somebody has walked so far that there is no more grass ahead of them. */
export const needsPlanting = (planted: Point | null, at: Point) => !planted || apart(planted, at) > MARGIN * 0.8;
