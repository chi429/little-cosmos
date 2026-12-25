/**
 * The sea of cloud on top of a giant, for whoever has gone down into it: hills and hollows of real thickness,
 * lit from one side, that whales can hide in, push up from below and break out of.
 */
import { GAS_LOOK, MOON_SHADOW, TURNING } from './planet';
import { OUTPUT, RING } from './noise';

/** A block of cloud to cut the sea from, one slice at a time. It repeats without a seam. */
export const BAKE_BILLOWS = /* glsl */ `
precision highp float;
varying vec2 vUv;uniform float uSlice;
vec3 h3(vec3 p,float n){p=mod(p,n)+n*.37;p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float grad(vec3 i,vec3 f,vec3 o,float n){vec3 g=normalize(h3(i+o,n)*2.-1.);return dot(g,f-o);}
float swirl(vec3 p,float n){
  p*=n;vec3 i=floor(p),f=fract(p);vec3 u=f*f*f*(f*(f*6.-15.)+10.);const vec2 e=vec2(0.,1.);
  return mix(mix(mix(grad(i,f,e.xxx,n),grad(i,f,e.yxx,n),u.x),mix(grad(i,f,e.xyx,n),grad(i,f,e.yyx,n),u.x),u.y),
    mix(mix(grad(i,f,e.xxy,n),grad(i,f,e.yxy,n),u.x),mix(grad(i,f,e.xyy,n),grad(i,f,e.yyy,n),u.x),u.y),u.z);
}
float puffs(vec3 p,float n){
  p*=n;vec3 i=floor(p),f=fract(p);float near_=1.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z);vec3 r=g+h3(i+g,n)-f;near_=min(near_,dot(r,r));}
  return 1.-sqrt(near_);
}
float heaps(vec3 p,float n){return puffs(p,n)*.60+puffs(p,n*2.)*.27+puffs(p,n*4.)*.13;}
void main(){
  vec3 p=vec3(vUv,uSlice);
  float broad=swirl(p,3.)+.5*swirl(p,6.)+.25*swirl(p,12.);
  gl_FragColor=vec4(clamp(.5+broad*.78,0.,1.),heaps(p,4.),heaps(p,8.),clamp(.5+swirl(p,2.)*1.1,0.,1.));
}
`;

/** How many of its singers a giant's clouds take notice of, and how many holes they can have been torn in at once. */
export const SINGERS = 3;
export const PLUMES = 2;
/** How many songs can be on their way through them. */
export const SONGS = 3;

