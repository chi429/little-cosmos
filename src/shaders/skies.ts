/** What is above a world: clouds that float over the ground, curtains of aurora, and the lines of its magnetic field. */
import { NOISE, OUTPUT, RING } from './noise';
import { OPENING } from './opening';
import { EYE, FLATTEN, MOON_SHADOW, TURNING } from './planet';

/** How high clouds float, in the world's radii. Real ones are far lower, but from out in space nobody could tell that they float at all. */
export const CLOUD_HIGH = { solid: 0.024, gas: 0.014 };
/** The same for somebody standing under them, where the view is from high enough to look down on the usual ones. */
export const CLOUD_OVERHEAD = 0.5;

export const CLOUDS_VERTEX = /* glsl */ `
varying vec3 vObj;varying vec3 vWorld;varying vec3 vNormalW;
uniform float uHigh;
${FLATTEN}
void main(){
  vObj=position;vec3 p=position*(1.+uHigh);
  vWorld=mat3(modelMatrix)*p;vNormalW=normalize(TO_WORLD(normal));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}
`;
/** `kind` is GAS, LAND or GEM: a giant's clouds are drawn out along its winds, and a crystal has no map to take any from. */
export const cloudsFragment = (kind: 'GAS' | 'LAND' | 'GEM') => /* glsl */ `
#define ${kind}
precision highp float;
varying vec3 vObj;varying vec3 vWorld;varying vec3 vNormalW;
uniform mat4 modelMatrix;
uniform samplerCube uMap;uniform float uTime,uSeed,uEncode,uDirect,uRings,uRadius,uAtmos,uCloudy,uFloat,uClear,uVeil,uMethane;
uniform vec3 uColor,uCenter,uPole,uSun;uniform vec4 uLamp;
#define SUN (vec3(1.,.955,.88)*uSun)
${EYE}${RING}${MOON_SHADOW}${TURNING}${NOISE}${FLATTEN}${OPENING}
/** How thick the clouds are here before anything is made of it, more or less from 0 to 1. */
float thickAt(vec3 d,float drift){
#ifdef GAS
  vec3 e=rotY(d,drift*1.4);
  return .47+textureCube(uMap,e).g*.52+textureCube(uMap,rotY(d,-drift*.7+2.1)).r*.42;
#endif
#ifdef LAND
  return textureCube(uMap,rotY(d,drift)).a*.86+textureCube(uMap,rotY(d,-drift*.6+2.1)).g*.17;
#endif
#ifdef GEM
  vec3 e=rotY(d,drift)*vec3(2.2,3.,2.2)+uSeed;
  return .5+.42*fbm(e+fbm(e*1.3,2)*.5,4);
#endif
}
void main(){
  if(TAKEN_AWAY(vObj))discard;
  vec3 d=normalize(vObj);
  vec3 L=normalize(-uCenter-vWorld),V=normalize(EYE-vWorld),N=normalize(vNormalW);
  // From underneath, it is their undersides that show.
  float under=uClear*step(dot(N,V),0.);
  float px=length(fwidth(d));
  float drift=uTime*.008;
  float c1=thickAt(d,drift);
  vec3 dc=rotY(d,drift);
#ifdef GAS
  vec3 fine=vec3(13.,62.,13.);
#else
  vec3 fine=vec3(13.,19.,13.);
#endif
  float n1=snoise(dc*fine+c1*3.)*smoothstep(.05,.012,px),n2=snoise(dc*fine*2.7+c1*5.)*smoothstep(.02,.005,px),n3=snoise(dc*fine*6.5+n2)*smoothstep(.008,.002,px);
  float thick=c1+n1*.055+n2*.034+n3*.022;
  float th=mix(.98,.50,uCloudy),wide=.34;
#ifdef GAS
  // These are only ever streaks and wisps, or nobody could see the giant for them.
  th=mix(1.02,.60,min(uCloudy/1.5,1.));wide=.30;
#endif
  float a=smoothstep(th-.05,th+wide,thick)*smoothstep(0.,.1,uCloudy);
  a*=.5+.5*smoothstep(.08,.6,a);
#ifdef GAS
  a*=smoothstep(.97,.80,abs(d.y))*.85;
#endif
  // They part for somebody at work on the land, are lost in thick haze, and thin out as the view comes down through them.
  a*=uFloat*(1.-.9*uLamp.w)*(1.-.94*uVeil)*(1.-.9*smoothstep(.05,.35,uClear)*smoothstep(.95,.6,uClear));
  a*=mix(1.,smoothstep(.02,.22,abs(dot(N,V))),under);
  if(a<.004)discard;
  // The side of each that faces the star is brighter than the side that doesn't.
  vec3 LO=normalize((L*mat3(modelMatrix))/vec3(1.,uFlat*uFlat,1.));
  float cs=thickAt(normalize(d+LO*.03),drift);
  float nl=dot(N,L),soft=.10+.16*uAtmos;
  float lump=(c1-cs)*.75+(n1*.03+n2*.05+n3*.05);
  float day=smoothstep(-soft,.75,nl+lump);
  vec3 lit=mix(vec3(.90,.62,.45),vec3(1.),smoothstep(0.,.35,nl))*SUN*day*1.30*moonShadow(vWorld,L);
  lit*=mix(1.,mix(1.05,.60,smoothstep(.2,1.,a)),under);
#ifdef GAS
  lit*=mix(mix(uColor,vec3(1.,.97,.92),.78),vec3(.95,.99,1.),uMethane);
#endif
  lit+=vec3(.006,.009,.016)*(1.+2.*under);
  gl_FragColor=vec4(lit,min(a*mix(.95,.9,under),1.));
  ${OUTPUT}
}
`;

