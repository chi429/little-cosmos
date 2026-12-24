/** How creatures move, and what light does to fur, skin, wet hide and glass eyes. */
import * as THREE from 'three';
import { OUTPUT } from '../shaders/noise';
import { EYE } from '../shaders/planet';
import type { Creature } from '../types/planet';
import { BENDS, COATS, type Coat } from './coats';
import type { Look } from './looks';

export const NOISE3 = /* glsl */ `
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
/** Soft round spots of uneven size: 1 in the middle of one, 0 between them. */
float spots(vec3 p,float few){vec3 i=floor(p),f=fract(p);float s=0.;
  // No spot reaches further than .4, so only the nearer neighbour on each side can have one that comes this far.
  vec3 near_=mix(vec3(-1.),vec3(1.),step(.5,f));
  for(int k=0;k<8;k++){vec3 g=near_*vec3(k&1,(k>>1)&1,k>>2);
    if(h13(i+g+7.)<few)continue;vec3 o=h33(i+g);float r=.20+.20*h13(i+g+3.);s=max(s,smoothstep(r,r*.62,length(g+o-f)));}
  return s;}
`;

/** Whoever is under water or ice is pressed flat against it, since the sea itself can't be seen into. */
const SETTLE = /* glsl */ `#ifdef RAY
  float below=clamp(aLight.w,0.,1.);
  p.y=mix(p.y,p.y*.05+.03,below);p.xz+=below*.035*vec2(sin(uTime*2.1+p.z*7.+aLife.x*9.),cos(uTime*1.7+p.x*7.));
#endif`;
const vertex = ({ shape, pose, whole, fur }: Coat, bends = '') => /* glsl */ `
attribute float aOpen,aEye,aShell;attribute vec4 aMats,aBones;
/** Seed; how briskly it walks, 0-1; how far its head is down to graze, or how brightly it shines, 0-1; how young it is, 0-1. */
attribute vec4 aLife;
/** Its nature: how tall, broad, furry and large-eared it is, then how grand, dark and pale; see nature.ts. Last comes whatever else its kind needs. */
attribute vec4 aForm,aLight;
attribute vec3 aTint;
varying vec3 vRest,vRestN,vN,vAt,vOwn,vTint,vSheet;varying float vOpen,vEye,vShell,vFur,vSeed,vBlink,vPart;varying vec4 vMats,vLife,vForm,vLight,vClip;
uniform float uTime;uniform vec3 uEye;
mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
void swing(inout vec3 p,inout vec3 n,vec3 at,mat3 m){p=at+m*(p-at);n=m*n;}
${bends}
void shape(inout vec3 p,inout vec3 n,float part){
  if(dot(aForm,vec4(1.))+aLight.x+aLight.y+aLight.z<.004&&part<9.5)return; // as plain as they come
  float side=p.x<0.?-1.:1.;
  ${shape ?? ''}
}
vec3 at(vec3 p){vec3 n=vec3(0.,1.,0.);shape(p,n,0.);return p;}
void pose(float bone,inout vec3 p,inout vec3 n,float side){
  float t=uTime,s=aLife.x*40.;
  ${pose}
}
void main(){
  vRest=position;vRestN=normal;vOpen=aOpen;vEye=aEye;vShell=aShell;vMats=aMats;vSeed=aLife.x;vTint=aTint;vPart=aBones.x;vLife=aLife;vForm=aForm;vLight=aLight;vBlink=0.;
  float side=position.x<0.?-1.:1.;
  float fur=0.;
  ${fur ?? ''}
  vFur=fur;
  vec3 comb=vec3(0.,-.75,-.55);
  vec3 p=position+normal*fur*aShell+comb*fur*aShell*aShell*.55*(1.-aEye);
  vec3 n=normal;
  shape(p,n,aBones.x);
  vec3 p2=p,n2=n,p3=p,sheet=vec3(0.,1.,0.);
  pose(aBones.x,p,n,side);pose(aBones.x,p3,sheet,side);
  ${whole ? '' : 'if(aBones.w>.01){pose(aBones.z,p2,n2,side);p=mix(p,p2,aBones.w);n=mix(n,n2,aBones.w);}'}
  ${SETTLE}
  // From the world's own centre: far from the star, a graphics chip can't tell apart places this close together.
  mat3 m=mat3(modelMatrix)*mat3(instanceMatrix);
  vec4 own=instanceMatrix*vec4(p,1.);vOwn=own.xyz;vAt=mat3(modelMatrix)*own.xyz;vN=normalize(m*n);vSheet=normalize(m*sheet);
  gl_Position=projectionMatrix*modelViewMatrix*own;vClip=gl_Position;
}`;