/** Everything that says how thick the cloud is somewhere. Needs uTime. */
const DECK = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uBillows;uniform float uShow,uCeiling;uniform vec3 uFrom;
/** Where each singer is, in the giant's radii from its centre, and how large; which way it is going, and how brightly it shines. */
uniform vec4 uSinger[${SINGERS}],uHeading[${SINGERS}];
/** Where somebody has just broken through, and how many seconds ago. Below 0, nobody has. */
uniform vec4 uPlume[${PLUMES}];uniform float uPlumeSize[${PLUMES}];
const float DEEP=-.105;
/** How thick the cloud is from the top of a hill until nothing shows through, in the giant's radii. Depths into it are counted in these. */
const float THICK=.052;
vec3 drift(vec3 p){float a=uTime*.0022,c=cos(a),s=sin(a);return vec3(c*p.x+s*p.z,p.y+uTime*.0007,-s*p.x+c*p.z);}
/** How high the cloud stands here, before its billows are cut out of it. */
float tops(vec3 q,vec3 p){
  float h=mix(-.052,.058,smoothstep(.24,.80,textureLod(uBillows,q*2.1,.6).r*.66+textureLod(uBillows,q*.83+.37,1.).a*.34));
  // It heaves up over anybody just below, and draws back from anybody who has come up.
  for(int i=0;i<${SINGERS};i++){
    float s=uSinger[i].w;if(s<=0.)continue;
    vec3 e=p-uSinger[i].xyz;float up=length(uSinger[i].xyz)-1.,near_=dot(e,e)/(s*s);
    if(near_>14.)continue;
    h=max(h,mix(h,up+s*.42,exp(-near_/1.5)*smoothstep(-.075,-.030,up)*smoothstep(.010,-.014,up)));
    h=mix(h,min(h,up-s*.10),exp(-near_/3.4)*smoothstep(-.024,.004,up)*.92);
  }
  return h;
}
/** How deep inside a crown of cloud, thrown up round a hole, a place is; counted in the same way. */
float plume(vec3 p){
  float most=-99.;
  for(int i=0;i<${PLUMES};i++){
    float t=uPlume[i].w;if(t<0.)continue;
    float s=uPlumeSize[i];vec3 up=normalize(uPlume[i].xyz);
    float y=dot(p,up)-1.;vec3 flat_=p-up*dot(p,up);float r=length(flat_);
    float rise=s*(1.7*sin(min(t*.62,1.5708))-.34*max(t-.9,0.)),wide=s*(.42+.66*sqrt(t)),thick=s*(.30+.24*t);
    // Nothing of it is anywhere near here.
    float gap=max(r-wide-max(y,0.)*.55-thick*1.5,y-rise*1.6-thick*1.8);
    if(gap>0.){most=max(most,-gap/THICK-.12);continue;}
    // Some of it is flung higher than the rest, and rolls over on itself as it goes, in heaps of its own.
    float jet=textureLod(uBillows,flat_/max(r,1e-4)*.21+uPlume[i].xyz*3.,1.).g;
    vec4 roll=textureLod(uBillows,p*vec3(7.)-up*t*.16,1.);
    float d=length(vec2((r-wide-max(y,0.)*.55)/thick,max(y-rise*(.25+1.5*jet),0.)/(thick*1.2)));
    most=max(most,(1.-smoothstep(.1,1.,d+(1.-roll.g)*1.05-.38+(roll.r-.5)*.9))*(1.-smoothstep(1.4,3.4,t))*1.7-.12);
  }
  // It parts in front of whoever has thrown it up, or there would be nobody to be seen for all the cloud.
  if(most>-.12)for(int i=0;i<${SINGERS};i++){
    float s=uSinger[i].w,up=length(uSinger[i].xyz)-1.;if(s<=0.||up<-.012)continue;
    vec3 e=p-uSinger[i].xyz,to=normalize(uFrom-uSinger[i].xyz);
    e-=to*max(dot(e,to),0.);e-=uHeading[i].xyz*(dot(e,uHeading[i].xyz)+.35*s)*.42;
    most-=2.1*exp(-dot(e,e)/(s*s*.9))*smoothstep(-.012,.045,up);
  }
  return most;
}
/** How deep inside the cloud a place is. Below 0 it is in clear air, by at least that much. */
float rough(vec3 p){
  float d=(tops(drift(p),p)-length(p)+1.)/THICK;
  if(uPlume[0].w>=0.||uPlume[1].w>=0.)d=max(d,plume(p));
  return d;
}
/** The same with its billows: round heaps, and smaller ones on their shoulders, as many sizes of them as asked for. fold is 1 down in the creases between them. */
float billowed(vec3 p,float d,float far,int sizes,out float fold){
  vec3 q=drift(p);
  float a=1.-textureLod(uBillows,q*3.7+vec3(0.,uTime*.0012,0.),max(0.,log2(far*.7+.01))).g;
  fold=a;d-=a*a*2.1;
  if(sizes>1){float b=1.-textureLod(uBillows,q*11.3+vec3(uTime*.003,0.,0.),max(0.,log2(far*2.2+.01))).g;fold=a*.62+b*.5;d-=b*b*.85-.08;
    // Close by, those have smaller ones still. Further in than this, they could make no difference.
    if(sizes>2&&far<.70&&d>-.11&&d<.62){float c=1.-textureLod(uBillows,q*33.7-vec3(0.,uTime*.005,0.),max(0.,log2(far*6.5+.01))).g;float k=1.-smoothstep(.35,.70,far);fold+=(c-.5)*.26*k;d-=(c*c*.50-.11)*k;}
  }
  return d;
}
float grainOf(vec2 at){return fract(52.9829189*fract(dot(at,vec2(.06711056,.00583715))));}
/** Where a line of sight meets a ball round the giant's centre. */
vec2 meets(vec3 from,vec3 way,float r){float b=dot(from,way),c=dot(from,from)-r*r,d=b*b-c;if(d<0.)return vec2(1.,-1.);d=sqrt(d);return vec2(-b-d,-b+d);}
`;

/** How much of somebody in the clouds shows, at this place in the giant's own space and here in the picture: they fade away as they go deeper in. */
export const SEEN = /* glsl */ `
uniform sampler2D uSkin;uniform float uShow;uniform vec3 uFrom;
float seenThrough(vec3 at,vec4 clip){
  if(uShow<.01)return 1.;
  float far=length(at-uFrom);
  ivec2 size=textureSize(uSkin,0);vec2 q=(clip.xy/clip.w*.5+.5)*vec2(size)-.5,f=fract(q);
  // Worked out at the four points of the clouds around this one, and only then blended, or their edges would show as steps.
  vec4 c;
  for(int k=0;k<4;k++){
    // Each quarter of what the cloud hides has a depth of its own, and hides them softly from there on.
    vec4 deep=max(far-texelFetch(uSkin,clamp(ivec2(floor(q))+ivec2(k&1,k>>1),ivec2(0),size-1),0),0.);
    c[k]=dot(exp(-deep*44.),vec4(.25));
  }
  return mix(1.,mix(mix(c.x,c.y,f.x),mix(c.z,c.w,f.x),f.y),min(1.,uShow*2.));
}
`;

export const SEA_VERTEX = /* glsl */ `
varying vec2 vUv;
void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}
`;

export const SEA_FRAGMENT = /* glsl */ `
precision highp float;
layout(location=0) out vec4 oSea;
/** For anybody who is in the clouds: how far off they have hidden an eighth of what is behind them, and each quarter from there on. */
layout(location=1) out vec4 oSkin;
varying vec2 vUv;
uniform samplerCube uMap;uniform float uTime,uSeed,uRings,uRadius,uTemp,uDensity;
uniform vec3 uColor,uPole,uSun,uAir;
/** From the picture to the giant's own space, from there to the scene, and which way the sun is. */
uniform mat4 uUnproject;uniform mat3 uTurn,uScene;uniform vec3 uLight;uniform float uStep;uniform int uSteps,uShades;
/** Lightning a long way down: where, and how bright. */
uniform vec4 uFlash;uniform vec3 uGlow;
/** Songs: where each was sung, and how bright its ring is; then how far out that is by now, how wide, and whether somebody small was singing. */
uniform vec4 uSong[${SONGS}],uRipple[${SONGS}];
vec3 vWorld;
#define SKIN(m,d) textureLod(m,d,0.)
#define FRAY(m,d) 0.
${DECK}${RING}${MOON_SHADOW}${TURNING}${GAS_LOOK}
#define SUN (vec3(1.,.955,.88)*uSun)
float ringShade(vec3 L){
  if(uRings<.01)return 1.;
  float dn=dot(L,uPole);if(abs(dn)<1e-3)return 1.;
  float t=-dot(vWorld,uPole)/dn;if(t<0.)return 1.;
  return 1.-.70*uRings*ringDensity(length(vWorld+L*t)/uRadius,uSeed);
}
/** The shape of somebody seen from above: a long body, wide wings swept back, and a tail. Blurred by this much. */
float shape(vec3 e,vec3 way,vec3 up,float s,float blur){
  vec2 q=vec2(abs(dot(e,cross(up,way))),dot(e,way))/s;
  float body=1.-smoothstep(1.-blur,1.+blur,length(vec2(q.x/.34,(q.y+.10)/1.20)));
  float t=clamp((q.x-.1)/1.55,0.,1.);
  float wing=(1.-smoothstep(-blur*.35,blur*.35,abs(q.y-(.30-.08*t-.78*t*t*t))-(.46*pow(1.-t,.55)+.02)))*(1.-smoothstep(1.6,1.6+blur,q.x));
  float tail=1.-smoothstep(1.-blur,1.+blur,length(vec2(q.x/(.10+.36*smoothstep(-1.2,-1.75,q.y)),(q.y+1.70)/.62)));
  return max(body,max(wing,tail));
}
/** Its lights, seen through cloud: a row down either side of it, one at the end of each wing, and a string on each half of its tail. They glimmer from its head to its tail and back. */
float lanterns(vec3 e,vec3 way,vec3 up,float s,float blur){
  vec2 q=vec2(abs(dot(e,cross(up,way))),dot(e,way))/s;
  float n=clamp(floor(q.y*3.4+.5),-3.,2.),m=clamp(floor((q.y+1.75)*4.6+.5),-4.,0.);
  vec2 a=q-vec2(.29-.018*n*n,n/3.4),b=q-vec2(1.50,-.42),c=q-vec2(.34+.05*m,m/4.6-1.75);
  float k=1./(blur*blur);
  return (exp(-dot(a,a)*k*(1.+.10*n*n))+.8*exp(-dot(b,b)*k)+.7*exp(-dot(c,c)*k*1.6))*min(1.,.09/blur)*(.66+.34*sin(q.y*3.2+uTime*1.9));
}
void main(){
  vec4 far_=uUnproject*vec4(vUv*2.-1.,1.,1.);
  vec3 way=normalize(uTurn*(far_.xyz/far_.w));
  oSea=vec4(0.);oSkin=vec4(9.);
  vec2 out_=meets(uFrom,way,1.+uCeiling);
  float t=max(out_.x,0.),last=out_.y;
  if(out_.y<out_.x||last<=0.||uShow<.005)return;
  vec2 in_=meets(uFrom,way,1.+DEEP);
  if(in_.x>0.&&in_.y>in_.x)last=min(last,in_.x);
  float left=1.,sunny=0.,high=0.,mean=0.,seen=0.,folds=0.;vec3 lamps=vec3(0.);
  float was=t,before=0.;
  t+=uStep*(.2+grainOf(gl_FragCoord.xy));
  for(int i=0;i<uSteps;i++){
    if(t>last||left<.02)break;
    vec3 p=uFrom+way*t;
    float least=uStep*(1.+t*3.2),fold=1.;
    float d=rough(p);
    // The smallest would come out ragged in the longer steps of a phone, which only has them drawn on, further down.
    float dd=d>0.?billowed(p,d,t,uShades>2?3:2,fold):d;
    // Through clear air in strides, as long as nothing can be in the way.
    if(dd<=0.){before=dd;was=t;t+=max(d>0.?least:least*2.,-dd*THICK*(d>0.?.45:.55));continue;}
    // Only as much of the last stride counts as was inside.
    float run=(t-was)*(before<0.?dd/(dd-before):1.);
    float a=(1.-exp(-min(dd*5.,1.)*run*330.))*uShow;
    float shade=0.;
    for(int j=0;j<uShades;j++){
      float k=j==0?.008:j==1?.026:.062;
      vec3 l=p+uLight*k;float f,e=rough(l);
      if(e>0.)e=billowed(l,e,t+float(j)*.5,j==0?2:1,f);
      shade+=clamp(e*1.6,0.,1.)*(j==0?.012:j==1?.022:.040);
    }
    float share=left*a;
    sunny+=share*(.74*exp(-shade*88.)+.40*exp(-shade*20.));
    high+=share*(length(p)-1.);mean+=share*t;seen+=share;folds+=share*fold;
    for(int k=0;k<${SINGERS};k++){vec3 e=p-uSinger[k].xyz-uHeading[k].xyz*uSinger[k].w*.6;float s=uSinger[k].w;if(uHeading[k].w>.01){float n=dot(e,e)/(s*s);lamps+=uGlow*share*uHeading[k].w*(.56*exp(-n/.7)+.11*exp(-n/4.));}}
    vec3 f=p-uFlash.xyz;lamps+=vec3(.62,.74,1.)*share*uFlash.w*exp(-dot(f,f)*22.);
    left*=1.-a;
    oSkin=mix(oSkin,vec4(t),step(vec4(left),vec4(.875,.625,.375,.125))*step(8.,oSkin));
    before=dd;was=t;t+=least*(1.+dd);
  }
  // There is no seeing right through to the bottom, wherever they are thin.
  if(in_.x>0.&&in_.y>in_.x&&left>.02){
    float share=left*uShow,k=min(t,last);
    high+=share*DEEP;mean+=share*k;seen+=share;folds+=share*.7;left-=share;
    oSkin=mix(oSkin,vec4(k),step(.5,uShow)*step(8.,oSkin));
  }
  if(seen<.004)return;
  float at=mean/seen,over=high/seen,fold=clamp(folds/seen,0.,1.);vec3 p=uFrom+way*at;vec3 up=normalize(p);
  vWorld=uScene*p*uRadius;
  vec3 L=normalize(uScene*uLight);
  float light=sunny/seen,open_=smoothstep(-.075,.030,over);
  // What is too small for the steps through the cloud is drawn on the face of it: the last little creases, and the light between them.
  float crease=0.;
  if(at<1.1){
    vec3 q=drift(p),toward_=uLight*.0016;float near_=1.-smoothstep(.16,.42,at),blur=max(0.,log2(at*4.5+.01));
    // Some of it is smooth and some of it is all in heaps, as with any cloud.
    float k=(1.-smoothstep(.55,1.1,at))*(.30+.70*smoothstep(.36,.66,textureLod(uBillows,q*1.3+.21,0.).r));near_*=.35+.65*k;
    float a=textureLod(uBillows,q*23.,blur).g,b=textureLod(uBillows,q*61.,blur+1.4).g;
    float a2=textureLod(uBillows,(q+toward_)*23.,blur).g,b2=textureLod(uBillows,(q+toward_*.5)*61.,blur+1.4).g;
    crease=(a-.54)*.95*k+(b-.54)*.42*near_;
    light*=1.+clamp((a-a2)*2.2*k+(b-b2)*1.2*near_,-.4,.4);fold=clamp(fold-crease*.5,0.,1.);
  }
  float mu=clamp(-dot(up,way),0.,1.),band,heat;vec4 m;
  vec3 col=gasLook(up,uMap,mu,band,m,heat);
  // Deep between the hills, and in every crease, it is darker and richer, as in the folds of a curtain.
  float rich=.25+.75*open_*(1.-.55*smoothstep(.35,.95,fold));
  col=mix(col*col*1.1+col*.10,col,rich);
  float nl=dot(up,uLight);
  float day=smoothstep(-.14,.30,nl);
  vec3 low_=mix(vec3(1.35,.56,.26),vec3(1.),smoothstep(-.02,.52,nl));
  float under=0.,cast_=0.,lanterns_=0.;
  for(int i=0;i<${SINGERS};i++){
    float s=uSinger[i].w;if(s<=0.)continue;
    vec3 w=uSinger[i].xyz,a=normalize(w);float deep=over-(length(w)-1.);
    if(deep>0.){
      // As it would be seen from here, if the cloud in front of it were only mist.
      float k=meets(uFrom,way,length(w)).x;if(k<0.)continue;
      vec3 e=uFrom+way*k-w;float mist=max(k-at,0.);
      if(dot(e,e)>s*s*9.)continue;
      under=max(under,shape(e,uHeading[i].xyz,a,s,.14+mist*1.7)*exp(-mist*3.6));
      lanterns_+=lanterns(e,uHeading[i].xyz,a,s,.055+mist*.42)*exp(-mist*4.5);
    }
    else{float k=-deep/max(dot(uLight,a),.16);cast_=max(cast_,shape(p+uLight*k-w,uHeading[i].xyz,a,s,.18+k*2.2)*(.85-.5*smoothstep(0.,.3,k)));}
  }
  float shadow=ringShade(L)*moonShadow(vWorld,L)*(1.-cast_*.8);
  float toward=max(dot(way,uLight),0.);
  vec3 lit=col*SUN*low_*light*day*shadow*(1.25+1.6*pow(toward,8.));
  // What the sun can't reach is lit by the rest of the sky, which is rosier.
  lit+=mix(col,vec3(.62,.44,.60),.35)*mix(uAir,vec3(.86,.62,.98),.60)*(.08+.34*open_*(1.-.6*fold))*(.035+day)*mix(.72,1.,shadow);
  // By night there are still the stars.
  lit+=mix(col,vec3(.42,.50,.95),.55)*vec3(.20,.26,.50)*(.05+.28*open_*(1.-.45*fold))*(1.-day)*.42;
  // However bright the sun, white cloud keeps its shape.
  float most=max(lit.r,max(lit.g,lit.b));lit/=1.+.26*most*most;
  lit*=1.+clamp(crease,-.42,.30);
  lit*=mix(vec3(1.),vec3(.34,.24,.36),under);
  vec3 ember=mix(vec3(.30,.016,.005),vec3(1.7,.34,.05),smoothstep(.9,.1,open_));
  lit+=ember*heat*(1.-open_*.86)*(.9+.5*(1.-day));
  // A song goes through them as light does through a curtain: brightest in the folds, and with a fainter ring after the first.
  float theirs=0.,ours=0.;
  for(int i=0;i<${SONGS};i++){
    if(uSong[i].w<.004)continue;
    float e=(acos(clamp(dot(up,uSong[i].xyz),-1.,1.))-uRipple[i].x)/uRipple[i].y;
    float ring=e>0.?exp(-e*e*5.):exp(-e*e*.8);
    ring+=.36*exp(-pow(e+3.4,2.)*1.2)*step(.03,uRipple[i].x)+.035*smoothstep(0.,-2.,e)*smoothstep(-9.,-2.,e);
    if(uRipple[i].z>.5)ours+=ring*uSong[i].w;else theirs+=ring*uSong[i].w;
  }
  float curtain=.22+1.25*smoothstep(.15,.95,fold);
  lamps+=uGlow*seen*(theirs*curtain+min(lanterns_,1.)*2.2);
  float gain=1.1+1.5*(1.-day);
  lit+=lamps/seen*gain*(.35+.65*col/max(max(col.r,max(col.g,col.b)),.05));
  // The player's own is as cool as theirs are warm, whatever colour the clouds are.
  lit=mix(lit,vec3(.16,.92,1.05)*(.55+.45*day),min(1.,ours*curtain*.62))+vec3(.10,.55,.66)*ours*curtain*gain*.30;
  // The further away, the more of the sky's own light there is in between.
  float haze=1.-exp(-pow(at*1.55,2.1));
  vec3 sky=uAir*uDensity*.46*mix(vec3(1.35,.62,.42),vec3(1.),smoothstep(-.25,.45,nl))*smoothstep(-.35,.55,nl);
  sky+=vec3(1.5,.52,.17)*pow(toward,5.)*.42*exp(-pow((nl-.03)/.24,2.));
  lit=mix(lit,sky+lit*.22,haze*.78);
  oSea=vec4(lit,1.)*(1.-left);
}
`;

/** Lays the finished clouds over the picture. */
export const SEA_SHEET = /* glsl */ `
precision highp float;
varying vec2 vUv;uniform sampler2D uSea;uniform float uEncode;uniform vec2 uGrain;
void main(){
  // Between its own points, so that no grain is left.
  vec4 c=(texture2D(uSea,vUv+uGrain)+texture2D(uSea,vUv-uGrain)+texture2D(uSea,vUv+uGrain*vec2(1.,-1.))+texture2D(uSea,vUv-uGrain*vec2(1.,-1.)))*.25;
  // That softens it, so what stands out from its surroundings is made to stand out a little more. Never past what is really there, or edges would have halos.
  vec2 wide=uGrain*3.2;
  vec4 n=texture2D(uSea,vUv+vec2(0.,wide.y)),s=texture2D(uSea,vUv-vec2(0.,wide.y)),e=texture2D(uSea,vUv+vec2(wide.x,0.)),w=texture2D(uSea,vUv-vec2(wide.x,0.));
  c=clamp(c+(c-(n+s+e+w)*.25)*.75,min(c,min(min(n,s),min(e,w))),max(c,max(max(n,s),max(e,w))));
  if(c.a<.002)discard;
  gl_FragColor=vec4(c.rgb/c.a,1.);
  ${OUTPUT}
  gl_FragColor=vec4(gl_FragColor.rgb*c.a,c.a);
}
`;
