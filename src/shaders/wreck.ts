/** A moon breaking up: rocks, dust and the flash. Pieces are placed entirely in the vertex shader. */

/**
 * Thrown out of the moon, then gathered into a lane of the ring. Each lane turns
 * at its own speed, exactly as the ring shader winds its new band, so the two line up.
 * `r` is four random numbers.
 */
const PLACE = /* glsl */ `
uniform float uAge,uWind,uSpread,uInner,uOuter,uMoon;uniform vec3 uFrom;
vec3 place(vec4 r){
  float z=r.y*2.-1.;float a=r.z*6.2831853;float s=sqrt(1.-z*z);
  vec3 dir=vec3(cos(a)*s,z,sin(a)*s);
  float lane=mix(uInner,uOuter,r.x);
  float settle=smoothstep(.2,3.2+2.*r.w,uAge);
  float reach=mix(length(uFrom.xz),lane,settle);
  float along=(fract(r.w*7.13)+fract(r.y*13.7)-1.)*uSpread*smoothstep(0.,1.6,uAge);
  float angle=atan(uFrom.z,uFrom.x)+uWind*pow(lane,-1.5)+along;
  float fling=.16+1.7*pow(fract(r.w*3.7),3.);
  float out_=uMoon*.85*pow(fract(r.x*17.3),.3333)+fling*(1.-exp(-uAge*2.4));
  return vec3(cos(angle)*reach,uFrom.y*(1.-settle)+dir.y*.012*settle,sin(angle)*reach)+dir*out_*(1.-settle);
}
/** The world's shadow, as on its moons. */
float shaded(vec3 p,vec3 centre,float radius){
  vec3 L=normalize(-centre);vec3 v=p-centre;float along=dot(v,L);
  return along<0.?smoothstep(.9,1.08,length(v-L*along)/radius):1.;
}
`;

