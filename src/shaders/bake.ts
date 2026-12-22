import { NOISE } from './noise';

export const BAKE_VERTEX = /* glsl */ `
varying vec3 vDir;
void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;

/**
 * Terrain fields for solid worlds. Everything that changes during play (sea
 * level, ice, plants) is a threshold over these, so nothing is ever re-baked.
 * R height · G variation · B craters (signed) · A cloud density
 */
export const BAKE_SOLID = /* glsl */ `
precision highp float;
varying vec3 vDir;uniform float uSeed;
${NOISE}
float craters(vec3 p,float density){
  vec3 i=floor(p),f=fract(p);float h=0.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
    vec3 g=vec3(x,y,z);vec3 r=hash33(i+g+uSeed);
    if(r.z>density)continue;
    float size=.22+.36*fract(r.x*7.31);
    float d=length(g+.25+.5*r-f)/size;
    if(d<1.5){
      float bowl=-(1.-smoothstep(0.,.86,d))*.85;
      float rim=exp(-pow((d-.93)/.14,2.))*.6;
      h+=(bowl+rim)*size;
    }
  }
  return h;
}
void main(){
  vec3 d=normalize(vDir);
  vec3 o=vec3(uSeed*.37,uSeed*.11,-uSeed*.23);
  vec3 q=d*1.35+o;
  vec3 w=vec3(fbm(q+3.1,4),fbm(q+17.7,4),fbm(q-9.2,4));
  float base=fbm(q+w*.75,7);
  float ridge=1.-abs(snoise(d*4.+o+w*1.4));
  ridge=ridge*ridge*(.6+.4*fbm(d*11.+o,4));
  float h=.5+base*.52+(ridge-.42)*.16*smoothstep(-.1,.35,base);
  float v=.5+.62*fbm(d*3.4+o.zxy+w*.6,6);
  float c=craters(d*2.6+o,.42)*.5+craters(d*6.2+o,.5)*.24+craters(d*14.+o,.55)*.1;
  vec3 cw=vec3(fbm(d*1.9+o.yzx,4),fbm(d*1.9+o+5.,4),fbm(d*1.9+o-5.,4));
  float cloud=.5+.62*fbm(d*vec3(2.1,3.5,2.1)+cw*1.25+o.yxz,6);
  gl_FragColor=vec4(h,v,c,cloud);
}
`;

/** Gas giants. R large swirls · G stretched streaks · B storms · A haze */
export const BAKE_GAS = /* glsl */ `
precision highp float;
varying vec3 vDir;uniform float uSeed;
${NOISE}
void main(){
  vec3 d=normalize(vDir);vec3 o=vec3(uSeed*.37,uSeed*.11,-uSeed*.23);
  vec3 w=vec3(fbm(d*2.4+o,4),fbm(d*3.4+o+8.,4),fbm(d*2.4+o-8.,4));
  float swirl=fbm(d*vec3(3.,7.5,3.)+w*1.3+o,6);
  float streak=fbm(d*vec3(4.5,34.,4.5)+w*1.6+o,5);
  float storm=0.;
  for(int i=0;i<9;i++){
    vec3 r=hash33(vec3(float(i)*3.7,uSeed,float(i)));
    float lat=(r.x-.5)*1.15;float lon=r.y*6.2831;float s=mix(.035,.16,pow(r.z,3.));
    if(i==0){lat=-.36;s=.2;}
    vec3 c=vec3(cos(lat)*cos(lon),sin(lat),cos(lat)*sin(lon));
    vec3 e=d-c;e.y*=1.9;float k=length(e)/s;
    storm+=exp(-k*k*1.6)-.55*exp(-pow((k-1.15)/.22,2.));
  }
  gl_FragColor=vec4(swirl,streak,storm,.5+.5*fbm(d*5.+o,4));
}
`;

export const BAKE_NEBULA = /* glsl */ `
precision highp float;
varying vec3 vDir;uniform float uSeed;
${NOISE}
void main(){
  vec3 d=normalize(vDir);
  vec3 w=vec3(fbm(d*1.3+4.,5),fbm(d*1.3-7.,5),fbm(d*1.3+13.,5));
  float a=fbm(d*1.5+w*1.1,7);
  float b=fbm(d*2.1-w*1.3+20.,7);
  float dust=fbm(d*4.2+w*2.2+40.,7);
  // A loose band across the sky, so the nebula has a direction.
  vec3 axis=normalize(vec3(.32,.88,-.34));
  float band=exp(-pow(dot(d,axis)*1.9+w.x*.5,2.));
  float cloud=smoothstep(-.12,.75,a)*band;
  float warm=smoothstep(.05,.7,b)*band;
  vec3 c=vec3(.0035,.0055,.0125);
  c+=vec3(.012,.026,.06)*band*.7;
  c+=vec3(.030,.066,.125)*cloud;
  c+=vec3(.115,.055,.062)*warm*cloud*1.5;
  c+=vec3(.12,.085,.045)*pow(warm,3.)*cloud*1.2;
  c*=mix(1.,.28,smoothstep(.02,.5,dust)*band);
  gl_FragColor=vec4(c*vec3(.86,.70,.62),1.);
}
`;
