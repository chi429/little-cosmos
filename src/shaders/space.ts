import { CLOUD } from './cloud';
import { GAS } from './gas';
import { NOISE } from './noise';

export const STAR_VERTEX = /* glsl */ `
varying vec3 vObj;varying vec3 vN;varying vec3 vV;
void main(){vObj=position;vec4 w=modelMatrix*vec4(position,1.);
// Squashed in the line-up, so its normals need the inverse of that squash.
vec3 s=vec3(dot(modelMatrix[0].xyz,modelMatrix[0].xyz),dot(modelMatrix[1].xyz,modelMatrix[1].xyz),dot(modelMatrix[2].xyz,modelMatrix[2].xyz));
vN=normalize(mat3(modelMatrix)*(normal/s));
vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}
`;
export const STAR_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vObj;varying vec3 vN;varying vec3 vV;uniform float uTime,uSpots,uGrain;uniform vec3 cool,mid,hot,rim;
${NOISE}
void main(){
  vec3 d=normalize(vObj)*uGrain;float t=uTime*.045;
  vec3 w=vec3(fbm(d*2.+t,3),fbm(d*2.-t+9.,3),fbm(d*2.+t*.7-9.,3));
  float cells=1.-abs(snoise(d*7.+w*1.6+vec3(0.,t*2.,0.)));
  float fine=1.-abs(snoise(d*17.+w*3.-t*3.));
  float big=fbm(d*2.4+w+t,4);
  float heat=.42+.34*cells*cells+.16*fine+.55*big;
  float spot=smoothstep(.30,.52,fbm(d*1.7+w*.5-t*.5+30.,3));
  heat-=spot*uSpots;
  // Rounding can take this past 1, and a power of less than nothing is a broken pixel that bloom spreads into a black box.
  float mu=clamp(dot(normalize(vN),normalize(vV)),0.,1.);
  vec3 c=mix(cool,mid,smoothstep(.12,.55,heat));
  c=mix(c,hot,smoothstep(.5,1.05,heat));
  c*=mix(.62,1.12,pow(mu,.6));
  c+=rim*pow(1.-mu,3.5)*1.1;
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
export const CORONA_VERTEX = /* glsl */ `
varying vec2 vUv;uniform float uSize;
void main(){vUv=uv*2.-1.;
vec4 mv=viewMatrix*modelMatrix*vec4(0.,0.,0.,1.);mv.xy+=position.xy*uSize;gl_Position=projectionMatrix*mv;}
`;
export const CORONA_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUv;uniform float uTime,uSize,uStar,uStrength;uniform vec3 halo,glow;
${NOISE}
void main(){
  float r=length(vUv)*uSize*.5/uStar;      // in star radii
  if(r<.8)discard;
  vec2 a=normalize(vUv);
  float rays=.5+.5*fbm(vec3(a*2.1,uTime*.035-r*.10),4);
  float wisps=.5+.5*fbm(vec3(a*5.5,uTime*.05-r*.35),4);
  float k=max(r-1.,0.);
  float light=exp(-k*3.4)*.95+exp(-k*.95)*.20*mix(.45,1.5,rays)+.030/(1.+k*k*.55);
  light+=exp(-k*4.2)*wisps*.6;
  float fade=smoothstep(1.,.35,length(vUv));
  vec3 c=mix(halo,glow,exp(-k*1.7));
  gl_FragColor=vec4(c*light*fade*uStrength,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * A black hole, where the picture can't be bent after it is drawn: its dark middle, and the thin ring
 * of starlight round it. Also how one is shown at its real size, which would be far too small to find.
 */
export const HOLE_VERTEX = /* glsl */ `
varying vec2 vUv;varying vec3 vAt;varying vec3 vMiddle;uniform float uSize;
void main(){vUv=uv*2.-1.;
vec4 middle=modelMatrix*vec4(0.,0.,0.,1.);vMiddle=middle.xyz;
vec4 mv=viewMatrix*middle;mv.xy+=position.xy*uSize;
vAt=cameraPosition+mv.xyz*mat3(viewMatrix);
gl_Position=projectionMatrix*mv;}
`;
export const HOLE_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUv;varying vec3 vAt;varying vec3 vMiddle;uniform float uSize,uStar,uGone,uFed,uTurn,uPlain;uniform vec3 uRim,uHot;
uniform vec3 uGas;    // the gas: its outer edge, how much there is, and how far round it has gone
${GAS}
void main(){
  // How close this line of sight would pass, were it straight: in widths of the dark middle.
  vec3 look=normalize(vAt-cameraPosition);
  vec3 hole=vMiddle-cameraPosition;
  float miss=length(cross(hole,look));
  float r=miss/uStar;
  float w=fwidth(r);
  float soft=max(w,.022);
  float dark=smoothstep(1.+soft,1.-soft,r);
  float thin=max(.03,w*1.15);
  float ring=exp(-pow((r-1.025)/thin,2.));
  float a=atan(vUv.y,vUv.x)+uTurn;
  ring*=.4+.6*(.5+.5*sin(a*2.+.9))*(.72+.28*sin(a*5.-1.3));
  float out_=step(1.,r);
  ring+=.09*exp(-max(r-1.,0.)*11.)*out_;
  float faint=mix(.2,1.,smoothstep(.012,.06,w)*uPlain);
  // Beside glowing gas, that thin ring of starlight is far too faint to find.
  bool gassy=uGas.y>0.;
  float lit=gassy?min(1.,uGas.y*3.):0.;
  vec3 light=ring*(uRim*faint*(1.-lit)+uHot*(gassy?0.:uFed)*1.3);
  float cover=dark;
  if(gassy){
    // No light comes out of the middle. But beside gas this bright, whoever looks sees a little of its glare across it,
    // and a glow all round it.
    light+=uHot*lit*(dark*(.006+.022*exp(-(1.-min(r,1.))*5.))+(1.-dark)*.06*exp(-max(r-1.,0.)*1.5));
    // Right at its edge, light from all the gas has been round the back and comes out as one thin, bright ring.
    light+=uHot*lit*1.3*exp(-pow((r-1.012)/max(.02,w*1.1),2.));
    float rs=uStar/DARK;
    vec4 gas=follow(-hole/rs,look,miss/rs,uGas,rs,0.,1e9,w*DARK);
    light=light*(1.-gas.a)+gas.rgb;
    cover=1.-(1.-dark)*(1.-gas.a);
  }
  light*=uGone;cover*=uGone;
  if(cover<.003&&max(light.r,max(light.g,light.b))<.003)discard;
  // What is behind the middle is covered, and what is behind the gas. Light adds to whatever is there.
  gl_FragColor=vec4(light,cover);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** A point of light for a world too small and far away to make out. */
export const GLINT_FRAGMENT = /* glsl */ `
precision highp float;varying vec2 vUv;uniform vec3 uColor;uniform float uGlint;
void main(){
  float d=length(vUv);
  float light=smoothstep(.46,.26,d)+.35*pow(max(0.,1.-d),2.);
  gl_FragColor=vec4(mix(uColor,vec3(1.),.35),light*uGlint);
  #include <colorspace_fragment>
}
`;

/** A pulsar's beam: a soft cone of light, brightest along its middle and fading outwards. */
export const BEAM_VERTEX = /* glsl */ `
varying vec3 vN;varying vec3 vV;varying float vAlong;
void main(){
  vAlong=position.y;
  vec4 w=modelMatrix*vec4(position,1.);
  // The cone is stretched, so its normals need the inverse of that stretch.
  vec3 s=vec3(dot(modelMatrix[0].xyz,modelMatrix[0].xyz),dot(modelMatrix[1].xyz,modelMatrix[1].xyz),dot(modelMatrix[2].xyz,modelMatrix[2].xyz));
  vN=mat3(modelMatrix)*(normal/s);vV=cameraPosition-w.xyz;
  gl_Position=projectionMatrix*viewMatrix*w;
}
`;
export const BEAM_FRAGMENT = /* glsl */ `
precision highp float;varying vec3 vN;varying vec3 vV;varying float vAlong;
uniform vec3 halo,glow;uniform float uBeam,uTime;
void main(){
  float facing=abs(dot(normalize(vN),normalize(vV)));
  float along=exp(-vAlong*4.2)*smoothstep(1.,.55,vAlong)*(.92+.08*sin(vAlong*60.-uTime*5.));
  gl_FragColor=vec4(mix(halo,glow,exp(-vAlong*5.))*pow(facing,2.6)*along*uBeam*.5,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const STARS_VERTEX = /* glsl */ `
attribute float aSize;attribute vec3 aColor;attribute float aPhase;
uniform float uTime,uPixel;varying vec3 vColor;varying float vBig;
void main(){
  float tw=.82+.18*sin(uTime*(.5+aPhase*1.3)+aPhase*40.);
  vColor=aColor*tw;vBig=smoothstep(2.4,3.6,aSize);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  gl_PointSize=aSize*uPixel*mix(1.,2.6,vBig);
}
`;
export const STARS_FRAGMENT = /* glsl */ `
precision highp float;varying vec3 vColor;varying float vBig;
void main(){
  vec2 p=gl_PointCoord*2.-1.;float r=length(p);
  float a=mix(smoothstep(1.,.1,r),exp(-r*r*16.)+exp(-r*r*3.2)*.16,vBig);
  gl_FragColor=vec4(vColor*a*(1.-smoothstep(.85,1.,r)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
export const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const sky = (setup: string, cloud: string) => /* glsl */ `
precision highp float;varying vec3 vDir;uniform samplerCube uMap,uCloudMap;uniform float uCloud,uTinted;uniform vec3 uMain,uAccent;
${setup}
void main(){
  vec3 c=textureCube(uMap,normalize(vDir)).rgb;
  if(uCloud>.001)c+=${cloud}*uCloud;
  // The sky is cool where it is faint and warm where it is bright, and each part can be given another colour.
  if(uTinted>.001)c=mix(c,uMain*max(c.b-.45*c.r,0.)*1.08+uAccent*max(c.r-.18*c.b,0.)*1.25,uTinted);
  // Dither so the darkest gradients never band.
  float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  c+=(n-.5)*.0016;
  gl_FragColor=vec4(max(c,0.),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
export const SKY_FRAGMENT = sky('', 'textureCube(uCloudMap,normalize(vDir)).rgb');
/** The same sky, with the cloud worked out again for every pixel. Far slower, but sharp at any size. */
export const SHARP_SKY_FRAGMENT = sky(CLOUD, 'cloud(normalize(vDir))');

/**
 * Orbit drawn as a camera-width ribbon, built entirely in the vertex shader. An orbit can be a million times wider than
 * a world on it, so everything is measured from the camera, and its corners gather where it passes closest by.
 */
export const ORBIT_VERTEX = /* glsl */ `
attribute float aAngle;attribute float aSide;
uniform float uA,uE,uOmega,uWidth,uNear,uGather;uniform vec3 uFrom;   // the closest part: where it is along the orbit, and from the camera
varying float vAngle;varying float vSide;varying vec3 vPos;varying float vWide;varying float vPulse;
uniform vec4 uRipple[3];   // where a note set it off, its age, its strength, and 1 for a hum
uniform float uCalm;
/** Light from recent notes. It runs ahead and behind along the orbit, spreading out as it fades. */
float pulse(float angle){
  float sum=0.;
  for(int i=0;i<3;i++){
    vec4 r=uRipple[i];
    if(r.z<.001)continue;
    float away=abs(mod(angle-r.x+3.14159265,6.2831853)-3.14159265)*uA;
    float gone=mix(8.5*r.y*exp(-r.y*.28),0.,max(r.w,uCalm));
    float broad=mix(1.1+1.3*r.y,7.,r.w);
    float fade=mix(exp(-r.y*1.05)*smoothstep(0.,.05,r.y)*smoothstep(2.6,1.7,r.y),pow(sin(3.14159265*clamp(r.y/11.,0.,1.)),2.)*.42,r.w);
    float d=(away-gone)/broad;
    sum+=r.z*fade*exp(-d*d);
  }
  return sum;
}
vec3 turned(float x,float z){float c=cos(uOmega),s=sin(uOmega);return vec3(x*c-z*s,0.,x*s+z*c);}
void main(){
  float d=aAngle-3.14159265;
  if(uGather>.01)d=3.14159265*sinh(uGather*d/3.14159265)/sinh(uGather);
  float E=uNear+d,b=uA*sqrt(1.-uE*uE);
  vAngle=E;vSide=aSide;
  vec3 p=uFrom+2.*sin(d*.5)*turned(-uA*sin(uNear+d*.5),b*cos(uNear+d*.5));
  vec3 t=normalize(turned(-uA*sin(E),b*cos(E)));vec3 n=vec3(-t.z,0.,t.x);
  vPulse=pulse(E);
  // Room for the glow, which has to be drawn here for screens that have no bloom.
  vWide=1.+6.*smoothstep(.01,.5,vPulse);
  float w=uWidth*vWide*length(p);vPos=p;
  gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(p+n*aSide*w),1.);
}
`;
export const ORBIT_FRAGMENT = /* glsl */ `
precision highp float;varying float vAngle;varying float vSide;varying vec3 vPos;varying float vWide;varying float vPulse;uniform vec3 uBody;
uniform float uAnomaly,uSelected,uOpacity,uDirect;uniform vec3 uTint;
void main(){
  float behind=mod(uAnomaly-vAngle,6.2831853)/6.2831853;   // 0 at the world, 1 just ahead
  float trail=pow(1.-behind,2.6);
  float a=(.13+.62*trail)*mix(.62,1.,uSelected)+uSelected*.14;
  float side=abs(vSide)*vWide;
  a*=smoothstep(1.,.35,side);
  vec3 c=mix(vec3(.50,.60,.78),uTint,.25+.55*trail);
  // A bright thread with a soft edge, in the world's own colour.
  float thread=exp(-side*side*1.1),halo=exp(-side*side*.11)*smoothstep(1.,.6,abs(vSide));
  float note=vPulse*(1.5*thread+.5*halo);
  c=(c*a+mix(uTint,vec3(1.,.96,.88),.5*thread)*note*mix(2.1,1.3,uDirect))/max(a+note,1e-4);
  a=min(a+note,1.);
  a*=smoothstep(uBody.z*1.35,uBody.z*2.6,length(vPos.xz-uBody.xy));   // never crosses the world's face
  a*=uOpacity;
  gl_FragColor=vec4(c,mix(a,pow(max(a,0.),.62),uDirect));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const ZONE_FRAGMENT = /* glsl */ `
precision highp float;varying vec2 vPos;uniform float uInner,uOuter,uOpacity,uTime,uDirect,uGoal;
void main(){
  float r=length(vPos);float w=fwidth(r);
  float t=(r-uInner)/(uOuter-uInner);
  float body=smoothstep(0.,.18,t)*smoothstep(1.,.82,t);
  float lines=smoothstep(w*1.5,0.,abs(r-uInner))+smoothstep(w*1.5,0.,abs(r-uOuter));
  float ang=atan(vPos.y,vPos.x);
  float tick=smoothstep(.10,.0,abs(fract(ang*28.6479+.5)-.5))*smoothstep(.9,1.,t)*step(t,1.);
  vec3 c=mix(vec3(.95,.76,.42),vec3(.45,.80,.62),smoothstep(0.,.35,t));
  c=mix(c,vec3(.48,.70,.95),smoothstep(.65,1.,t));
  c=mix(c,vec3(1.,.86,.56),uGoal);
  c*=c*.9;
  float a=body*(.24+.03*sin(uTime*.7+r))+lines*.6+tick*.4;
  if(a<.002)discard;
  a*=uOpacity;
  gl_FragColor=vec4(c,mix(a,pow(a,.62),uDirect));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
export const ZONE_VERTEX = /* glsl */ `
attribute float aAngle;attribute float aSide;uniform float uInner,uOuter;varying vec2 vPos;
void main(){
  // A little over either edge, for the lines along them.
  vPos=vec2(cos(aAngle),-sin(aAngle))*mix(uInner*.98,uOuter*1.02,aSide*.5+.5);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(vPos.x,0.,-vPos.y,1.);
}
`;

export const BURST_VERTEX = /* glsl */ `
attribute vec3 aDir;attribute float aRand;
uniform float uT,uRadius,uPixel,uMode;varying float vA;
void main(){
  float life=clamp(uT*1.25-aRand*.25,0.,1.);
  float e=1.-pow(1.-life,3.);
  vec3 d=aDir;float a=uT*(1.+aRand*2.)*uMode;
  d.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*d.xz;
  float reach=mix(1.6+aRand*2.4,.35+aRand*.6,uMode);
  vec4 mv=modelViewMatrix*vec4(d*uRadius*(1.04+e*reach),1.);
  vA=sin(life*3.14159)*(.4+.6*fract(aRand*17.));
  gl_PointSize=uPixel*(1.2+2.6*fract(aRand*31.))*uRadius*34./max(-mv.z,.1);
  gl_Position=projectionMatrix*mv;
}
`;
export const BURST_FRAGMENT = /* glsl */ `
precision highp float;varying float vA;uniform vec3 uTint;
void main(){
  float r=length(gl_PointCoord*2.-1.);
  gl_FragColor=vec4(uTint*exp(-r*r*5.)*vA*1.6,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
export const MARKER_FRAGMENT = /* glsl */ `
precision highp float;varying vec2 vUv;uniform float uTime,uOpacity;
void main(){
  float r=length(vUv);float w=fwidth(r);
  float ring=smoothstep(w*1.6,0.,abs(r-.93));
  float a=atan(vUv.y,vUv.x)+uTime*.12;
  float arcs=smoothstep(.30,.34,abs(fract(a/1.5707963)-.5));
  gl_FragColor=vec4(vec3(1.,.84,.55),ring*arcs*uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