export const CHUNK_VERTEX = /* glsl */ `
attribute vec4 aRand;attribute vec4 aShape;   // tumbling axis, random
uniform float uRadius;uniform vec3 uCenter;
varying vec3 vWorld;varying vec3 vLocal;varying float vTone;varying float vLit;
${PLACE}
mat3 turn(vec3 k,float a){float c=cos(a),s=sin(a),t=1.-c;
return mat3(t*k.x*k.x+c,t*k.x*k.y+s*k.z,t*k.x*k.z-s*k.y,t*k.x*k.y-s*k.z,t*k.y*k.y+c,t*k.y*k.z+s*k.x,t*k.x*k.z+s*k.y,t*k.y*k.z-s*k.x,t*k.z*k.z+c);}
void main(){
  float k=aShape.w*40.;
  // Ground down as they jostle, until only the ring is left.
  float left=smoothstep(12.5,4.+4.*fract(k*.77),uAge);
  float size=uMoon*(.05+.34*pow(aShape.w,5.))*left;
  vec3 p=position;
  p*=1.+.24*sin(p.x*2.7+k)+.20*sin(p.y*3.3+k*1.7)+.16*sin(p.z*4.1+k*2.3);
  p*=vec3(1.,.62+.3*fract(k*.37),.72+.28*fract(k*.71));
  vLocal=p;vTone=.7+.5*fract(k*.19);
  p=turn(normalize(aShape.xyz),k+uAge*(.6+2.6*fract(k*.53)))*p;
  vec4 at=vec4(place(aRand)+p*size,1.);
  vWorld=(modelMatrix*at).xyz;vLit=shaded(vWorld,uCenter,uRadius);
  gl_Position=projectionMatrix*modelViewMatrix*at;
}
`;
export const CHUNK_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vWorld;varying vec3 vLocal;varying float vTone;varying float vLit;
uniform vec3 uColor,uSun;uniform float uHeat;
void main(){
  vec3 face=normalize(cross(dFdx(vWorld),dFdy(vWorld)));
  if(dot(face,cameraPosition-vWorld)<0.)face=-face;
  vec3 col=uColor*uSun*vTone*(max(dot(face,normalize(-vWorld)),0.)*1.9*vLit+.03);
  // Freshly broken faces are still molten, and cool from the outside in.
  float molten=clamp(uHeat*1.7-length(vLocal)*.55+.12*sin(vLocal.x*9.+vLocal.y*7.),0.,1.);
  col+=mix(vec3(1.3,.15,.02),vec3(3.1,1.25,.32),molten)*molten*molten;
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const DEBRIS_VERTEX = /* glsl */ `
attribute vec4 aRand;
uniform float uRadius,uPixel,uHeat,uFade;uniform vec3 uCenter,uColor,uSun;
varying vec3 vColor;varying float vA;varying float vPuff;
${PLACE}
void main(){
  vec4 at=vec4(place(aRand),1.);
  vec4 w=modelMatrix*at,mv=modelViewMatrix*at;
  // One in twelve is a soft puff rather than a grain.
  float pick=fract(aRand.z*91.7);vPuff=step(.917,pick);
  float early=exp(-uAge*.9);
  vec3 cool=mix(uColor,vec3(1.,.95,.86),.22)*uSun*(.12+.88*shaded(w.xyz,uCenter,uRadius));
  float hot=clamp(uHeat*1.25-fract(aRand.y*37.1)*.55,0.,1.);
  vColor=mix(cool*.75,mix(vec3(1.25,.2,.03),vec3(1.9,.86,.26),hot),hot);
  float twinkle=.75+.25*sin(uAge*(3.+9.*pick)+aRand.x*60.);
  vA=mix(.5*twinkle,.045*early+.008,vPuff)*uFade*smoothstep(0.,.06,uAge);
  float grain=1.3+2.4*pow(fract(aRand.x*53.3),4.);
  gl_PointSize=uPixel*mix(max(1.2,grain*uRadius*20./max(-mv.z,.1)),uRadius*(120.+260.*uAge/(1.+uAge))/max(-mv.z,.1),vPuff);
  gl_Position=projectionMatrix*mv;
}
`;
export const DEBRIS_FRAGMENT = /* glsl */ `
precision highp float;varying vec3 vColor;varying float vA;varying float vPuff;
void main(){
  float r=length(gl_PointCoord*2.-1.);
  float a=mix(smoothstep(1.,.3,r),exp(-r*r*4.)*smoothstep(1.,.7,r),vPuff);
  gl_FragColor=vec4(vColor*a*vA,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** A burst of light, a thin streak across it and one expanding shell. */
export const FLASH_FRAGMENT = /* glsl */ `
precision highp float;varying vec2 vUv;uniform float uAge,uFlash;uniform vec3 uTint;
void main(){
  float r=length(vUv);
  float dying=smoothstep(.02,.5,uFlash);
  float core=(exp(-r*r*190.)*4.2+exp(-r*9.)*1.)*dying;
  float streak=exp(-abs(vUv.y)*70.)*exp(-abs(vUv.x)*4.2)*.9;
  float at=.88*(1.-exp(-uAge*2.1));
  // Soft and uneven, so it reads as a wave of light rather than a drawn circle.
  float a=atan(vUv.y,vUv.x);
  float uneven=.55+.25*sin(a*3.+1.3)+.2*sin(a*7.-uAge*2.);
  float shell=exp(-abs(r-at)*mix(60.,16.,at))*uneven*exp(-uAge*3.4)*smoothstep(0.,.1,uAge);
  vec3 c=mix(vec3(1.,.42,.12),vec3(1.,.9,.74),clamp(core,0.,1.)*uFlash)*(core+streak*dying)*uFlash+mix(uTint,vec3(1.,.8,.55),.5)*shell*.55;
  gl_FragColor=vec4(c*smoothstep(1.,.82,r),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** The line a moon can't cross and survive. */
export const BREAK_LINE_FRAGMENT = /* glsl */ `
precision highp float;varying vec2 vPos;uniform float uLine,uOpacity,uStrain,uTime,uDirect;
void main(){
  float r=length(vPos);float w=fwidth(r);
  float a=atan(vPos.y,vPos.x);
  float dash=smoothstep(.36,.31,abs(fract(a*9.5493+uTime*.12)-.5));
  float line=smoothstep(w*1.7,0.,abs(r-uLine))*mix(dash,1.,uStrain);
  float inside=step(r,uLine)*smoothstep(1.02,uLine,r);
  float glow=inside*inside*(.13+.5*uStrain*(.8+.2*sin(uTime*14.)))+exp(-abs(r-uLine)*22.)*(.10+.3*uStrain);
  vec3 c=mix(vec3(1.,.78,.42),vec3(1.7,.42,.12),uStrain);
  float alpha=(line*.9+glow)*uOpacity;
  if(alpha<.003)discard;
  gl_FragColor=vec4(c,mix(alpha,pow(min(alpha,1.),.72),uDirect));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