const fragment = ({ paint, sheer, shade, shine, veil, haze, needs }: Coat) => /* glsl */ `
precision highp float;
varying vec3 vRest,vRestN,vN,vAt,vOwn,vTint,vSheet;varying float vOpen,vEye,vShell,vFur,vSeed,vBlink,vPart;varying vec4 vMats,vLife,vForm,vLight,vClip;
uniform vec3 uEye;uniform vec3 uSun,uCenter,uBack,uBelly,uAccent,uFoot,uLantern,uGround,uSky;uniform float uEncode,uTime,uGlow,uNear;
${EYE}${NOISE3}${needs ?? ''}
void main(){
  // Anybody who walks right up to the camera thins out, so that they never fill the view.
  float off=1./gl_FragCoord.w;
  if(off<uNear&&h13(vec3(gl_FragCoord.xy,7.))>smoothstep(uNear*.5,uNear,off))discard;
  vec3 N=normalize(vN),V=normalize(EYE-vAt),L=normalize(-uCenter-vAt),U=normalize(vAt);
  float up=dot(N,U);
  float day=smoothstep(-.12,.22,dot(U,L));
  vec3 r=vRest,m=vec3(abs(r.x),r.yz);
  float clear=1.;
  ${haze ?? ''}

  // ---- glass eyes: dark, deep, and always holding a little of the sky
  if(vEye>.5){
    vec3 e=vRestN;float look=dot(normalize(vec3(e.x*sign(r.x),e.y,e.z)),normalize(vec3(.72,.06,.69)));
    vec3 iris=mix(vec3(.004,.003,.004),uAccent*vec3(.16,.09,.07)+vec3(.05,.022,.01),smoothstep(.80,.42,look)*smoothstep(-.1,.3,look)*(.55+.45*smoothstep(.5,-.6,e.y)));
    vec3 lit=iris*(.3+1.2*day);
    vec3 R=reflect(-V,N);
    lit+=mix(uGround*.03,uSky*.30,smoothstep(-.1,.7,dot(R,U)))*(.04+.55*pow(1.-max(dot(N,V),0.),3.))*(.1+day);
    // A large spark and a small one, placed as a painter would, so that it always looks alive.
    vec3 Rt=normalize(cross(U,V));vec3 Ut=cross(V,Rt);
    vec2 q=vec2(dot(N,Rt),dot(N,Ut));
    float near_=dot(L,Rt)>0.?1.:-1.;
    lit+=vec3(1.,.98,.94)*(smoothstep(.27,.20,length(q-vec2(.30*near_,.40)))*1.5+smoothstep(.12,.07,length(q-vec2(-.26*near_,-.30)))*.55)*(.22+.78*day);
    // By a dim star they have amber eyes, that give a little of the light back.
    float ring=dot(normalize(vec3(e.x*sign(r.x),e.y,e.z)),normalize(vec3(.60,.04,.80)));
    lit=mix(lit,lit+uLantern*vec3(1.,.72,.42)*(.12+.42*day+.16*(1.-day))*smoothstep(.70,.58,ring)*smoothstep(.02,.40,ring)*(.6+.4*smoothstep(.6,-.5,e.y)),vLight.y);
#ifdef BLINKS
    float lid=smoothstep(.0,.06,e.y-mix(.86,-.95,vBlink));
    lit=mix(lit,mix(mix(uBack*vTint,uBelly,.6*max(vForm.z,vLight.z)),uBack*.2,vLight.y)*(.18+1.1*max(dot(N,L),0.)*day),lid);
#endif
    gl_FragColor=vec4(lit,clear);
    ${OUTPUT}
    return;
  }

  // ---- fur, cut from the shells
  float root=1.;
#ifdef FURRY
  if(vShell>0.){
    if(vFur<.006)discard;
    float grain=vMats.w>.5?125.:mix(178.,132.,smoothstep(.014,.034,vFur));
    vec3 q=r*grain;vec3 i=floor(q);
    float tall=.45+.55*h13(i+3.);
    if(vShell>tall)discard; // most strands end below here, so nothing more needs working out
    vec3 f=fract(q)-.5-(h33(i)-.5)*.5;
    float clump=.75+.25*n3(r*17.);
    if(vShell>tall*clump||length(f)>.70*(1.-vShell/(tall*clump)*.72))discard;
  }
  root=mix(mix(.86,.52,smoothstep(.012,.040,vFur)),1.10,pow(vShell,.8));
  if(vFur<.006)root=1.;
#endif

  vec3 col=uBack*vTint;float wet=0.,thin=0.,glow=0.;
${paint}

  // ---- light
  // Wings, flukes and flippers are too thin to shelter themselves, and are lit on whichever side is seen.
  float sheer=0.;
  ${sheer ?? ''}
  sheer=min(sheer,1.);
  N=normalize(mix(N,vSheet*(dot(vSheet,V)<0.?-1.:1.)+N*.25,sheer*.9));
  float nl=dot(N,L);
  float open_=mix(mix(vOpen,1.,.12),1.,sheer);
  float wrap=smoothstep(-.35,1.,nl);
  vec3 term=mix(vec3(1.15,.62,.42),vec3(1.),smoothstep(-.1,.45,nl)); // light warms as it slides round fur and skin
  vec3 direct=uSun*term*wrap*1.75*day*mix(.45,1.,open_);
  ${shade ?? ''}
  vec3 around=mix(uGround*.44,uSky*.74,.5+.5*up)*open_*open_*(.05+day);
  vec3 lit=col*root*(direct+around);
  // light through ears, wings and flippers
  lit+=uAccent*thin*uSun*pow(max(-nl,0.),1.)*.75*day;
  float edge=1.-max(dot(N,V),0.);
  // a soft halo where fur catches the sky, or a clean shine on wet hide
  lit+=mix(col*(uSky*.5+uSun*max(0.,nl+.35))*pow(edge,2.6)*.75,uSky*pow(edge,4.)*.55,wet)*open_*(.08+day);
  vec3 H=normalize(L+V);
  lit+=uSun*wet*(pow(max(dot(N,H),0.),70.)*.9+pow(max(dot(N,H),0.),14.)*.13)*day*step(0.,nl);
  // little lanterns, and stars along a whale's back
  float dark=1.-day;
  lit+=uLantern*glow*(uGlow+dark*2.4)*(.85+.15*sin(uTime*2.+vSeed*30.));
  lit+=col*mix(uGround*.02,uSky*.11,.5+.5*up)*dark*open_;
  lit+=uSky*pow(edge,3.)*.10*dark*open_;
  ${shine ?? ''}
  ${veil ?? ''}
  gl_FragColor=vec4(lit,clear);
  ${OUTPUT}
}`;

