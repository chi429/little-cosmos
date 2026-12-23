/** Light strung between two worlds: one thread for each moment, straight from where one was to where the other was. */
export const THREAD_VERTEX = /* glsl */ `
precision highp float;
attribute float aThread;attribute vec2 aCorner;   // which thread; along it (0-1) and to either side (-1, 1)
uniform vec4 uInner,uOuter;   // size, stretch and direction of each orbit, and where on it the pattern began
uniform vec2 uLaps,uScreen;   // laps of each world for one pattern; the size of the screen in pixels
uniform float uThreads,uStrung,uWidth,uClosed,uDirect;
varying float vAlong,vSide,vLight,vFresh;
const float TAU=6.2831853;
vec3 onOrbit(vec4 o,float M){
  M=mod(M+3.14159265,TAU)-3.14159265;
  float E=M;
  for(int i=0;i<5;i++)E-=(E-o.y*sin(E)-M)/(1.-o.y*cos(E));
  float x=o.x*(cos(E)-o.y),z=o.x*sqrt(1.-o.y*o.y)*sin(E);
  float c=cos(o.z),s=sin(o.z);return vec3(x*c-z*s,0.,x*s+z*c);
}
void main(){
  float now=fract(uStrung);
  // The last one is tied to the worlds themselves, and travels with them.
  float live=step(uThreads-.5,aThread);
  float u=mix(aThread/uThreads,now,live);
  vec3 a=onOrbit(uInner,uInner.w+uLaps.x*TAU*u);
  vec3 b=onOrbit(uOuter,uOuter.w+uLaps.y*TAU*u);
  vAlong=aCorner.x;vSide=aCorner.y;

  // How long ago it was strung, as a share of the pattern.
  float ago=mod(now-u,1.);
  float there=max(step(u,uStrung),live);
  vFresh=max(exp(-ago*uThreads*.16),live);
  // When a pattern closes, light runs once round all of it and leaves it brighter for a while.
  float wave=exp(-pow((uClosed*.62-ago)*7.,2.))*step(uClosed,3.);
  float glow=3.4*exp(-uClosed*1.05);
  // On screens without a glow of their own, light piles up much faster.
  vLight=there*(1.+(glow+1.7*wave)*mix(1.,.45,uDirect))+1.5*vFresh*there+2.2*live;

  vec4 p=viewMatrix*vec4(a,1.),q=viewMatrix*vec4(b,1.);
  // Cut off whatever is behind the camera, or it would be flung across the screen.
  const float NEAR=-.12;
  if(p.z>NEAR&&q.z>NEAR){gl_Position=vec4(2.,2.,2.,1.);return;}
  if(p.z>NEAR)p=mix(p,q,(p.z-NEAR)/(p.z-q.z));
  else if(q.z>NEAR)q=mix(q,p,(q.z-NEAR)/(q.z-p.z));
  p=projectionMatrix*p;q=projectionMatrix*q;
  vec2 way=(q.xy/q.w-p.xy/p.w)*uScreen;
  way=length(way)>1e-4?normalize(way):vec2(1.,0.);
  float w=uWidth*(1.+.7*vFresh+.9*live);
  vec4 at=mix(p,q,aCorner.x);
  at.xy+=vec2(-way.y,way.x)*aCorner.y*w*2./uScreen*at.w;
  gl_Position=at;
}
`;

export const THREAD_FRAGMENT = /* glsl */ `
precision highp float;
varying float vAlong,vSide,vLight,vFresh;
uniform vec3 uFrom,uTo;uniform float uShown,uDirect;
void main(){
  float across=exp(-vSide*vSide*4.2)*smoothstep(1.,.7,abs(vSide));
  vec3 c=mix(uFrom,uTo,smoothstep(.05,.95,vAlong));
  // Newly strung threads are nearly white, and take on their colour as they cool.
  c=mix(c,vec3(1.,.95,.84),.62*vFresh);
  float a=across*vLight*uShown;
  gl_FragColor=vec4(c*a*mix(1.,.46,uDirect),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