/** How high the curtains stand, in the world's radii. */
export const AURORA_VERTEX = /* glsl */ `
attribute vec4 aWhere;  // how far round, how far up, which curtain, and which pole
uniform float uTime,uOval,uTall,uSeed,uGiant;uniform vec3 uCenter;
varying vec3 vRound;varying float vUp,vNight,vWhich;
${NOISE}
void main(){
  float a=aWhere.x,up=aWhere.y,which=aWhere.z,pole=aWhere.w;
  vec3 ring=vec3(cos(a),sin(a),pole*3.+which*2.3+uSeed);
  // Folded like cloth in a slow wind: wide folds, and small ones within them.
  float fold=snoise(ring*vec3(1.5,1.5,1.)+vec3(0.,0.,uTime*.030))*.075+snoise(ring*vec3(5.,5.,1.)+vec3(0.,0.,uTime*.055))*.022+snoise(ring*vec3(13.,13.,1.)-vec3(0.,0.,uTime*.09))*.007;
  float high=up*uTall*(.75+.45*snoise(ring*vec3(3.,3.,1.)+uTime*.04+9.));
  // A giant's are too vast for folds that size to show: from out in space each is a smooth, broad ring round the pole.
  fold*=mix(1.,.2,uGiant);
  // They lean outwards as they rise, along the lines of the field.
  float off=uOval+which*mix(.062,.04,uGiant)+fold+high*.42*uOval+up*.085*uGiant;
  float r=1.014+high;
  vec3 p=vec3(sin(off)*cos(a),pole*cos(off),sin(off)*sin(a))*r;
  vec3 w=mat3(modelMatrix)*p;
  vRound=ring;vUp=up;vWhich=which;
  vNight=dot(normalize(w),normalize(-uCenter));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}
`;
export const AURORA_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vRound;varying float vUp,vNight,vWhich;
uniform float uTime,uGlow,uGiant;
${NOISE}
void main(){
  // Seen edge on, a curtain can be handed heights far beyond its own, where the sums below would come to infinity times
  // nothing. One such dot is enough for the glow to turn the whole picture black.
  float up=clamp(vUp,0.,1.);vec3 around=vec3(clamp(vRound.xy,-1.,1.),vRound.z);
  float rays=.5+.5*snoise(vec3(around.xy*19.,uTime*.16+vWhich*4.+around.z));
  rays=mix(rays,.5+.5*snoise(vec3(around.xy*47.,uTime*.22-vWhich)),.4);
  float swell=smoothstep(-.55,.75,snoise(vec3(around.xy*1.5,uTime*.06+vWhich*1.7+around.z)));
  // Sharp along the bottom, where the air is too thick to go any further, and fading away upwards.
  float body=smoothstep(0.,.05,up)*exp(-up*mix(4.6,2.2,rays))*(1.-smoothstep(.75,1.,up));
  vec3 earth=mix(vec3(.10,1.,.46),vec3(.46,.22,1.),smoothstep(.22,.62,up));
  earth=mix(earth,vec3(1.,.16,.36),smoothstep(.55,.95,up)*.7);
  earth=mix(vec3(.9,.45,.75),earth,smoothstep(.0,.07,up));
  vec3 giant=mix(vec3(1.,.36,.62),vec3(.42,.26,1.),smoothstep(.08,.55,up));
  vec3 c=mix(earth,giant,uGiant);
  float dark=mix(1.,.13,smoothstep(-.12,.32,vNight));
  float a=body*(.25+1.15*rays*rays)*(.12+swell)*dark*uGlow*(1.-.3*vWhich);
  gl_FragColor=vec4(c*a*1.5,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Lines of a magnetic field, as iron filings show them round a bar magnet. What blows from the star squashes them on the
 * side that faces it, and draws them out into a tail behind. Each is a ribbon turned to face whoever is looking.
 */
export const FIELD_VERTEX = /* glsl */ `
attribute vec4 aLine;  // how far along it, which side of it, how far round the world, and how far out it goes
uniform float uReach,uWide;uniform vec3 uCenter;
varying float vAlong,vAcross,vOut,vRoundAt;
vec3 at(float s){
  float out_=1.+(aLine.w-1.)*uReach;
  float from=asin(sqrt(1./out_));
  float t=mix(from,3.14159265-from,s);
  vec3 p=out_*sin(t)*sin(t)*vec3(sin(t)*cos(aLine.z),cos(t),sin(t)*sin(aLine.z));
  float size=length(modelMatrix[1].xyz);
  vec3 q=mat3(modelMatrix)*p/size;vec3 S=normalize(-uCenter);
  float a=dot(q,S),m=smoothstep(1.1,2.8,length(q));
  q-=S*m*(max(a,0.)*.26+max(-a,0.)*.95);
  return modelViewMatrix[3].xyz+mat3(viewMatrix)*q*size;
}
void main(){
  float s=aLine.x;
  vec3 here=at(s),way=at(min(s+.004,1.))-at(max(s-.004,0.));
  vec3 side=normalize(cross(way,here)+1e-9);
  vAlong=s;vAcross=aLine.y;vOut=aLine.w;vRoundAt=aLine.z;
  gl_Position=projectionMatrix*vec4(here+side*aLine.y*uWide,1.);
}
`;
export const FIELD_FRAGMENT = /* glsl */ `
precision highp float;
varying float vAlong,vAcross,vOut,vRoundAt;
uniform float uTime,uShown;
void main(){
  float line=exp(-vAcross*vAcross*7.);
  vec3 c=mix(vec3(1.,.62,.30),vec3(.36,.60,1.),smoothstep(.12,.88,vAlong));
  // Something runs along each of them, from one pole to the other.
  float run=fract(vAlong*1.4-uTime*.10+fract(sin(vRoundAt*12.9+vOut*7.7)*4375.));
  float bead=(run-.5)*9.;bead=exp(-bead*bead);
  float a=line*(.36+.75*bead)*uShown*smoothstep(0.,.03,vAlong)*smoothstep(1.,.97,vAlong);
  gl_FragColor=vec4(c*a,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
