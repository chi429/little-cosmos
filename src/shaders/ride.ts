import { LAYERS } from '../simulation/insides';
import { NOISE, OUTPUT } from './noise';

/** How far the ship goes in a second at full speed, in widths of the way it makes for itself. */
export const PACE = 1.7;

export const RIDE_VERTEX = /* glsl */ `
varying vec2 vUv;
void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}
`;

/**
 * What there is outside the ship. It melts a way for itself through whatever is solid, just wide enough to see it by, and
 * swims through whatever is not. Only the layer it is in, the one above and the one below are ever near enough to see.
 */
export const RIDE_FRAGMENT = /* glsl */ `
precision highp float;precision highp sampler3D;
varying vec2 vUv;
uniform sampler3D uBillows;uniform float uTime,uSeed,uAt,uEnd,uDay,uFurnace,uMethane,uLamp,uSteps,uFine;
uniform vec3 uColor,uSun;uniform vec4 uDye;
/** The layers above, here and below: what they are, whether they are fluid, how hot they look where they begin and end; and where each begins. */
uniform float uKind[3],uWet[3],uWarm[6],uEdge[4];
uniform mat4 uUnproject;uniform mat3 uTurn;
${NOISE}
${LAYERS.map((id, i) => `#define ${id.replace('-', '_').toUpperCase()}_ ${i}`).join('\n')}
#define FAR 20.
vec4 cloud_(vec3 p,float lod){return textureLod(uBillows,p,lod);}
/** The colour of something so hot that it shines by itself, from barely red to nearly white. */
vec3 hot(float t){t=max(t,0.);return vec3(1.55*pow(t,1.35),1.12*pow(t,2.7),.78*pow(t,5.2));}
/** Broken into pieces: a number for each, how far it is to the edge of this one, and another number. */
vec3 grains(vec3 p){
  // They never stray far from the middle of their places, so only the eight nearest can matter.
  vec3 i=floor(p-.5),f=p-i-.5;float a=9.,b=9.,id=0.;
  for(int n=0;n<8;n++){
    vec3 g=vec3(n&1,(n>>1)&1,n>>2);vec3 h=hash33(i+g+7.),to=g+(h-.5)*.78-f;float d=dot(to,to);
    if(d<a){b=a;a=d;id=h.x*.6+h.y*.4;}else if(d<b)b=d;
  }
  return vec3(id,sqrt(b)-sqrt(a),fract(id*17.31));
}
float wobble(vec3 p){return (cloud_(vec3(p.x*.045,uSeed*.13,p.z*.045),0.).r-.5)*1.5+(cloud_(vec3(p.x*.17,.4,p.z*.17),0.).g-.5)*.35;}
/** How high this is, on a scale where the layers lie flat. Away from where they meet, nobody could tell. */
float level(vec3 p){float near_=min(abs(p.y-uEdge[1]),abs(p.y-uEdge[2]));return near_>2.2?p.y:p.y+wobble(p)*smoothstep(2.2,1.3,near_);}
int zone_(float y){return y>uEdge[1]?0:y>uEdge[2]?1:2;}
bool gem_(int k){return k==HEART_||k==COLD_IRON_||k==HOT_ICE_||k==BLACK_ICE_||k==GEM_;}
bool icy(int k){return k==SHELL_||k==HARD_ICE_||k==FROST_;}
/** Flat faces, leaning every way. */
float facets(vec3 p){
  float a=abs(fract(dot(p,vec3(.31,.17,.23)))-.5),b=abs(fract(dot(p,vec3(-.27,.21,.19))+.3)-.5),c=abs(fract(dot(p,vec3(.12,-.33,.29))+.7)-.5),d=abs(fract(dot(p,vec3(.41,.37,-.35))+.1)-.5);
  return max(max(a,b),max(c,d*.9))*1.5+(a+c)*.35;
}
/** The crossing bands that anybody can see in a cut iron meteorite: how bright this one is, and how near its edge. They only grow where iron cools very slowly. */
vec2 bands(vec3 p,float many){
  vec2 got=vec2(.35,1.);
  for(int i=0;i<4;i++){
    vec3 a=(i==0?vec3(1.,1.,1.):i==1?vec3(-1.,1.,1.):i==2?vec3(1.,-1.,1.):vec3(1.,1.,-1.))*.577,b=normalize(cross(a,vec3(.21,.93,.31)));
    float x=dot(p,a)*many,id=floor(x),h=fract(sin(id*12.9898+float(i)*78.2)*43758.5),y=dot(p,b)*many*.16+h*7.;
    vec3 g=hash33(vec3(id,floor(y),float(i)*3.));float wide=.30+.62*g.y,at=fract(x);
    if(g.x>.46&&at<wide)got=vec2(.18+.21*float(i)+.16*g.z,min(min(at,wide-at)*2.2,min(fract(y),1.-fract(y))*6.));
  }
  return got;
}
/** How far the walls lean in. */
float relief(int k,vec3 p,float t){
  // Whatever is smooth or shiny shows every step in a texture, so it is worked out instead.
  if(k==HEART_||k==COLD_IRON_)return (facets(p*.30)-.86)*2.1+(facets(p*.93+3.)-.86)*.42;
  if(gem_(k))return (facets(p*.40)-.86)*1.9;
  if(icy(k))return snoise(p*vec3(.24,.30,.24)+uSeed)*.62+abs(snoise(p*vec3(.60,.80,.60)-uSeed))*.24;
  if(k==SHELLS_)return snoise(p*.26+uSeed)*.50+snoise(p*.7)*.08;
  float lod=min(t*.16,2.);float a=cloud_(p*.082+uSeed*.21,lod).r-.5;
  float g=cloud_(p*.17+.3,lod).g-.5;
  return a*2.3+g*.95+(t<8.?(cloud_(p*.53,0.).g-.5)*.24:0.)+(k==CRUST_?.10*abs(fract(p.y*.8+a*1.2)-.5):0.);
}
/** How far the walls can lean in at most. While they are further off than that, there is no need to know their shape. */
#define LEAN 1.45
/** How far it is to anything solid, for a place that high. */
float solid(vec3 p,float y,float t){
  float r=length(p.xz),d=99.;
  for(int i=0;i<3;i++){
    if(uWet[i]>.5||uKind[i]<-.5)continue;
    float off=max(max(y-uEdge[i],uEdge[i+1]-y),0.);
    if(off>min(d,6.)){d=min(d,off);continue;}
    float in_=2.7-r;
    if(in_<LEAN+.25&&off<3.)in_-=relief(int(uKind[i]+.5),p,t);else in_-=LEAN;
    // Where it comes out into something wider, its lip is worn away.
    d=min(d,off>0.?length(vec2(off,max(in_,0.))):in_);
  }
  // Right in the middle there is room to float.
  float to=length(p-vec3(0.,uEnd,0.));
  return to>8.4?d:max(d,5.6-(facets(p*.30)-.86)*2.3-(facets(p*.93+3.)-.86)*.42-to);
}
vec3 sky(vec3 w){
  float up=max(w.y,0.);vec3 c=mix(vec3(.62,.78,.92),vec3(.14,.34,.72),pow(up,.55))*uSun;
  c=mix(c,vec3(.95,.80,.58)*uSun,uFurnace*.4);
  return (c+uSun*3.*pow(max(dot(w,normalize(vec3(.35,.9,.2))),0.),260.))*uDay+vec3(.003,.005,.012);
}
/** Something fluid: how thick it is here, and what it gives off. */
vec4 brew(int k,vec3 p,vec3 w,float t,float warm){
  float slow=uTime*.012,lod=log2(1.+t*.35);
  vec3 q=p*.055;vec4 a=cloud_(q+vec3(slow*.6,slow,0.),lod);
  vec3 bend=(a.rga-.5)*.55;vec4 b=cloud_(p*.13+bend+vec3(0.,-slow*1.7,slow),lod);
  vec4 c=k==METAL_?b:cloud_(p*.34+bend*1.8+vec3(slow*2.,0.,-slow*2.3),lod+.4);
  float below=max(-p.y,0.);
  if(k==SEA_||k==DARK_SEA_){
    float fall=k==SEA_?exp(-below*.17)*uDay:0.;
    float ray=k==SEA_?pow(cloud_(vec3(p.x+p.y*.35,p.z,uTime*.12)*vec3(.11,.11,.05),1.4).g,3.)*2.4:0.;
    vec3 col=mix(vec3(.03,.30,.40),uDye.rgb*.62,uDye.w)*fall*(.45+ray)+mix(vec3(.010,.055,.085),uDye.rgb*.12,uDye.w)*(.55+.9*b.r)*(.35+.65*exp(-t*.10));
    return vec4(col+vec3(.10,.13,.12)*uLamp*exp(-t*.55)*(.5+b.g),.16);
  }
  if(k==IRON_){
    // Great slow rolls of it, bright where they rise and dull where they sink.
    float roll=(a.r-.5)*1.2+(b.r-.5)*.8+(c.g-.5)*.4;
    // Where it has been away from the heat for longest it has a dull skin, torn into threads by the stirring.
    vec4 e=cloud_(p*.62+bend*3.+vec3(slow*3.,-slow*2.,0.),lod+.5);
    float thread=pow(1.-abs(b.a+.25*(c.r-.5)-.5)*2.,6.),skin=smoothstep(.46,.70,c.g*.55+b.g*.35+e.g*.25-roll*.35);
    float heat=max(warm+.02+roll*.55+thread*.16+(e.g-.5)*.10-skin*.26,.12);
    return vec4(vec3(1.95*pow(heat,1.3),1.85*pow(heat,2.7),1.0*pow(heat,5.)),(.02+2.6*smoothstep(.49,.62,b.r+.45*(c.g-.5)+.1*skin))*smoothstep(.3,3.4,t));
  }
  vec3 tint=max(uColor,vec3(.04)),haze=mix(tint,mix(vec3(.95,.78,.55),vec3(.40,.76,.92),uMethane),.35);
  float light=uDay*exp(-below*.13),puff=b.g*.65+c.g*.45;
  float room=smoothstep(.2,2.6,t);
  if(k==CLOUD_||k==GAS_||k==HELIUM_){
    // Heaps of cloud with clear air between them. Further down it is squeezed thicker, until nobody could say where the gas ends and the liquid begins.
    float thin=k==CLOUD_?0.:k==GAS_?clamp((uEdge[1]-p.y)/max(uEdge[1]-uEdge[2],1.),0.,1.):1.;
    float heap=b.g*.62+c.g*.30+(a.r-.5)*.75+.10*cloud_(p*.8+bend,lod+.6).g;
    float thick=smoothstep(.50,.66,heap);
    float above_=cloud_((p+vec3(.6,1.7,.4))*.13+bend+vec3(0.,-slow*1.7,slow),lod).g,lit=clamp(.5+(b.g-above_)*2.2+(c.g-.5)*.7,0.,1.3);
    vec3 sunny=mix(haze*vec3(.42,.36,.38),mix(haze,vec3(1.),.30)*1.05,lit)*light*uSun*.95;
    vec3 own=mix(hot(warm+(heap-.55)*.42+uFurnace*.12),vec3(.016,.095,.14)*(.35+2.4*max(heap-.35,0.)+warm*2.),uMethane)*(.45+1.1*lit);
    vec3 air=haze*light*uSun*.40+mix(hot(warm*.92+uFurnace*.10)*.6,vec3(.010,.060,.095),uMethane);
    return vec4(mix(air,sunny+own,thick),(mix(.035,.10,thin)+thick*mix(1.5,.75,thin))*mix(room,1.,.12));
  }
  float stir=a.r*.8+b.r*.5+c.g*.35-.82;
  if(k==METAL_||k==BLUR_){
    // The haze between the sheets of it; the sheets themselves are drawn where a line of sight crosses them.
    float ember=k==BLUR_?smoothstep(.5,.74,warm+stir*.25):0.;vec3 own=hot(warm+stir*.34);
    return vec4(mix(own*.55+vec3(.030,.024,.034),own*1.1,ember),mix(.07,.22+1.1*smoothstep(.5,.68,b.g*.6+c.g*.4),ember)*mix(room,1.,.2));
  }
  // Hot thick slush, blue-green, with paler threads through it.
  float thread=pow(1.-abs(b.r+.3*(c.r-.5)-.5)*2.,7.),lump=smoothstep(.48,.66,b.g*.6+c.g*.4);
  vec3 slush=vec3(.012,.085,.115)*(.6+1.5*max(stir+.3,0.))+vec3(.09,.31,.35)*thread*.8+vec3(.05,.22,.27)*lump+hot(warm+stir*.2)*.35;
  return vec4(slush,((k==SLUSH_?.10:.07)+(k==SLUSH_?.9:.4)*lump+.8*thread)*mix(room,1.,.12));
}
/** Bright things falling past, or drifting: how bright, and how much of a rainbow is in it. */
vec2 falling(vec3 p,vec3 w,float many,float long_,float speed,float lots){
  // One ring of them after another, each a little further off.
  vec2 got=vec2(0.);
  for(int i=0;i<4;i++){
    float R=1.7+float(i)*1.5,flat_=length(w.xz);if(flat_<.08)break;
    float t=R/flat_;vec3 at=p+w*t;float n=floor(many*R),a=atan(at.z,at.x)/6.2832*n;
    float col=floor(a);vec3 h=hash33(vec3(col,float(i),3.));
    float y=at.y/long_+uTime*speed*(.7+.6*h.x)+h.y*9.;float cell=floor(y);vec3 g=hash33(vec3(col,cell,float(i)+9.));
    if(g.x>lots)continue;
    vec2 d=vec2((fract(a)-.5-(g.y-.5)*.6)*6.2832*R/n,(fract(y)-.5)*long_);
    float size=.018+.02*g.z;float s=smoothstep(size,.0,abs(d.x)+abs(d.y)*(size/(long_*.32)));
    // In a sea they are soft crumbs of no shape at all.
    if(long_<.3){float turn_=atan(d.y,d.x);size*=.62;s=smoothstep(size,size*.15,length(d)*(1.+.30*sin(turn_*2.+g.y*40.)+.18*sin(turn_*5.+g.z*60.)))*.8;}
    got+=vec2(s,s*g.z)*exp(-t*.12);
  }
  return got;
}
/** Sheets of metal that flows: how far one side or the other of the nearest this is. */
float sheet(vec3 p){float s_=uTime*.035;return snoise(p*vec3(.20,.27,.20)+vec3(s_,-s_*.6,0.)+uSeed)+.42*snoise(p*.55+vec3(-s_,0.,s_)*1.4);}
/** What it looks like there, and how much of it there is: where it turns away it thins out, or its edge would be ragged. */
vec4 quicksilver(vec3 p,vec3 w,float warm,float t){
  float e=.03+.01*t,o=sheet(p);vec3 n=normalize(vec3(sheet(p+vec3(e,0.,0.)),sheet(p+vec3(0.,e,0.)),sheet(p+vec3(0.,0.,e)))-o);if(dot(n,w)>0.)n=-n;
  float thick=smoothstep(.0,.32,-dot(n,w));
  n=normalize(n+vec3(sin(p.y*3.1+p.z*2.3),sin(p.z*2.9+p.x*2.5+2.),sin(p.x*3.3+p.y*2.1+4.))*.05);
  // It mirrors the glow from below, the dark above, and whoever has come to look.
  vec3 r_=reflect(w,n);float low=smoothstep(.35,-.85,r_.y),lamp=pow(max(dot(r_,-w),0.),18.),rim=pow(1.-max(dot(n,-w),0.),4.),line=smoothstep(.35,1.,sin(r_.y*7.+r_.x*3.)*.5+.5);
  vec3 c=mix(vec3(.045,.040,.055),hot(warm+.10)*1.5+vec3(.05),low)+vec3(.95,.90,.92)*(lamp*.8+rim*.35+line*.16);
  return vec4(mix(c,c*vec3(1.2,.72,.42),uFurnace*.7),thick);
}
vec3 facing(vec3 p,float t){float e=.0025+t*.0012;vec2 k=vec2(1.,-1.)*e;float y=level(p)-p.y;vec3 a=p+k.xyy,b=p+k.yyx,c=p+k.yxy,d=p+k.xxx;return normalize(k.xyy*solid(a,a.y+y,t)+k.yyx*solid(b,b.y+y,t)+k.yxy*solid(c,c.y+y,t)+k.xxx*solid(d,d.y+y,t));}
float near2_(float t){return 1./(1.+.13*t*t);}
vec3 wall(int k,vec3 p,vec3 n,vec3 w,float t,float warm){
  float see=smoothstep(11.,4.,t),near_=smoothstep(5.,2.,t);vec3 back,own=vec3(0.);float gloss=.1,sharp=24.;
  vec4 a=cloud_(p*.24+.17,0.),b=cloud_(p*.71,0.);
  if(gem_(k)){
    vec3 g=grains(p*.55),f=grains(p*3.1);
    vec3 lean=normalize(n+(vec3(g.x,g.z,fract(g.x*7.7))-.5)*.55+(vec3(f.x,f.z,fract(f.x*5.1))-.5)*.16*near_);
    float seam=smoothstep(.05,.0,g.y),rim=pow(1.-max(dot(n,-w),0.),3.),shine=pow(max(dot(reflect(w,lean),normalize(vec3(.3,.8,.2))),0.),5.);
    float look=pow(max(dot(lean,-w),0.),6.);
    if(k==HOT_ICE_){
      vec3 deep_=vec3(.20,.42,.52)*(.6+.8*g.x);float vein=pow(1.-abs(cloud_(p*.4-w*.35,0.).r-.5)*2.,14.);
      back=mix(deep_,vec3(.72,.86,.92),.25*b.g+.4*vein);own=vec3(.012,.035,.045)*(1.+2.*rim);n=lean;gloss=1.1;sharp=60.;
    }else if(k==BLACK_ICE_){
      float run=pow(max(.5+.5*sin(uTime*.9+g.x*40.+dot(p,vec3(.5,.9,.7))),0.),6.);
      back=vec3(.03,.028,.045);own=mix(vec3(.35,.05,.03),vec3(.36,.48,1.6),run)*exp(-g.y*22.)*(.10+1.5*run)+hot(warm)*.25*(.5+g.x);n=lean;gloss=1.6;sharp=70.;
    }else if(k==GEM_){
      vec3 tint=max(uColor,vec3(.03));vec3 fire=.5+.5*cos(6.2832*(dot(lean,vec3(.9,1.3,.4))+g.x+vec3(0.,.33,.67)));
      vec3 far_=cloud_(p*.12+refract(w,lean,.65)*.35,0.).rga;
      back=tint*.5;own=pow(tint,vec3(.5+1.1*far_.r))*(.10+.55*pow(far_.g,2.)+.7*look+.5*shine)*mix(vec3(1.),fire*1.6,.35)*(.35+.65*uDay*exp(p.y*.05)+.3*uLamp);n=lean;gloss=1.8;sharp=90.;
    }else{
      // Solid iron, grown into crystals. In the middle of a rocky world it is white hot, and in a small cold one only dull red.
      // Like any metal it is a mirror, and what it mirrors is more of the same, bright one way and dim the other.
      vec3 brushed=normalize(n+vec3(sin(p.y*2.1+p.z*1.3),sin(p.z*1.9+p.x*1.5+2.),sin(p.x*2.3+p.y*1.1+4.))*.05+(vec3(f.x,f.z,fract(f.x*5.1))-.5)*.10*near_);
      vec3 r_=reflect(w,brushed);float face_=max(dot(brushed,-w),0.),rim=pow(1.-face_,3.);
      float wave=sin(r_.y*3.4+r_.x*2.2+uSeed)*.5+.5,wave2=sin(r_.z*6.1-r_.y*4.+1.7)*.5+.5,line=smoothstep(.93,1.,sin(r_.x*11.+r_.y*7.)*.5+.5);
      vec2 v=bands(p,5.5);float etched=(v.x-.42)*near_*.30-smoothstep(.10,.0,v.y)*near_*.05;
      float bright=wave*wave*.62+wave2*.22+rim*.45+line*.25+etched;
      if(k==COLD_IRON_){back=vec3(.20,.19,.185);own=hot(warm)*(.12+.75*bright)+vec3(.20,.19,.19)*uLamp*near2_(t)*(wave*wave*.5+line*.8+rim*.3+etched);gloss=1.1;sharp=40.;}
      else{back=vec3(.05);own=mix(vec3(1.02,.33,.040),vec3(1.95,1.42,.82),smoothstep(.02,.92,bright))*(.56+.50*bright);gloss=.10;}
      n=brushed;
    }
  }else if(icy(k)){
    // Old ice: smooth where it has melted and frozen again, blue where it is deep, with bubbles and healed cracks in it.
    n=normalize(n+vec3(snoise(p*1.7),snoise(p*1.7+9.),snoise(p*1.7-7.))*.09);
    vec3 in_=refract(w,n,.76),sway=vec3(snoise(p*.33),snoise(p*.33+5.),snoise(p*.33-8.));float milk=0.,cracks=0.;
    for(int i=0;i<4;i++){
      vec3 q=p+in_*(.06+.26*float(i));float keep=1.-.19*float(i);
      cracks+=exp(-abs(snoise(q*vec3(.62,.40,.62)+sway*.5+uSeed*.1))*46.)*keep*smoothstep(-.1,.5,snoise(q*.27+3.));
      vec3 g=fract(q*5.5)-.5,h=hash33(floor(q*5.5)+2.);milk+=smoothstep(.16*h.z,.0,length(g-(h-.5)*.6))*step(.72,h.x)*keep;
    }
    float clear_=smoothstep(-.55,.75,snoise(p*.21+uSeed)+.3*sway.x),bed=snoise(vec3(sway.x*.5,p.y*2.3+sway.y,2.));
    back=mix(mix(vec3(.50,.72,.84),vec3(.07,.28,.48),clear_),vec3(.86,.93,.97),clamp(milk*.55+cracks*.5+.10*bed+.05,0.,1.));
    float lit=uDay*exp(p.y*.10),rim=pow(1.-max(dot(n,-w),0.),2.);own=mix(vec3(.10,.34,.46),vec3(.02,.15,.29),clear_)*(.10+.9*lit)*(.6+.8*rim+.35*cracks);
    gloss=.9;sharp=70.;
    if(k==HARD_ICE_){back=mix(back,vec3(.40,.39,.39)*(.7+.6*b.g),.38);own*=.5;}
    if(k==FROST_){back=mix(vec3(.86,.78,.70),vec3(.95,.91,.87),b.g)*(.82+.3*a.g);own*=.25;gloss=.35;sharp=20.;}
  }else if(k==SHELLS_){
    // Mother-of-pearl: thousands of layers, each thinner than a hair, and the light comes back from all of them at once.
    float at=p.y*1.1+a.r*1.7+.25*b.r,fine=abs(fract(at*7.)-.5)*2.,edge=smoothstep(.10,.0,.5-abs(fract(at)-.5));
    vec3 sheen=.5+.5*cos(6.2832*(dot(n,-w)*.85+at*.16+a.g*.45+vec3(0.,.30,.62)));
    back=mix(vec3(.90,.85,.83),mix(uColor,vec3(1.),.5),.35)*(1.-.07*fine*see-.16*edge*see);back=mix(back,back*(.62+.78*sheen),.50);
    own=back*(.05+.10*pow(1.-max(dot(n,-w),0.),2.));gloss=1.5;sharp=22.;
  }else{
    // Broken rock: a mass of crystals, each with a face of its own.
    vec3 g=grains(p*7.5+a.rgb*1.6),f=grains(p*19.+b.rgb*.6),h=near_*uFine>.01?grains(p*52.):vec3(.5);
    float bits=(g.x-.5)*see+(f.x-.5)*.8*see+(h.x-.5)*.6*near_,seam=smoothstep(.10,.0,g.y)*see;
    vec3 bent=p*.10+(b.rga-.5)*.05+(a.rga-.5)*.10;float crack=pow(1.-abs(cloud_(bent+.4,0.).a-.5)*2.,150.)*smoothstep(.50,.62,cloud_(p*.05+.8,0.).r);
    vec3 lean=normalize(n+((vec3(g.x,g.z,fract(g.x*7.7))-.5)*.30+(vec3(f.x,f.z,fract(f.x*5.1))-.5)*.34)*see+(vec3(h.x,h.z,fract(h.x*3.3))-.5)*.28*near_);
    float glassy=step(.62,f.z)*see;
    if(k==CRUST_){
      // Beds laid down one on another, with a pale vein here and there.
      float bed=p.y*1.3+a.r*1.5+b.r*.25;float id=floor(bed);float shade=fract(sin(id*12.9+uSeed)*43758.5),line=smoothstep(.06,.0,abs(fract(bed)-.5)-.44);
      back=mix(vec3(.21,.165,.13),vec3(.40,.34,.28),shade)*(.72+.55*bits+.35*b.g);back=mix(back,vec3(.13,.12,.125),step(.72,shade)*.7);
      back*=1.-.35*(1.-line);back=mix(back,vec3(.74,.70,.64),smoothstep(.55,1.,crack)*.8);gloss=.05+.12*glassy;sharp=40.;
    }else if(k==SEED_){back=vec3(.36,.28,.29)*(.6+.7*g.x);gloss=.3;}
    else if(k==OLD_ROCK_){back=mix(vec3(.12,.105,.095),vec3(.27,.235,.20),.5+bits*.8)*(1.-.4*seam);gloss=.05+.15*glassy;}
    else{
      // The rock down here is mostly olivine, which is green. Kept clear enough, it's cut for rings.
      vec3 green=mix(vec3(.115,.130,.060),vec3(.30,.325,.135),f.x*.7+g.x*.3),dark=mix(vec3(.018,.018,.016),vec3(.085,.060,.040),f.z);
      back=mix(green,dark,max(step(.80,g.z),step(.86,f.z)))*(.70+.7*bits)*(1.-.5*seam)*(.65+.7*a.g);gloss=.05+.30*glassy;sharp=60.;
    }
    float swell_=cloud_(p*.06+.7,0.).r-.5;
    float heat=warm+swell_*.26+(a.g-.5)*.10+bits*.045-seam*.05+crack*.16*smoothstep(.10,.3,warm);
    own=hot(heat)*(.55+.8*a.g)*.85;
    if(k==POCKETS_){
      float melt=smoothstep(.60,.70,cloud_(p*.075+.21,0.).r+.10*(b.r-.5));vec3 lava=vec3(2.5,.72,.10)*(.35+1.1*cloud_(p*.4+uTime*.012,0.).g);
      own=mix(own,lava,melt);back*=1.-.8*melt;own+=vec3(.75,.16,.02)*smoothstep(.42,.60,cloud_(p*.075+.21,0.).r)*(1.-melt)*.5;
    }
    n=lean;
  }
  // Light: the ship's own lamp, the day from above, and whatever glows from below or above.
  float pale=icy(k)||k==SHELLS_||k==HOT_ICE_?.50:k==GEM_?.7:1.;back*=pale;gloss*=pale;own*=k==GEM_?.55:1.;
  float near2=near2_(t),hide=uFine>.5?.45+.55*smoothstep(-.02,.30,solid(p+n*.35,level(p)+n.y*.35,t)):.80;
  float day=uDay*exp(p.y*.30)*max(n.y*.75+.35,0.);
  vec3 lamp=vec3(1.20,.98,.74)*uLamp*near2;
  vec3 c=own+back*hide*(lamp*max(dot(n,-w),0.)*1.5+vec3(1.1,1.05,.98)*uSun*day*1.8+vec3(.020,.024,.034));
  // It shines on the wall in passing.
  c+=lamp*gloss*pow(max(dot(n,-w),0.),sharp)*1.3;
  for(int i=0;i<2;i++){
    int j=i==0?0:2;if(uKind[j]<-.5)continue;
    float hotter=i==0?uWarm[1]:uWarm[4];float off=i==0?uEdge[1]-p.y:p.y-uEdge[2];
    if(hotter>.2)c+=back*hot(hotter+.10)*2.6*exp(-max(off,0.)*.34)*max((i==0?n.y:-n.y)*.6+.5,0.)*hide;
  }
  return c;
}
bool flows_(float k){int i=int(k+.5);return i==METAL_||i==BLUR_;}
void main(){
  vec4 e=uUnproject*vec4(vUv*2.-1.,.5,1.);vec3 w=normalize(uTurn*(e.xyz/e.w)),from=vec3(0.,uAt,0.),c=vec3(0.);
  float left=1.,t=.12+(flows_(uKind[1])||flows_(uKind[2])?.18:.10)*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));bool met=false,out_=false;
  int steps=int(uSteps);vec3 last=vec3(0.);float was=0.,before=0.;bool flows=false,dry=uWet[0]<.5&&uKind[0]>-.5||uWet[1]<.5||uWet[2]<.5;
  // Flat faces turn sharply, so near those it feels its way with smaller steps.
  float stride=gem_(int(uKind[1]+.5))||gem_(int(uKind[2]+.5))||uAt-uEnd<10.?.52:.78;
  for(int i=0;i<90;i++){
    if(i>=steps||left<.035||t>FAR)break;
    vec3 p=from+w*t;
    float y=level(p);
    if(uKind[0]<-.5&&y>uEdge[1]){out_=true;break;}
    float d=dry?solid(p,y,t):99.;
    if(d<.004+.0012*t){met=true;break;}
    int z=zone_(y);float go=d*stride;
    if(uWet[z]>.5){
      int k=int(uKind[z]+.5);
      bool metal=k==METAL_||k==BLUR_;float f=metal?sheet(p):0.;
      // Between the sheets of metal it strides along, and close to one it treads carefully.
      go=min(go,k==SEA_||k==DARK_SEA_?.40+t*.30:metal?clamp(abs(f)*1.3,.10+t*.062,.44+t*.34):.20+t*.17);
      vec4 b=brew(k,p,w,t,mix(uWarm[z*2],uWarm[z*2+1],clamp((uEdge[z]-p.y)/max(uEdge[z]-uEdge[z+1],.01),0.,1.)));
      float a=1.-exp(-b.w*go);c+=left*a*b.rgb;last=b.rgb;left*=1.-a;
      if(metal){
        if(flows&&f*was<0.&&t>1.){
          // Somewhere between the last look and this one. One more finds out where.
          float a=0.,b=before,fa=was,fb=f;
          float m=mix(a,b,clamp(fa/(fa-fb),.05,.95)),fm=sheet(p-w*(before-m));if(fm*fa>0.){a=m;fa=fm;}else{b=m;fb=fm;}
          float back_=before-mix(a,b,fa/(fa-fb));
          float warm=mix(uWarm[z*2],uWarm[z*2+1],clamp((uEdge[z]-p.y)/max(uEdge[z]-uEdge[z+1],.01),0.,1.)),much=(k==BLUR_?smoothstep(.80,.55,warm)*.8:.86)*smoothstep(1.,2.6,t-back_);
          vec4 q=quicksilver(p-w*back_,w,warm,t-back_);much*=q.a;c+=left*much*q.rgb;left*=1.-much;
        }
        was=f;flows=true;
      }
    }
    before=max(go,.012);t+=before;
  }
  vec3 p=from+w*t;
  if(out_)c+=left*sky(w);
  else if(met||(t<FAR&&left>.02)){
    int z=zone_(level(p));if(uWet[z]>.5)z=p.y>uAt?max(z-1,0):min(z+1,2);if(uWet[z]>.5||uKind[z]<-.5)z=1;
    float warm=mix(uWarm[z*2],uWarm[z*2+1],clamp((uEdge[z]-p.y)/max(uEdge[z]-uEdge[z+1],.01),0.,1.));
    if(left<.14)c+=left*(last*1.1+hot(warm));
    else c+=left*wall(int(uKind[z]+.5),p,facing(p,t),w,t,warm);
  }else c+=left*(last+hot(w.y<0.?uWarm[3]:uWarm[2])*.5);
  int here=int(uKind[1]+.5);
  if(here==HELIUM_){vec2 f=falling(from,w,3.2,1.5,.55,.5);c+=vec3(1.5,1.1,.62)*f.x;}
  if(here==DIAMONDS_){vec2 f=falling(from,w,2.4,.55,.16,.42);vec3 fire=.5+.5*cos(6.2832*(f.y*3.+vUv.x*3.+vec3(0.,.33,.67)));c+=mix(vec3(1.),fire,.4)*f.x*2.6;}
  if(here==SEA_||here==DARK_SEA_){vec2 f=falling(from,w,3.4,.16,.05,.30);c+=vec3(.42,.52,.55)*f.x*(.2+.5*uLamp)*smoothstep(0.,-1.5,uAt)*smoothstep(.55,.1,w.y);}
  gl_FragColor=vec4(c,1.);
}
`;

export const RIDE_SHEET = /* glsl */ `
varying vec2 vUv;uniform sampler2D uSeen,uAboard;uniform float uEncode,uShow,uDim,uSoft;uniform vec2 uGrain;
void main(){
  vec3 c=texture2D(uSeen,vUv).rgb;
  // Drawn a little smaller than the screen, so what stands out from its surroundings is made to stand out a little more.
  vec3 n=texture2D(uSeen,vUv+vec2(0.,uGrain.y)).rgb,s=texture2D(uSeen,vUv-vec2(0.,uGrain.y)).rgb,e=texture2D(uSeen,vUv+vec2(uGrain.x,0.)).rgb,w=texture2D(uSeen,vUv-vec2(uGrain.x,0.)).rgb;
  vec3 crisp=clamp(c+(c-(n+s+e+w)*.25)*.6,min(c,min(min(n,s),min(e,w))),max(c,max(max(n,s),max(e,w))));
  // Flowing metal is looked for at a slightly different depth in each dot. Any nine dots together have looked everywhere, so there it is their average that is true.
  if(uSoft>.001){vec2 g=uGrain;vec3 all=c+n+s+e+w+texture2D(uSeen,vUv+g).rgb+texture2D(uSeen,vUv-g).rgb+texture2D(uSeen,vUv+vec2(g.x,-g.y)).rgb+texture2D(uSeen,vUv+vec2(-g.x,g.y)).rgb;crisp=mix(crisp,all/9.,uSoft);}
  c=crisp;
  // The ship is in front of it all.
  vec4 ship=texture2D(uAboard,vUv);c=c*(1.-ship.a)+ship.rgb;
  gl_FragColor=vec4(c*(1.-uDim),uShow);
  ${OUTPUT}
}
`;
