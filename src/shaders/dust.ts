/** The ring of dust round a star that has pulled worlds apart, and the stream each one leaves on the way in. */
import { NOISE } from './noise';

/** How starlight comes through dust: brightest where the dust hangs between the star and whoever is looking. */
const SCATTER = /* glsl */ `
float through(vec3 at,vec3 eye){
  float c=dot(normalize(at),normalize(eye-at));
  float g=.55;return .5+.62*(1.-g*g)/pow(1.+g*g-2.*g*c,1.5);
}
/** Close in, dust is so hot that it glows by itself, and then it is vapour. */
vec3 glowing(float hot){return mix(vec3(.75,.15,.04),vec3(1.7,.66,.2),hot)*hot*hot;}
/**
 * Round a black hole it falls far faster, and rubs against itself until all of it shines: deep red
 * at the outside, then orange and gold, and white-hot at the inside edge. x is 0 there, and 1 at the outside.
 */
uniform float uHeat;
vec3 blazing(float x){
  float t=clamp(1.-x,0.,1.);
  vec3 c=mix(vec3(.95,.13,.025),vec3(1.9,.44,.07),smoothstep(.02,.4,t));
  c=mix(c,vec3(2.3,.98,.26),smoothstep(.3,.68,t));
  c=mix(c,vec3(2.5,1.7,.95),smoothstep(.62,1.,t));
  return c*(.36+1.2*t*t);
}
/**
 * It goes round so fast that the side coming towards us looks brighter than the side going away.
 * Seen from straight above, neither side is coming or going, and both look the same.
 */
float towards(vec3 at,vec3 eye){
  vec3 going=normalize(vec3(-at.z,0.,at.x));
  float c=dot(going,normalize(eye-at));
  return (1.+.5*c)*(1.+.5*c);
}
`;

/** A grain near enough to have a shape: a chip of rock, lit from the side the star is on. Further off, just a speck. */
const CHIP = /* glsl */ `
varying vec3 vStarward;varying float vSeed;varying float vPx;
vec4 chip(vec2 p,vec3 color,float alpha){
  float close=smoothstep(2.2,5.,vPx);
  float a=atan(p.y,p.x);
  float edge=mix(1.,.70+.15*sin(a*2.+vSeed*40.)+.10*sin(a*3.+vSeed*97.)+.05*sin(a*7.+vSeed*61.),close);
  float r=length(p)/edge;
  if(r>1.)discard;
  vec3 n=vec3(p/edge,sqrt(max(0.,1.-r*r)));
  // Broken faces, rather than a ball.
  n=normalize(n+.42*vec3(sin(p.x*5.+vSeed*50.+p.y*3.),sin(p.y*6.+vSeed*71.),0.));
  float lit=.05+1.5*max(dot(n,vStarward),0.);
  return vec4(color*mix(1.,lit,close),alpha*mix(smoothstep(1.,.45,r),smoothstep(1.,.86,r),close));
}
`;

