import { NOISE } from './noise';

/**
 * Something burning its way across the sky. Each strip runs from a head (x = 0) back along the way it came (x = 1).
 * Strip 0 is the stone itself, 1 to 5 are bits that break off it, and 6 is the trail that hangs there after it has gone.
 */
export const STREAK_VERTEX = /* glsl */ `
uniform vec3 uFrom,uTo;uniform float uGone,uAge,uSeconds,uMin;
varying float vT,vS,vWhich,vOld;
float luck(float n){return fract(sin(n*91.7+3.1)*43758.5);}
void main(){
  float k=position.z;vT=position.x;vS=position.y;vWhich=k;vOld=0.;
  vec3 way=uTo-uFrom;vec3 dir=normalize(way);
  vec3 a=normalize(cross(dir,vec3(.31,.93,.19)));vec3 b=cross(dir,a);
  float at,wide;vec3 off=vec3(0.);
  if(k>5.5){
    at=uGone*(1.-vT);
    // Seconds since it went by here.
    vOld=max(0.,uAge-pow(max(at,1e-5),.8)*uSeconds);
    wide=.0035+.012*min(1.,vOld*.35);
    off=(a*sin(at*37.)+b*cos(at*29.))*.006*vOld*(1.-at);
  }else{
    float broke=k<2.5?.47:.73;
    float since=k<.5?0.:max(0.,uGone-broke);
    float head=uGone-since*(.10+.30*luck(k));
    at=max(0.,head-(k<.5?.30:.12)*vT*smoothstep(0.,.25,uGone));
    float turn_=luck(k+9.)*6.283;
    off=k<.5?vec3(0.):(a*cos(turn_)+b*sin(turn_))*max(0.,at-broke)*(.05+.09*luck(k+4.));
    wide=(k<.5?.0115:.0045)*pow(max(1.-vT,0.),.55)*smoothstep(0.,.035,vT+.004);
    if(k>.5&&since<=0.)wide=0.;
  }
  vec4 w=modelMatrix*vec4(uFrom+way*at+off,1.);
  vec3 along=normalize(mat3(modelMatrix)*way);vec3 to=cameraPosition-w.xyz;
  vec3 side=normalize(cross(along,to));float size=length(modelMatrix[0].xyz);
  w.xyz+=side*vS*max(wide*size,wide>0.?uMin*length(to):0.);
  gl_Position=projectionMatrix*viewMatrix*w;
}
`;
export const STREAK_FRAGMENT = /* glsl */ `
precision highp float;varying float vT,vS,vWhich,vOld;uniform float uAge,uShine,uDirect;
${NOISE}
void main(){
  vec3 c;
  if(vWhich>5.5){
    float body=exp(-vS*vS*3.2)*smoothstep(1.,.7,abs(vS));
    float torn=.65+.35*snoise(vec3(vT*26.,vS*1.4,uAge*.25));
    c=mix(vec3(1.,.62,.30),vec3(.36,.40,.50),smoothstep(0.,1.3,vOld))*body*torn*(.34*exp(-vOld*1.9)+.06*exp(-vOld*.42))*smoothstep(1.,.86,vT);
  }else{
    float core=exp(-vS*vS*9.),halo=exp(-vS*vS*2.4)*smoothstep(1.,.7,abs(vS));
    float flick=.86+.14*snoise(vec3(vT*18.-uAge*22.,vS,uAge*3.));
    // White hot in front, and then gold and red as it cools. Around the head there is a little green, which is the nickel in it.
    vec3 hot=mix(vec3(1.,.97,.88),mix(vec3(1.,.66,.24),vec3(.85,.20,.05),smoothstep(.25,.9,vT)),smoothstep(.02,.32,vT));
    c=(hot*(core*2.6+halo*.55)+vec3(.10,.55,.34)*halo*exp(-vT*9.)*.5)*pow(max(1.-vT,0.),1.7)*flick*uShine*(vWhich<.5?1.:.6);
  }
  gl_FragColor=vec4(c*mix(1.,.8,uDirect),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Light round something: the head of it on the way down, and then the blow beyond the horizon and the glow that stays there. Always faces the camera. */
export const GLARE_FRAGMENT = /* glsl */ `
precision highp float;varying vec2 vUv;uniform float uHead,uFlash,uGlow,uSince,uTime,uDirect;
${NOISE}
void main(){
  float r=length(vUv);if(r>1.)discard;
  float edge=smoothstep(1.,.25,r);
  vec3 c=vec3(0.);
  if(uHead>.001)c+=(vec3(1.,.90,.72)*exp(-r*26.)*2.2+vec3(1.,.62,.28)*exp(-r*7.)*.32)*uHead;
  if(uFlash>.001){
    // A dome of light going up, whiter in the middle, with a paler edge running out ahead of it.
    c+=(vec3(1.,.95,.84)*exp(-r*7.5)*2.4+vec3(1.,.64,.32)*exp(-r*2.9)*.75)*uFlash;
    float rim=.16+.62*(1.-exp(-uSince*1.3));
    c+=vec3(1.,.74,.48)*exp(-pow((r-rim)/.045,2.))*.15*uFlash;
  }
  if(uGlow>.001){
    float smoke=.62+.38*fbm(vec3(vUv*vec2(2.6,1.5)-vec2(0.,uTime*.09),uTime*.05),3);
    float tall=length(vUv*vec2(1.15,.80));
    c+=mix(vec3(1.,.27,.05),vec3(1.,.52,.16),exp(-r*9.))*exp(-sqrt(tall*tall+.004)*5.2)*smoke*uGlow*1.05;
  }
  gl_FragColor=vec4(c*edge*mix(1.,.8,uDirect),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** What the blow throws up: every grain goes up and comes down again on a path of its own, as it does with hardly any air to stop it. */
export const SPRAY_VERTEX = /* glsl */ `
/** Which way it sets off, how far it gets, how steeply, and a number of its own. */
attribute vec4 aThrow;
uniform vec3 uAt,uColor;uniform float uSince,uGlow,uTall,uSoft;
varying vec3 vLight;varying float vPuff;
void main(){
  float puff=step(.90,aThrow.w);vPuff=puff;
  // How long it is in the air goes with how hard it was thrown.
  float far=mix(.02,.60,aThrow.y*aThrow.y),air=2.+sqrt(far)*15.,t=uSince/air;
  if(t<=0.||t>=1.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}
  float high=far*mix(.55,1.15,aThrow.z)*4.*t*(1.-t)*mix(1.,.55,puff);
  vec3 X=normalize(cross(vec3(.31,.93,.19),uAt)),Z=cross(X,uAt);
  vec3 way=X*cos(aThrow.x)+Z*sin(aThrow.x);float s=far*t*mix(1.,.5,puff);
  vec3 d=uAt*cos(s)+way*sin(s);
  vec4 mv=modelViewMatrix*vec4(d*(1.+high),1.);
  gl_Position=projectionMatrix*mv;
  float size=length(modelMatrix[0].xyz)*mix(.0009+.0022*pow(fract(aThrow.w*17.),3.),.060+.100*t,puff);
  gl_PointSize=clamp(size*uTall/max(-mv.z,1e-4),1.,mix(9.,220.,puff)*uSoft);
  // Hot to begin with, and after that lit by the glow from below, and hardly at all by the stars.
  float hot=exp(-uSince*mix(1.25,.65,fract(aThrow.w*31.)))*(1.-puff*.8);
  float from=length(d*(1.+high)-uAt);
  vLight=mix(vec3(1.,.30,.06),vec3(1.,.80,.46),hot)*hot*2.
    +uColor*(vec3(1.,.42,.14)*uGlow*1.5*exp(-from*8.)+vec3(.030,.036,.052));
  vLight*=mix(1.,.085,puff)*smoothstep(1.,.80,t)*smoothstep(0.,.02,t);
}
`;
export const SPRAY_FRAGMENT = /* glsl */ `
precision highp float;varying vec3 vLight;varying float vPuff;uniform float uDirect;
void main(){
  float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;
  float soft=mix(smoothstep(1.,.3,r),pow(max(1.-r,0.),1.6),vPuff);
  gl_FragColor=vec4(vLight*soft*mix(1.,.8,uDirect),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
