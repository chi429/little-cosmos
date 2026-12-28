/**
 * The glowing gas round a black hole by itself. What it has pulled in is gas by now, and so close that its
 * light is bent right over the top and round underneath. Nothing drawn flat and looked at afterwards can show
 * that, so its light is followed instead: ray by ray, step by step, bending as light does there.
 */

/** How far round the inside goes before a set of streaks is wound too tight to keep. */
export const GAS_WOUND = 11;
/** How many steps a ray of light is followed for. */
const STEPS = 96;

export const GAS = /* glsl */ `
uniform vec4 uPlane;  // the flat of the orbits, as we see it
uniform vec3 uAcross; // one way along it

// Everything about a black hole goes by one length: how far out from its middle nothing comes back.
// Light that passes within 2.6 of those is caught as well, so that is how wide the dark middle looks.
const float DARK=2.598;

float speck(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float lumps(vec3 p){
  vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  vec2 e=vec2(1.,0.);
  return mix(mix(mix(speck(i),speck(i+e.xyy),f.x),mix(speck(i+e.yxy),speck(i+e.xxy),f.x),f.y),
             mix(mix(speck(i+e.yyx),speck(i+e.xyx),f.x),mix(speck(i+e.yxx),speck(i+e.xxx),f.x),f.y),f.z);
}
/** Gas further in goes round faster, so whatever gathers in it is soon drawn out into long, thin streaks. */
float drawnOut(const in vec2 on,const in float out_,const in float turned,const in float seed,const in float fine){
  float a=turned*pow(out_,-1.5);
  float c=cos(a),s=sin(a);
  vec2 was=vec2(on.x*c+on.y*s,on.y*c-on.x*s);
  float n=.5*lumps(vec3(was*1.3,out_*4.6+seed))+.5*lumps(vec3(was*2.9+5.,out_*12.5-seed));
  // The thinnest streaks only from close enough to tell them apart.
  return mix(n,lumps(vec3(was*5.3-3.,out_*27.+seed*1.7)),.3*fine);
}
/** What gas glows like: deep red where it is coolest, then orange and gold, and nearly white where it is hottest. */
vec3 glowOf(const in float t){
  vec3 c=mix(vec3(.5,.05,.008),vec3(.95,.19,.025),smoothstep(.15,.38,t));
  c=mix(c,vec3(1.,.4,.07),smoothstep(.34,.56,t));
  c=mix(c,vec3(1.,.64,.22),smoothstep(.52,.76,t));
  return mix(c,vec3(1.,.88,.68),smoothstep(.74,1.,t));
}
/**
 * The gas where a line of sight goes through it: its light, and how much it hides of what is beyond.
 * x is where, from the black hole; v is the way the line of sight is heading there.
 * gas is its outer edge, how much of it there is, and how far round it has gone.
 */
vec4 gasAt(const in vec3 x,const in float r,const in vec3 v,const in vec3 gas,const in float rout,const in float px){
  // Nothing can keep going round closer in than this: from there it drops straight in, and is soon gone.
  float edge=smoothstep(1.7,2.6,r);
  float rin=max(2.2,rout*.16);
  float across=clamp((r-rin)/(rout-rin),0.,1.);
  edge*=1.-smoothstep(.45,1.,across);
  if(edge<=0.)return vec4(0.);
  float out_=max(r/rin,1.);
  vec3 n=uPlane.xyz;
  vec3 side=cross(uAcross,n);
  vec2 on=vec2(dot(x,uAcross),dot(x,side))/r;
  // It goes round at a good part of the speed of light. So the side coming towards us looks brighter and
  // whiter, and the side going away dimmer and redder.
  vec3 going=on.x*side-on.y*uAcross;
  float speed=.55*pow(out_,-.5);
  float shift=sqrt(1.-speed*speed)/(1.+speed*dot(going,v));
  // Two sets of streaks take turns: each fades away before it is wound too tight, and comes back undone.
  float lap=gas.z/${GAS_WOUND.toFixed(1)};
  float one=fract(lap),two=fract(lap+.5);
  float w1=1.-abs(one*2.-1.),w2=1.-w1;
  float fine=1.-smoothstep(.3,.7,px/rin*27.);
  float n1=drawnOut(on,out_,(one-.5)*${GAS_WOUND.toFixed(1)},floor(lap)*7.3,fine);
  float n2=drawnOut(on,out_,(two-.5)*${GAS_WOUND.toFixed(1)},floor(lap+.5)*7.3+3.,fine);
  float streak=.5+((n1-.5)*w1+(n2-.5)*w2)/sqrt(w1*w1+w2*w2);
  float lanes=mix(lumps(vec3(out_*9.,3.3,7.7)),lumps(vec3(out_*23.,1.1,4.2)),.4*fine);
  float thick=mix(.3,1.,smoothstep(.28,.72,streak))*(.7+.6*lanes);
  // Close in there is so much of it that nothing shows through. Further out it thins away.
  float a=edge*mix(.92,.05,smoothstep(.04,.6,across))*min(thick*1.1,1.);
  // Looking along it, there is more of it in the way.
  a=1.-pow(1.-a,min(1./max(abs(dot(v,n)),.05),5.));
  a*=min(1.,gas.y*3.);
  // The closer in, the faster it goes and the harder it rubs against itself: so the hotter, and the brighter.
  float t=pow(out_,-.75);
  vec3 c=glowOf(clamp(t*pow(shift,.3),0.,1.))*(.35+3.4*t*t*t)*pow(shift,1.7)*(.5+.9*thick)*(.45+.55*gas.y);
  return vec4(c*a,a);
}
/**
 * One line of sight, followed past the black hole step by step, bending as light does there.
 * It may go through the gas more than once: on the near side, and again behind or underneath.
 * Light that has been right round the back makes a ring far too thin to draw this way, so that one is painted on.
 * Everything here is measured from the black hole, in the one length it goes by.
 * p is where we are and v the way we look; miss is how close the line would pass, were it straight.
 */
vec4 follow(in vec3 p,in vec3 v,const in float miss,const in vec3 gas,const in float rs,const in float zAt,const in float zSeen,const in float px){
  float rout=gas.x/rs;
  float reach=rout*1.04;
  if(miss>=reach)return vec4(0.);
  if(dot(p,p)>reach*reach){
    float along=-dot(p,v);
    if(along<=0.)return vec4(0.);
    p+=v*(along-sqrt(reach*reach-miss*miss));
  }
  float turn=1.5*miss*miss;
  float r2=dot(p,p);
  vec3 pull=-turn*p/(r2*r2*sqrt(r2));
  vec4 sum=vec4(0.);
  float bent=0.;
  for(int k=0;k<${STEPS};k++){
    // Gone in, gone on its way, or gone right round the back.
    if(r2<1.||bent>3.1||(r2>reach*reach*1.02&&dot(p,v)>0.))break;
    float r=sqrt(r2);
    // Small steps close in, where the path curls. Long ones far out, where it is all but straight.
    float dt=r*(.1+.22*smoothstep(8.,40.,r));
    vec3 q=p+v*dt+pull*(.5*dt*dt);
    r2=dot(q,q);
    vec3 next=-turn*q/(r2*r2*sqrt(r2));
    vec3 mean=(pull+next)*.5;
    bent+=length(cross(v,mean))/dot(v,v)*dt;
    v+=mean*dt;
    pull=next;
    float before_=dot(p,uPlane.xyz),after_=dot(q,uPlane.xyz);
    if(before_*after_<0.){
      vec3 x=mix(p,q,before_/(before_-after_));
      float rc=length(x);
      // Not where something nearer is drawn in front of it.
      if(rc>1.7&&rc<rout&&zAt-x.z*rs<zSeen){
        sum+=(1.-sum.a)*gasAt(x,rc,normalize(v),gas,rout,px)*(1.-smoothstep(2.2,3.1,bent));
        if(sum.a>.985)break;
      }
    }
    p=q;
  }
  return sum;
}
`;