/** Drawn on the same strip as orbits and belts. */
export const DUST_RING_VERTEX = /* glsl */ `
attribute float aAngle;attribute float aSide;
uniform float uInner,uOuter;varying vec3 vAt;varying float vAcross;varying float vAngle;
void main(){
  vAcross=aSide*.5+.5;vAngle=aAngle;
  float r=mix(uInner,uOuter,vAcross);
  vAt=vec3(cos(aAngle)*r,0.,sin(aAngle)*r);
  gl_Position=projectionMatrix*viewMatrix*vec4(vAt,1.);
}
`;
export const DUST_RING_FRAGMENT = /* glsl */ `
precision highp float;varying vec3 vAt;varying float vAcross;varying float vAngle;
uniform sampler2D uBands;   // across the ring: the colour of the dust there, and how much of it
uniform float uInner,uOuter,uTurn,uDusty,uReveal,uDirect,uFine;uniform vec3 uSun;
uniform vec3 uGaps[4];     // worlds going round among the dust: where they are, and how far each has swept it clear
${NOISE}
${SCATTER}
/** Dust further in goes round faster, so whatever gathers is soon drawn out into long, thin streaks. */
float streaks(float wound,float seed,float r){
  float a=vAngle-uTurn-wound*(pow(r/uInner,-1.5)-.62);
  vec3 p=vec3(cos(a)*1.5,sin(a)*1.5,r/uInner*9.+seed);
  float n=.5+.5*snoise(p);
  n=mix(n,.5+.5*snoise(vec3(cos(a)*3.1,sin(a)*3.1,r/uInner*31.+seed*1.7)),.42);
  if(uFine>.5)n=mix(n,.5+.5*snoise(vec3(cos(a)*11.,sin(a)*11.,r/uInner*96.+seed*2.3)),.3);
  return n;
}
void main(){
  float r=length(vAt);float a=vAngle;
  // Neither edge is a clean circle.
  float x=vAcross+.035*snoise(vec3(cos(a-uTurn)*1.3,sin(a-uTurn)*1.3,2.))+.02*snoise(vec3(cos(a-uTurn)*4.,sin(a-uTurn)*4.,7.));
  vec4 band=texture2D(uBands,vec2(clamp(x,0.,1.),.5));
  // Two sets of streaks take turns: each fades away before it is wound too tight, and comes back undone.
  float t=uTurn/6.2831853;float one=fract(t*.5);float two=fract(t*.5+.5);
  float n=mix(streaks((two-.5)*9.,floor(t*.5+.5)*7.3+3.,r),streaks((one-.5)*9.,floor(t*.5)*7.3,r),1.-abs(one*2.-1.));
  float grooves=.72+.28*snoise(vec3(r/uInner*46.,4.,1.));
  float d=band.a*smoothstep(0.,.10,x)*smoothstep(1.,.62,x);
  d*=mix(.06,1.9,smoothstep(.24,.82,n))*grooves;
  for(int i=0;i<4;i++)if(uGaps[i].z>0.)d*=smoothstep(1.1,2.5,distance(vAt.xz,uGaps[i].xy)/uGaps[i].z+.16*(n-.5));
  // Grains too small to see one by one still leave it rough.
  float fine=length(fwidth(vAt.xz))*230./uInner;
  if(uFine>.5){vec3 h=hash33(floor(vec3(vAt.xz*230./uInner,uInner)));d*=1.+(h.x-.5)*.4*smoothstep(.45,.9,fine);}
  // Looking along it, there is more of it in the way.
  vec3 V=normalize(cameraPosition-vAt);
  float deep=d*uDusty*uReveal*1.9/max(abs(V.y),.2);
  float alpha=1.-exp(-deep);
  if(alpha<.003)discard;
  float hot=smoothstep(.34,.0,x);
  float near=pow(uInner/r,1.35);
  // Round a black hole it is its own light, and shows hardly any that it catches.
  vec3 col=band.rgb*uSun*through(vAt,cameraPosition)*near*(.85+.95*n)*mix(1.,.2,uHeat);
  col+=mix(glowing(hot)*(.55+.6*n),blazing(x)*(.45+1.*n)*towards(vAt,cameraPosition),uHeat);
  gl_FragColor=vec4(col,mix(alpha,pow(alpha,.8),uDirect));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Grains large enough to pick out, each on an orbit of its own. */
export const GRAIN_VERTEX = /* glsl */ `
attribute vec4 aRand;
uniform sampler2D uBands;uniform float uInner,uOuter,uTurn,uDusty,uReveal,uPixel,uPerPixel,uChip;uniform vec3 uSun;
varying vec3 vColor;varying float vA;varying vec3 vStarward;varying float vSeed;varying float vPx;
${SCATTER}
void main(){
  float x=.03+.94*(aRand.x+aRand.y+aRand.w)/3.;
  x=mix(x,aRand.x,.35);
  vec4 band=texture2D(uBands,vec2(x,.5));
  float r=mix(uInner,uOuter,x);
  // Whole 64ths, so that the turn can start again without a jump.
  float lap=floor(pow(r/uInner,-1.5)*64.+.5)/64.;
  float a=aRand.y*6.2831853+uTurn*lap*1.6;
  float lift=(aRand.z+fract(aRand.w*13.7)-1.)*.022*r*(.4+x);
  vec3 at=vec3(cos(a)*r,lift*sin(a*1.+aRand.w*40.),sin(a)*r);
  vec4 mv=viewMatrix*vec4(at,1.);
  float here=step(fract(aRand.w*7.7),min(1.,band.a*1.4)*min(1.,uDusty*1.15))*uReveal;
  float big=pow(fract(aRand.z*31.7),9.);
  float size=uChip*(.0011+.0046*big);
  float px=min(size/(uPerPixel*max(-mv.z,.01)),9.);
  gl_PointSize=here*uPixel*max(1.1,px*2.);
  vPx=px;vSeed=aRand.w;vStarward=normalize((viewMatrix*vec4(0.,0.,0.,1.)-mv).xyz);
  float near=pow(uInner/r,1.35);
  float hot=smoothstep(.26,0.,x);
  // They tumble, and catch the light now and then.
  float glint=.7+.5*pow(.5+.5*sin(uTurn*64.*floor(1.+3.*aRand.z)*.125+aRand.x*90.),6.);
  vColor=(band.rgb*1.9*uSun*through(at,cameraPosition)*near*glint+mix(glowing(hot),blazing(x)*.9,uHeat))*(.7+.6*fract(aRand.x*17.3));
  // One right in front of the camera would only be in the way.
  vA=clamp(px*1.6,.42,1.)*smoothstep(.12,.5,-mv.z);
  gl_Position=projectionMatrix*mv;
}
`;
export const GRAIN_FRAGMENT = /* glsl */ `
precision highp float;varying vec3 vColor;varying float vA;
${CHIP}
void main(){
  gl_FragColor=chip(vec2(gl_PointCoord.x,1.-gl_PointCoord.y)*2.-1.,vColor,vA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * What is streaming off one world. It is placed round the star, turning with the world, where the stream stands
 * still however fast the pieces in it go: ahead and inwards from the near side, behind and outwards from the far side.
 */
export const STREAM_VERTEX = /* glsl */ `
attribute vec4 aRand;
uniform float uTime,uGrip,uRadius,uStretch,uPixel,uPerPixel,uHeading,uAway,uInner,uOuter,uGas,uChip;uniform vec3 uSun,uColor;
varying vec3 vColor;varying float vA;varying float vPuff;varying vec3 vStarward;varying float vSeed;varying float vPx;
${SCATTER}
void main(){
  float pick=fract(aRand.z*91.7);
  vPuff=step(.84,pick);
  // Most of it is taken from the near side.
  float inwards=step(fract(aRand.w*5.31),.7);
  float pace=mix(.055,.085,aRand.y)*mix(.8,1.,inwards);
  float s=fract(uTime*pace+aRand.x);
  float go=s*s*(.35+.65*s);
  // From a small patch facing the star, or facing away from it, spreading out as it goes.
  float wide=(aRand.y+fract(aRand.w*3.3)-1.);
  // Drawn out into strands, as anything is that falls a long way.
  wide+=.055*sin(wide*17.+1.)+.024*sin(wide*41.);
  float tall=(fract(aRand.z*7.9)+fract(aRand.x*23.1)-1.);
  float patch_=uRadius*mix(.60,.24,smoothstep(0.,.14,s));
  float from=uAway+mix(1.,-1.,inwards)*uRadius*(uStretch-.16);
  float lane=mix(uInner,uOuter,mix(.42+.55*aRand.w,.05+.5*aRand.w,inwards));
  float r=mix(from,lane,smoothstep(0.,.9,s*s*1.1));
  float bend=mix(-1.75,2.7,inwards)*go;
  float cloud=uRadius*(.07+.26*s)+.045*uInner*s;
  float a=uHeading+bend+wide*(patch_*(1.-s)+cloud)/max(r,.1)+wide*.5*go;
  float deep=fract(aRand.w*17.9)+fract(aRand.y*31.3)-1.;
  r+=(deep+.05*sin(deep*19.))*cloud*.8;
  vec3 at=vec3(cos(a)*r,tall*mix(patch_,cloud*.34,smoothstep(0.,.5,s)),sin(a)*r);
  vec4 mv=viewMatrix*vec4(at,1.);
  float on=step(fract(aRand.x*61.3+aRand.w),.12+.88*uGrip)*smoothstep(0.,.05,s)*smoothstep(1.,.6,s);
  float near=pow(uInner/max(r,uInner*.8),1.2);
  float hot=smoothstep(uInner*1.35,uInner*.95,r);
  float fresh=exp(-s*9.);
  float warm=max(hot,fresh*(.55+.3*uGas));
  vColor=uColor*uSun*through(at,cameraPosition)*near*(.65+.6*fract(aRand.x*17.3))+mix(glowing(warm),blazing(1.-hot)*hot+glowing(warm)*.6,uHeat)*mix(1.,.5,vPuff);
  float size=mix(uChip*(.0011+.0052*pow(fract(aRand.z*31.7),8.)),uRadius*(.10+.26*s)+uInner*.035*s,vPuff);
  float px=size/(uPerPixel*max(-mv.z,.01));
  px=mix(min(px,9.),px,vPuff);
  gl_PointSize=on*uPixel*max(1.1,px*2.);
  vPx=px;vSeed=aRand.w;vStarward=normalize((viewMatrix*vec4(0.,0.,0.,1.)-mv).xyz);
  vA=mix(clamp(px*1.5,.25,1.),(.13-.085*s)*(.4+.6*uGrip)*(.35+1.3*fract(aRand.y*57.)),vPuff)*on*smoothstep(.12,.5,-mv.z);
  gl_Position=projectionMatrix*mv;
}
`;
export const STREAM_FRAGMENT = /* glsl */ `
precision highp float;varying vec3 vColor;varying float vA;varying float vPuff;
${CHIP}
void main(){
  vec2 p=vec2(gl_PointCoord.x,1.-gl_PointCoord.y)*2.-1.;
  if(vPuff>.5){
    float r=length(p);float a=vA*exp(-r*r*3.4)*smoothstep(1.,.6,r);
    if(a<.002)discard;
    gl_FragColor=vec4(vColor,a);
  }else gl_FragColor=chip(p,vColor,vA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