const tints = (look: Look) => ({ uBack: look.back, uBelly: look.belly, uAccent: look.accent, uFoot: look.foot, uLantern: look.lantern, uGround: look.ground, uSky: look.sky });
/** Dresses a coat for the world its wearers live on. */
export function dress(coat: THREE.ShaderMaterial, look: Look) {
  for (const [name, hex] of Object.entries(tints(look))) coat.uniforms[name]!.value.set(hex);
}

/** Nobody ever sees the inside of these. */
const SOLID: ReadonlySet<Creature> = new Set(['grazer', 'beetle', 'firefly']);

export function createCoat(kind: Creature, look: Look, shared: Record<string, THREE.IUniform>, furry: boolean) {
  // Written into the shader itself, so that anything comparing two shaders can tell them apart.
  const words = `#define ${kind.toUpperCase()}\n${furry ? '#define FURRY\n' : ''}${kind === 'grazer' || kind === 'petal' ? '#define BLINKS\n' : ''}`;
  const coat = COATS[kind];
  return new THREE.ShaderMaterial({
    vertexShader: words + vertex(coat, BENDS[kind]), fragmentShader: words + fragment(coat),
    side: SOLID.has(kind) ? THREE.FrontSide : THREE.DoubleSide,
    transparent: !!(coat.veil || coat.haze),
    uniforms: {
      ...shared, uCenter: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3() }, uGlow: { value: 0.35 }, uNear: { value: 0 },
      ...Object.fromEntries(Object.entries(tints(look)).map(([name, hex]) => [name, { value: new THREE.Color(hex) }])),
    },
  });
}
