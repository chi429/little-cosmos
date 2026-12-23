/** Shared GLSL: simplex noise (Ashima Arts / Ian McEwan, MIT), fbm and cells. */
export const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;
  vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;
  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float fbm(vec3 p,int octaves){
  float a=.5,s=0.;
  for(int i=0;i<octaves;i++){s+=a*snoise(p);p=p*2.03+vec3(11.7,3.1,7.9);a*=.5;}
  return s;
}
vec3 hash33(vec3 p){
  p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);
  return fract((p.xxy+p.yxx)*p.zyx);
}
`;

/** Ring density at r (in planet radii); shared by the rings and their shadow. */
export const RING = /* glsl */ `
const float RING_IN=1.42;uniform float uRingOut,uRingFill;
/** While a moon is breaking up: the angle it started from, how far its lanes have turned, how far it has spread and how solid it looks. */
uniform vec4 uWreck;
/** Where across the rings its band begins; above 1 when there is none. */
uniform float uNewBand;
float fresh(float t){return smoothstep(uNewBand-.012,uNewBand+.012,t);}
float ringHash(float n){return fract(sin(n*91.345)*47453.5453);}
float ringNoise(float x){float i=floor(x);float f=fract(x);f=f*f*(3.-2.*f);return mix(ringHash(i),ringHash(i+1.),f);}
float ringDensity(float r,float seed){
  float s=r-RING_IN;float t=s/(uRingOut-RING_IN);
  if(t<=0.||t>=1.)return 0.;
  float d=.45+.55*ringNoise(s*9.+seed);
  d*=.62+.38*ringNoise(s*46.+seed*3.);
  d*=.78+.22*ringNoise(s*150.);
  float gaps=1.-.92*smoothstep(.028,.008,abs(t-.66));   // main division
  gaps*=1.-.7*smoothstep(.014,.004,abs(t-.86));
  // The widest rings are swept into lanes instead, one for each moon's orbit.
  float lanes=1.;
  for(int i=0;i<3;i++)lanes*=1.-.97*smoothstep(.2,.15,abs(r-2.75-.62*float(i)));
  d*=mix(gaps,lanes,smoothstep(1.2,2.4,uRingOut-RING_IN));
  d*=mix(.35,1.,smoothstep(.02,.26,t));          // thin inner ring
  return d*uRingFill*smoothstep(0.,.03,t)*smoothstep(1.,.96,t);
}
`;

/** Tone mapping for the composer-free path and for offscreen portraits. */
export const OUTPUT = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>
if(uEncode>.5){
  vec3 c=gl_FragColor.rgb*.8;
  c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
  gl_FragColor.rgb=pow(c,vec3(1./2.2));
}
`;
