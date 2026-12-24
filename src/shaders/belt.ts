/** Rocks and dust of an asteroid belt. Both are placed entirely in the vertex shader. */
import { MAX_WORLDS } from '../simulation/planetFactory';

export const ROCK_VERTEX = /* glsl */ `
attribute vec4 aPlace;   // offset across the belt (-1 to 1), angle, height, size
attribute vec4 aShape;   // tumbling axis, random
uniform float uInner,uOuter,uTurn,uTime,uPerPixel,uReveal,uScale;
uniform vec3 uWorlds[${MAX_WORLDS}];uniform int uNearby;   // x, z and the radius kept clear, for the worlds close enough to matter
varying vec3 vWorld;varying vec3 vNormalW;varying float vShade;varying float vFacets;
mat3 turn(vec3 k,float a){float c=cos(a),s=sin(a),t=1.-c;
return mat3(t*k.x*k.x+c,t*k.x*k.y+s*k.z,t*k.x*k.z-s*k.y,t*k.x*k.y-s*k.z,t*k.y*k.y+c,t*k.y*k.z+s*k.x,t*k.x*k.z+s*k.y,t*k.y*k.z-s*k.x,t*k.z*k.z+c);}
void main(){
  float half_=(uOuter-uInner)*.5;
  // Inner rocks lap outer ones. Whole 64ths, so uTurn can wrap without a jump.
  float lap=1.-floor(aPlace.x*8.+.5)/64.;
  float angle=aPlace.y+uTurn*lap;
  float r=uInner+half_*(1.+aPlace.x);
  vec3 c=vec3(cos(angle)*r,aPlace.z*(.16+half_*.14),sin(angle)*r);

  // Worlds sweep their surroundings clean.
  float keep=smoothstep(aShape.w*.6,aShape.w*.6+.4,uReveal);
  for(int i=0;i<uNearby;i++)
    keep*=smoothstep(uWorlds[i].z,uWorlds[i].z*1.35,distance(c.xz,uWorlds[i].xy));

  float pixel=uPerPixel*distance(cameraPosition,c);
  float size=max(aPlace.w*uScale,pixel*.62)*keep;
  vFacets=smoothstep(2.,5.,size/pixel);

  vec3 p=position;float k=aShape.w*40.;
  p*=1.+.24*sin(p.x*2.7+k)+.20*sin(p.y*3.3+k*1.7)+.16*sin(p.z*4.1+k*2.3);
  p*=vec3(1.,.62+.3*fract(k*.37),.72+.28*fract(k*.71));
  p=turn(normalize(aShape.xyz),k+uTime*(.12+.5*fract(k*.53)))*p;
  vShade=.72+.56*fract(k*.19);
  vWorld=c+p*size;vNormalW=normalize(p);
  gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);
}
`;

export const ROCK_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vWorld;varying vec3 vNormalW;varying float vShade;varying float vFacets;
uniform vec3 uColor,uSun;uniform float uSelected;
void main(){
  vec3 L=normalize(-vWorld);
  // Up close each face catches the light by itself; specks are too small for that.
  vec3 face=normalize(cross(dFdx(vWorld),dFdy(vWorld)));
  if(dot(face,cameraPosition-vWorld)<0.)face=-face;
  float near=max(dot(normalize(mix(vNormalW,face,.8)),L),0.)*1.9+.02;
  float speck=.62+.3*max(dot(normalize(cameraPosition-vWorld),L),0.);
  vec3 col=uColor*uSun*vShade*mix(speck,near,vFacets)*(1.+.35*uSelected);
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const DUST_VERTEX = /* glsl */ `
attribute float aAngle;attribute float aSide;
uniform float uInner,uOuter;varying float vAngle;varying float vSide;
void main(){
  vAngle=aAngle;vSide=aSide*1.25;
  float r=mix(uInner,uOuter,vSide*.5+.5);
  gl_Position=projectionMatrix*viewMatrix*vec4(cos(aAngle)*r,0.,sin(aAngle)*r,1.);
}
`;

export const DUST_FRAGMENT = /* glsl */ `
precision highp float;varying float vAngle;varying float vSide;
uniform vec3 uColor;uniform float uTurn,uDensity,uReveal,uSelected,uDirect;
void main(){
  float a=vAngle-uTurn;
  float clump=.72+.16*sin(a*5.+vSide*2.)+.12*sin(a*13.-vSide*3.);
  float dust=exp(-vSide*vSide*2.6)*smoothstep(1.25,.8,abs(vSide))*clump*(.05+.13*uDensity);
  float w=fwidth(vSide);
  float edge=smoothstep(w*1.6,0.,abs(abs(vSide)-1.08))*.55*uSelected;
  float alpha=(dust+edge)*uReveal;
  if(alpha<.002)discard;
  vec3 c=mix(uColor*.8,vec3(1.,.84,.55),edge/(dust+edge));
  gl_FragColor=vec4(c,mix(alpha,pow(alpha,.78),uDirect));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
