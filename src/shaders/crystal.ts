import { FACES } from '../simulation/crystal';
import { NOISE, OUTPUT } from './noise';
import { OPENING } from './opening';
import { MOON_SHADOW } from './planet';

/** A cut gem. Light is bent on its way in, bounces off the far faces, and splits into colours on its way out. */
export const CRYSTAL_VERTEX = /* glsl */ `
attribute float aFace,aRim;
uniform float uLit[${FACES}];
varying vec3 vObj,vWorld,vEye,vStar,vNormalO;varying float vRim,vGlow;
void main(){
  vObj=position;vRim=aRim;vNormalO=normal;
  vGlow=uLit[int(aFace+.5)];
  vWorld=mat3(modelMatrix)*position;
  // Everything is worked out in the gem's own space, where its faces never move.
  mat3 into=inverse(mat3(modelMatrix));
  vEye=into*-(modelViewMatrix[3].xyz*mat3(viewMatrix));vStar=into*-modelMatrix[3].xyz;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
`;

export const CRYSTAL_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vObj,vWorld,vEye,vStar,vNormalO;varying float vRim,vGlow;
uniform vec4 uFaces[${FACES}];uniform float uLit[${FACES}];
uniform vec3 uColor,uSun,uCenter;uniform float uTime,uSeed,uEncode,uRadius;
${NOISE}
${MOON_SHADOW}${OPENING}
/** What can be seen in this direction: the star, which is smaller the sharper it is, a broad glow around it, and a little of the sky. */
vec3 sky(vec3 d,vec3 L,float sharp){
  float s=max(dot(d,L),0.);
  vec3 c=uSun*(pow(s,sharp)*9.+pow(s,9.)*1.15+pow(s,2.)*.20);
  c+=mix(vec3(.030,.034,.075),vec3(.075,.060,.125),.5+.5*d.y);
  c+=vec3(.16,.10,.24)*pow(max(dot(d,normalize(vec3(-.4,.75,.5))),0.),6.);
  c+=vec3(.05,.15,.20)*pow(max(dot(d,normalize(vec3(.6,-.5,-.6))),0.),5.);
  return c;
}
/** From inside: how far to the next face, and which way it looks. */
float reach(vec3 p,vec3 d,out vec3 n,out float lit){
  float t=1e3;n=d;lit=0.;
  for(int i=0;i<${FACES};i++){
    float k=dot(d,uFaces[i].xyz);
    if(k<=1e-4)continue;
    float at=(uFaces[i].w-dot(p,uFaces[i].xyz))/k;
    if(at<t&&at>1e-3){t=at;n=uFaces[i].xyz;lit=uLit[i];}
  }
  return t;
}
void main(){
  if(TAKEN_AWAY(vObj))discard;
  vec3 N=normalize(vNormalO);vec3 I=normalize(vObj-vEye);
  vec3 L=normalize(vStar-vObj);
  float shade=moonShadow(vWorld,normalize(-uCenter-vWorld));
  float facing=clamp(-dot(I,N),0.,1.);
  float fres=.05+.95*pow(1.-facing,4.);

  // In through this face, off the back, and off one more.
  vec3 n1,n2;float lit1,lit2;
  vec3 r=refract(I,N,1./1.62);
  float t1=reach(vObj,r,n1,lit1);
  vec3 p1=vObj+r*t1;
  vec3 b=reflect(r,n1);
  float t2=reach(p1-n1*2e-3,b,n2,lit2);
  vec3 p2=p1+b*t2;

  // Out again, each colour by its own way.
  vec3 inside=vec3(0.);
  for(int i=0;i<3;i++){
    float ior=1.44+.17*float(i);
    vec3 through=refract(r,-n1,ior);
    vec3 back=refract(b,-n2,ior);
    vec3 c=dot(through,through)>.1?sky(through,L,90.)*.55:sky(reflect(b,n2),L,90.)*.45;
    c+=dot(back,back)>.1?sky(back,L,90.)*.85:sky(reflect(b,n2),L,90.)*.6;
    if(i==0)inside.r=c.r;else if(i==1)inside.g=c.g;else inside.b=c.b;
  }
  vec3 tint=max(uColor,vec3(.03));
  // The further light travels inside, the more of the gem's colour it takes on.
  vec3 stain=pow(tint,vec3(.35+.85*(t1+t2*.6)));
  inside*=mix(stain,vec3(dot(stain,vec3(.33))),.12)*2.;

  // Milk caught in the stone, brighter where the star reaches it.
  vec3 mid=vObj+r*min(t1,1.1)*.42;
  // Drawn out into long, smooth wisps that fold over one another, so it never looks like weather.
  vec3 q=mid*vec3(1.15,.8,1.15)+uSeed*.17;
  vec3 fold=vec3(snoise(q+vec3(0.,uTime*.012,0.)),snoise(q+5.2),snoise(q-3.7));
  float wisp=1.-abs(snoise(q*1.25+fold*.85));
  float veil=.75*pow(wisp,5.)+.35*smoothstep(-.3,.9,fold.x);
  float toStar=smoothstep(-.95,.85,dot(normalize(mid+N*.35),L));
  vec3 body=mix(tint,vec3(1.),.22)*(veil*.30+.075)*toStar*toStar*uSun;

  // Every face catches the light at its own angle.
  float day=dot(N,L);
  vec3 c=inside*(1.-fres)+body*1.25;
  c+=tint*uSun*max(day,0.)*.20;
  // A whole face flashes from far off. To anybody standing on it, it is a mirror with a small sun in it.
  float here=smoothstep(1.1,.3,distance(vEye,vObj));
  vec3 mirrored=reflect(I,N);float gleam=max(dot(mirrored,L),0.);
  c+=sky(mirrored,L,mix(90.,2400.,here))*fres*1.1;
  c+=uSun*mix(pow(gleam,50.)*3.2,pow(gleam,2400.)*2.+pow(gleam,50.)*.10,here);
  c*=mix(.2,1.,shade);

  // The edges are polished, and shine a little of their own.
  float px=max(fwidth(vRim),1e-4);
  float edge=(1.-smoothstep(0.,max(.012,px*1.15),vRim))*min(1.,.05/px);
  c+=mix(tint,vec3(1.),.55)*uSun*edge*(.05+.42*smoothstep(-.2,.9,day)+.75*pow(max(day,0.),6.))*mix(.3,1.,shade);

  // Struck faces light up from within, and so does what can be seen of them through the stone.
  vec3 ring=mix(tint,vec3(1.,.97,.90),.38);
  c+=ring*(vGlow*(.62+.55*veil+1.3*edge)+(lit1*.75+lit2*.32)*(1.-fres)*(.6+.4*stain));
  gl_FragColor=vec4(c,1.);
  ${OUTPUT}
}
`;
