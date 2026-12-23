import { NOISE, OUTPUT } from './noise';

/** Starlight falling on a world, drawn as a soft column to line moons up in. */
export const SUNBEAM_VERTEX = /* glsl */ `
varying vec3 vN;varying vec3 vV;varying float vAlong;varying float vRound;
void main(){
  vAlong=position.y;vRound=atan(position.z,position.x);
  vec4 w=modelMatrix*vec4(position,1.);
  vec3 s=vec3(dot(modelMatrix[0].xyz,modelMatrix[0].xyz),dot(modelMatrix[1].xyz,modelMatrix[1].xyz),dot(modelMatrix[2].xyz,modelMatrix[2].xyz));
  vN=mat3(modelMatrix)*(normal/s);vV=cameraPosition-w.xyz;
  gl_Position=projectionMatrix*viewMatrix*w;
}
`;
export const SUNBEAM_FRAGMENT = /* glsl */ `
precision highp float;varying vec3 vN;varying vec3 vV;varying float vAlong;varying float vRound;
uniform vec3 uSun;uniform float uTime,uOpacity,uDirect;
${NOISE}
void main(){
  float facing=abs(dot(normalize(vN),normalize(vV)));
  float along=smoothstep(0.,.26,vAlong)*smoothstep(1.,.42,vAlong);
  float dust=.86+.14*snoise(vec3(vRound*1.6,vAlong*3.-uTime*.05,uTime*.08));
  float light=pow(facing,1.5)*along*dust*uOpacity;
  vec3 c=vec3(1.,.83,.52)*uSun*light*mix(.105,.075,uDirect);
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * A comet's tail: a ribbon that always faces the camera. It starts at the head,
 * points away from the star, and a dust tail also bends back along the way the
 * comet came.
 */
export const TAIL_VERTEX = /* glsl */ `
uniform vec3 uHead,uAway,uLag;uniform float uLength,uMouth,uSpread,uFlare,uMin;
varying float vT;varying float vS;
vec3 at(float t){return uHead+(uAway*t+uLag*t*t)*uLength;}
void main(){
  float t=position.x;vT=t;vS=position.y;
  vec3 p=at(t);vec3 along=normalize(at(t+.01)-p+vec3(1e-7));
  vec3 side=cross(along,normalize(cameraPosition-p));
  // Looking straight along the tail there is no sideways; any will do, and the head hides it.
  side=length(side)>1e-3?normalize(side):vec3(0.,1.,0.);
  float w=max(uMouth+uSpread*pow(max(t,1e-5),uFlare),uMin*length(cameraPosition-p));
  gl_Position=projectionMatrix*viewMatrix*vec4(p+side*position.y*w,1.);
}
`;
/** Gas, glowing blue: narrow, straight and streaked. */
export const GAS_TAIL_FRAGMENT = /* glsl */ `
precision highp float;varying float vT;varying float vS;uniform float uTime,uShine,uSeed,uDirect;
${NOISE}
void main(){
  float bend=.16*snoise(vec3(vT*3.2-uTime*.22,uSeed,uTime*.05))*vT;
  float s=vS+bend;
  float body=exp(-s*s*7.);
  // Streamers, flowing outwards and pulling apart as they go.
  float strands=.5+.5*snoise(vec3(s*(5.5-2.*vT),vT*2.2-uTime*.42,uSeed+3.));
  float fine=.5+.5*snoise(vec3(s*13.,vT*3.4-uTime*.7,uSeed+9.));
  float core=exp(-s*s*90.)*exp(-vT*4.5);
  float light=body*mix(1.,strands*.95+fine*.35,smoothstep(.02,.4,vT))*exp(-vT*2.3)*smoothstep(1.,.72,vT)*smoothstep(1.,.8,abs(vS));
  vec3 c=mix(vec3(.30,.56,1.),vec3(.16,.30,.95),vT)*light*1.15+vec3(.62,.86,1.)*core*.8;
  gl_FragColor=vec4(c*uShine*mix(1.,.72,uDirect),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
/** Dust, lit by the star: broad, curved and pale. */
export const DUST_TAIL_FRAGMENT = /* glsl */ `
precision highp float;varying float vT;varying float vS;uniform float uTime,uShine,uSeed,uDirect;uniform vec3 uSun;
${NOISE}
void main(){
  // Brighter along its leading edge.
  float lean=vS*.5+.5;
  float body=exp(-vS*vS*4.2)*mix(1.25,.55,lean);
  float bands=.82+.18*snoise(vec3(vS*3.4+vT*1.2,vT*1.1-uTime*.05,uSeed));
  float grain=.9+.1*snoise(vec3(vS*16.,vT*22.-uTime*.25,uSeed+5.));
  float light=body*bands*grain*exp(-vT*1.9)*smoothstep(1.,.55,vT)*smoothstep(1.,.7,abs(vS));
  vec3 c=mix(vec3(1.,.90,.72),vec3(1.,.72,.48),vT)*mix(vec3(1.),uSun,.4);
  gl_FragColor=vec4(c*light*uShine*mix(.62,.46,uDirect),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
/** The head: a bright grain of ice in a cloud of its own making. */
export const COMA_FRAGMENT = /* glsl */ `
precision highp float;varying vec2 vUv;uniform float uShine,uTime,uSeed,uDirect;
void main(){
  float r=length(vUv);if(r>1.)discard;
  float edge=smoothstep(1.,.45,r);
  float core=exp(-r*r*900.)*5.+exp(-r*r*150.)*1.5;
  float cloud=exp(-r*r*20.)*.55+exp(-r*4.2)*.22;
  float beat=.95+.05*sin(uTime*1.9+uSeed);
  vec3 c=vec3(1.,.97,.9)*core+mix(vec3(.62,.95,.86),vec3(.42,.66,1.),smoothstep(0.,.6,r))*cloud;
  gl_FragColor=vec4(c*edge*beat*uShine*mix(1.,.75,uDirect),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Shooting stars: each instance is one streak, running along the curve of its world's sky. */
export const METEOR_VERTEX = /* glsl */ `
attribute vec3 aFrom;attribute vec3 aAlong;attribute vec4 aLife;   // age 0-1, length, brightness, height
uniform float uRadius,uMin;varying float vT;varying float vS;varying float vLight;varying float vAge;
vec3 at(float s){vec3 d=normalize(aFrom+aAlong*s);return d*(aLife.w-.03*s/max(aLife.y,.01));}
void main(){
  vT=position.x;vS=position.y;vAge=aLife.x;
  // The head races ahead, and the tail follows until it has caught up.
  float head=aLife.y*smoothstep(0.,.62,aLife.x);
  float tail=aLife.y*smoothstep(.12,1.,aLife.x)*.9;
  float s=mix(head,tail,vT);
  vec4 p=modelMatrix*vec4(at(s),1.);vec4 q=modelMatrix*vec4(at(s+.01),1.);
  vec3 view=cameraPosition-p.xyz;
  vec3 side=cross(q.xyz-p.xyz,view);
  side=length(side)>1e-6?normalize(side):vec3(0.);
  // Drawn out to a point behind, and rounded in front.
  float shape=sqrt(clamp(vT/.035,0.,1.))*mix(1.,.3,vT);
  float w=max(uRadius*.0085*sqrt(aLife.z),uMin*length(view)*1.6)*max(shape,.02);
  vLight=aLife.z*step(1e-4,aLife.x)*step(aLife.x,.9999);
  gl_Position=projectionMatrix*viewMatrix*vec4(p.xyz+side*position.y*w,1.);
}
`;
export const METEOR_FRAGMENT = /* glsl */ `
precision highp float;varying float vT;varying float vS;varying float vLight;varying float vAge;uniform float uDirect;
void main(){
  float across=exp(-vS*vS*5.)*smoothstep(1.,.75,abs(vS));
  float along=pow(max(1.-vT,0.),1.9);
  float fade=smoothstep(1.,.6,vAge)*smoothstep(0.,.06,vAge);
  vec3 c=mix(vec3(1.,.98,.92)*3.,vec3(.50,.92,.86)*1.25,smoothstep(.02,.16,vT));
  c=mix(c,vec3(1.,.66,.40),smoothstep(.3,.95,vT));
  gl_FragColor=vec4(c*across*along*fade*vLight*mix(1.,.85,uDirect),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** A world with no star of its own: black ice, faint warmth from deep down, and a borrowed edge of light. */
export const LOST_VERTEX = /* glsl */ `
varying vec3 vObj;varying vec3 vN;varying vec3 vWorld;
void main(){vObj=position;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}
`;
export const LOST_FRAGMENT = /* glsl */ `
precision highp float;varying vec3 vObj;varying vec3 vN;varying vec3 vWorld;
uniform float uTime,uShine,uSeed,uEncode;uniform vec3 uSun;
${NOISE}
void main(){
  vec3 d=normalize(vObj);vec3 q=d+uSeed*.13;vec3 N=normalize(vN);vec3 V=normalize(cameraPosition-vWorld);vec3 L=normalize(-vWorld);
  // Plates of ice, with cracks where they meet.
  vec3 w=vec3(fbm(q*1.7,3),fbm(q*1.7+7.,3),fbm(q*1.7-7.,3));
  float plates=fbm(q*2.6+w*.9,5);
  float crack=1.-abs(snoise(q*1.15+w*.62));
  float fine=1.-abs(snoise(q*2.9+w*1.1+3.));
  // A few long rifts, with fainter ones branching off near them.
  float vein=smoothstep(.955,1.,crack)+.35*smoothstep(.965,1.,fine)*smoothstep(.55,.95,crack);
  vec3 bump=vec3(snoise(q*9.),snoise(q*9.+4.),snoise(q*9.+8.));
  vec3 n=normalize(N+bump*.09);
  vec3 ice=mix(vec3(.13,.18,.28),vec3(.46,.56,.68),smoothstep(-.35,.5,plates));
  ice=mix(ice,vec3(.07,.06,.09),smoothstep(.1,.5,fbm(q*3.3-w,4))*.7);
  float day=smoothstep(-.06,.55,dot(n,L));
  vec3 c=ice*uSun*day*1.05;
  // Starlight from everywhere else, just enough to make out its shape.
  c+=ice*vec3(.55,.70,1.)*(.075+.13*pow(max(dot(n,normalize(vec3(.25,.9,.2)))*.5+.5,0.),2.));
  // Warmth from inside, breathing slowly.
  float beat=.72+.28*snoise(q*1.4+vec3(0.,uTime*.10,0.));
  float heat=vein*beat*smoothstep(-.12,.4,fbm(q*1.1+11.,3)+.05);
  c+=(vec3(1.,.42,.16)*heat*.62+vec3(.85,.20,.08)*pow(max(crack,0.),14.)*.10*beat)*(1.-day*.85);
  // A last breath of air, frozen thin.
  float rim=pow(1.-clamp(dot(N,V),0.,1.),3.2);
  c+=vec3(.30,.52,.95)*rim*(.10+.75*smoothstep(-.35,.5,dot(N,L)));
  gl_FragColor=vec4(c*uShine,1.);
  ${OUTPUT}
}
`;
