import { NOISE } from './noise';

/** What is left of an old star's outer layers, seen from inside: soft billows with glowing edges, and fine threads. Most of the sky stays dark. */
export const CLOUD = /* glsl */ `
${NOISE}
float ridge(float n,float width,float k){return pow(clamp(1.-abs(n)*width,0.,1.),k);}
vec3 cloud(vec3 d){
  vec3 w=vec3(fbm(d*1.3+2.,4),fbm(d*1.3-5.,4),fbm(d*1.3+9.,4));
  float m=fbm(d*1.15+w*.95,5);
  float body=smoothstep(-.30,.50,m);
  float soft=ridge(fbm(d*2.0+w*1.5+11.,5),2.3,2.2);
  float thread=ridge(fbm(d*4.4+w*2.4+31.,6),3.4,4.5);
  float gap=smoothstep(-.02,.46,fbm(d*2.3-w*1.4+50.,5));
  float front=smoothstep(.08,.40,m);
  // Rosy where it is thickest and blue-green everywhere else, never both at once or it turns to grey.
  vec3 c=mix(vec3(.0040,.0440,.0520),vec3(.0760,.0260,.0330),front)*(body*.45+front*.25)*(.30+1.25*soft);
  c+=mix(vec3(.0040,.0560,.0600),vec3(.1050,.0580,.0330),front)*thread*(body*.4+front*.6)*(.4+.6*soft);
  return c*mix(1.,.18,gap);
}
`;
export const BAKE_CLOUD = /* glsl */ `
precision highp float;varying vec3 vDir;
${CLOUD}
void main(){gl_FragColor=vec4(cloud(normalize(vDir)),1.);}
`;

/** The cloud on its way: a few shells of it, one inside another, rolling out from the star. */
export const SHELL_VERTEX = /* glsl */ `
attribute float aLayer;uniform float uFront,uTime;
varying vec3 vDir;varying vec3 vPos;varying vec3 vOut;varying float vLayer;
// Lumpy, so the front rolls rather than swells like a balloon.
vec3 place(vec3 d){
  float a=aLayer*19.;
  float lumps=sin(d.x*3.1+a)*sin(d.y*2.7-a*1.3+d.z)+.55*sin(d.z*5.3+a*.7+d.x*2.)*sin(d.y*4.1+a+uTime*.2);
  return d*uFront*mix(.42,1.,aLayer)*(1.+.085*lumps);
}
void main(){
  vec3 d=normalize(position);
  vec3 t=normalize(cross(d,abs(d.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.)));vec3 b=cross(d,t);
  vDir=d;vLayer=aLayer;vPos=place(d);
  vOut=normalize(cross(place(normalize(d+t*.03))-vPos,place(normalize(d+b*.03))-vPos));
  gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
}
`;
export const SHELL_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vDir;varying vec3 vPos;varying vec3 vOut;varying float vLayer;
uniform samplerCube uMap;uniform float uGlow,uDirect,uTime,uEmbers;
vec3 turn(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);}
void main(){
  vec3 away=cameraPosition-vPos;
  float facing=abs(dot(normalize(vOut),normalize(away)));
  // Looking along a shell there is more of it to see through, until it thins out to nothing at the edge.
  float depth=min(1./max(facing,.34),2.6)*smoothstep(.0,.62,facing);
  vec3 c=textureCube(uMap,turn(vDir,vLayer*2.6+uTime*.006)).rgb;
  c=c*1.15+c*c*15.;
  // Blue-green near the star, where the light is fiercest, and rosy at the front.
  c*=mix(vec3(.66,1.12,1.2),vec3(1.22,.92,.92),vLayer);
  c+=mix(vec3(.0010,.0050,.0062),vec3(.0100,.0034,.0036),vLayer);
  // What little a giant leaves behind when it goes out is only dust, and barely warm.
  c=mix(c,dot(c,vec3(.45,.35,.2))*vec3(1.5,.46,.24),uEmbers);
  // It thins as it reaches the eye, or it would cut through the view like a sheet.
  float near=smoothstep(.5,18.,length(away));
  gl_FragColor=vec4(c*depth*near*uGlow*mix(1.,.8,uDirect),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
