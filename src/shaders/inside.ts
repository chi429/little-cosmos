import { FACES } from '../simulation/crystal';
import { LAYERS, MOST_LAYERS } from '../simulation/insides';
import { NOISE, OUTPUT } from './noise';
import { OPENING } from './opening';
import { COMMON, FLATTEN, LIFTED, TERRAIN } from './planet';

/** Which part of the painting each family needs: LAND, GAS or GEM. */
export type Pith = 'LAND' | 'GAS' | 'GEM';

/**
 * What is inside a world. Everything is worked out in its own turning space, where it is a ball with a radius of 1. A line of
 * sight goes in through the hole, and stops at the first thing it meets: a cut face, or the whole ball in the middle.
 */
export const insideFragment = (pith: Pith) => /* glsl */ `
#define ${pith}
${COMMON}${NOISE}${FLATTEN}${OPENING}
uniform mat4 modelMatrix;
/** What there is, from the outside in: which it is, where it begins, how slowly a tremor crosses it, and whether it is a liquid. */
uniform float uKinds[${MOST_LAYERS}],uTops[${MOST_LAYERS}],uSlow[${MOST_LAYERS}],uWet[${MOST_LAYERS}];uniform int uCount;
uniform float uStep,uWhole;
/** The one that has been picked out, and how brightly it shows. */
uniform float uPicked,uPick;
/** A knock on the outside: where, and how many seconds ago, or less than 0. */
uniform vec4 uKnock;
/** How finely to draw: 1, or less on a slow device. */
uniform float uFine;
${LAYERS.map((id, i) => `#define ${id.replace('-', '_').toUpperCase()}_ ${i}`).join('\n')}
#ifdef LAND
uniform float uLift;
${TERRAIN}${LIFTED}
#endif
#ifdef GEM
uniform vec4 uFaces[${FACES}];
#endif

/** How far outside of the world this is. */
float outside(vec3 p,float r){
#ifdef GEM
  if(r<.86)return r-.9;
  float d=-1.;for(int i=0;i<${FACES};i++)d=max(d,dot(p,uFaces[i].xyz)-uFaces[i].w);
  return d;
#else
#ifdef LAND
  // Mountains stand out from the edge of the cut as well.
  if(r>.9&&(uLift>.0005||uShaped>.5))return (r-1.-liftAt(p/r))*.8;
#endif
  return r-1.;
#endif
}
float solid(vec3 p){
  float r=length(p);
  float s=max(outside(p,r),gap(p,WIDE_));
  if(uStep>0.)s=min(s,max(r-uStep,gap(p,LESS_)));
  return uWhole>0.?min(s,r-uWhole):s;
}
/** Where nothing glows by itself, whoever looks in has brought a lamp. */
#ifdef GAS
#define LAMP .3
#else
#define LAMP 1.
#endif
vec3 facing(vec3 p){vec2 e=vec2(.0015,0.);return normalize(vec3(solid(p+e.xyy)-solid(p-e.xyy),solid(p+e.yxy)-solid(p-e.yxy),solid(p+e.yyx)-solid(p-e.yyx)));}
int layerAt(float r){int k=0;for(int i=1;i<${MOST_LAYERS};i++)if(i<uCount&&r<uTops[i])k=i;return k;}

/** A soft bump, 1 where x is 0. */
float bump(float x){return exp(-x*x);}
/** How much of a line is within a ball of this size. */
float within(vec3 a,vec3 d,float long_,float R){float b=dot(a,d),h=b*b-dot(a,a)+R*R;if(h<=0.)return 0.;h=sqrt(h);return max(min(h-b,long_)-max(-h-b,0.),0.);}
/** How long a tremor takes from one place to another, and whether there is a liquid in its way. One on top does not count: the ground under it is what shakes. */
float crossing(vec3 a,vec3 b,inout float wet){
  float long_=max(length(b-a),1e-4),in_=long_,t=0.;vec3 d=(b-a)/long_;
  for(int k=0;k<${MOST_LAYERS};k++){
    if(k>=uCount)break;
    float next=k+1<uCount?within(a,d,long_,uTops[k+1]):0.,here=in_-next;in_=next;
    t+=uSlow[k]*here;if(here>.002&&uWet[k]>.5&&int(uKinds[k]+.5)!=SEA_)wet=1.;
  }
  return t;
}
/** The colour of something so hot that it shines by itself, from barely red to nearly white. */
vec3 hot(float t){t=max(t,0.);return vec3(1.55*pow(t,1.35),1.12*pow(t,2.7),.78*pow(t,5.2));}
/** Broken into pieces: a number for each, and how far it is to the edge of this one. */
vec2 grains(vec3 p){
  vec3 i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
    vec3 g=vec3(x,y,z);vec3 h=hash33(i+g+7.);float d=dot(g+h-f,g+h-f);
    if(d<a){b=a;a=d;id=h.x*.6+h.y*.4;}else if(d<b)b=d;
  }
  return vec2(id,sqrt(b)-sqrt(a));
}
/** One spot of something: what it throws back of the light that falls on it, what it gives off, and how much it shines like glass. */
struct Stuff{vec3 back,own;float gloss;};

#ifdef LAND
/** Ice, blue where it is thick, with cracks and old dust in it. */
Stuff ice(vec3 q,float down,float px,inout vec3 n){
  vec3 w=vec3(snoise(q*3.1),snoise(q*3.1+17.),snoise(q*3.1-9.));
  float cloudy=snoise(q*7.+w)*.5+snoise(q*19.+w*2.)*.3*smoothstep(.02,.008,px)+snoise(q*52.+w*3.)*.2*smoothstep(.008,.003,px);
  // Long cracks that healed, and beds laid down one on another.
  float c1=abs(snoise(q*vec3(4.6,3.,4.6)+w*.7+uSeed*.1)),c2=abs(snoise(q*vec3(9.,7.,9.)+w*1.2-5.));
  float crack=exp(-c1*max(26.,.0)*1.6)+.55*exp(-c2*44.)*smoothstep(.012,.004,px);
  float beds=snoise(vec3(down*46.+w.x*.8,w.y*.6,3.));
  vec3 c=mix(vec3(.60,.75,.84),vec3(.13,.36,.54),smoothstep(-.1,1.,down+cloudy*.35));
  c=mix(c,vec3(.80,.88,.93),clamp(crack*.75+smoothstep(.35,.9,cloudy)*.35,0.,1.));
  c*=1.+.09*beds;
  // Close to, the light catches on one crystal and not on the next.
  vec2 g=px<.005?grains(q*40.):vec2(.5);
  n=normalize(n+(vec3(g.x,fract(g.x*7.7),fract(g.x*3.1))-.5)*.20*smoothstep(.005,.002,px)+w*.10);
  // Some of the light goes in and comes out again as blue.
  return Stuff(c*.62,c*c*vec3(.10,.20,.30)*(.4+.6*exp(-down*2.)),.45);
}
uniform vec4 uDye;
/** Water, blue where daylight reaches and black below. */
Stuff water(vec3 q,vec3 up,float r,float down,float day,bool lid){
  float slow=uTime*.05;
  float swell=snoise(q*vec3(9.,22.,9.)+vec3(slow,-slow,slow*.6))*.6+snoise(q*vec3(23.,50.,23.)-slow*1.7)*.4;
  float fall=lid?0.:exp(-down*5.5);
  vec3 deep=mix(vec3(.004,.018,.040),uDye.rgb*.055,uDye.w),bright=mix(vec3(.020,.21,.30),uDye.rgb*.46,uDye.w);
  vec3 c=mix(deep,bright,fall)*(1.+.22*swell);
  float shafts=lid?0.:pow(max(snoise(normalize(up)*24.+slow),0.),2.)*exp(-down*3.2);
  vec3 own=(mix(vec3(.02,.20,.27),uDye.rgb*.42,uDye.w)*fall+mix(vec3(.08,.30,.34),uDye.rgb*.6+.04,uDye.w)*shafts*.6)*day;
  // It is never quite black: whoever looks in has brought a lamp.
  own+=mix(vec3(.004,.020,.036),uDye.rgb*.05,uDye.w)*(1.+.5*swell);
  return Stuff(c,own,.9);
}
/** Hot rock. It is solid, and all the same it creeps: hotter columns of it rise, and cold slabs of the crust sink. */
/** Where the ground is, under any water. */
float ground(){for(int i=0;i<uCount;i++)if(int(uKinds[i]+.5)==CRUST_)return uTops[i];return uStep;}
Stuff rock(vec3 q,vec3 up,float r,float px,bool old,inout vec3 n){
  float top=ground();
  float deep=clamp((top-r)/max(top-(old?uWhole:uStep),.05),0.,1.);
  vec3 sway=vec3(snoise(q*2.6),snoise(q*2.6+13.),snoise(q*2.6-21.));
  vec3 col=normalize(up+sway*.13);
  float under=(top-r)/top;
  float head=smoothstep(.29,.07,under)*smoothstep(0.,.05,under);
  float rise=smoothstep(.70-.16*head,.90-.10*head,snoise(col*3.1+uSeed*.13)*.5+.5+.05*sway.x)*smoothstep(0.,.05,under);
  float sink=smoothstep(.66,.86,snoise(col*2.7+40.+uSeed*.07)*.5+.5+.05*sway.y)*smoothstep(.38,.10,under);
  float creep=snoise(q*6.+sway*1.4)*.6+snoise(q*13.+sway*2.4)*.4;
  // Close to, it is a mass of crystals.
  float see=smoothstep(.012,.004,px),see2=smoothstep(.005,.0016,px)*uFine;
  vec2 g=see>.01?grains(q*46.+sway*.5):vec2(.5),g2=see2>.01?grains(q*120.):vec2(.5);
  float bits=(g.x-.5)*see+(g2.x-.5)*.8*see2,seam=smoothstep(.13,.0,g.y)*see;
  n=normalize(n+vec3(g.x-.5,g2.x-.5,g.y-.3)*vec3(.9,.7,.5)*see);
  if(old){
    // Dark, damp and grey, with a little warmth left further down.
    vec3 c=mix(vec3(.060,.050,.044),vec3(.165,.140,.120),clamp(.5+.6*creep+bits*.9,0.,1.))*(1.-.45*seam);
    return Stuff(c,hot(.05+.23*deep*deep+.04*creep*deep+bits*.04)*.8,.05);
  }
  float heat=.215+.215*pow(deep,.9)+.155*rise-.115*sink+.030*creep;
  // The rock is packed tighter below here, and changes.
  heat+=.018*smoothstep(.100,.106,under)-.15*smoothstep(.055,.01,under);
  vec3 own=hot(heat+bits*.075-seam*.035);
  // The melted iron below lights the rock next to it.
  own+=vec3(.62,.20,.035)*exp(-(r-uStep)*17.)*(.7+.6*g.x);
  return Stuff(mix(vec3(.13,.115,.075),vec3(.19,.13,.09),g.x)*(1.+bits*.7),own,.05);
}
/** The thin cold skin, in beds. */
Stuff crust(vec3 q,vec3 up,float r){
  float wavy=snoise(q*13.)*.4+snoise(q*31.)*.2,beds=snoise(vec3(r*420.+wavy*2.,up.xz*5.));
  return Stuff(mix(vec3(.075,.062,.054),vec3(.16,.135,.115),.5+.5*beds),vec3(0.),.03);
}
/** The sea of melted iron, which never stops stirring. The world's turning draws it out into tall rolls. */
Stuff iron(vec3 q,float r,float px){
  float slow=uTime*.02,deep=smoothstep(uStep,uWhole,r);
  vec3 a=q*vec3(5.2,1.7,5.2);vec3 w=vec3(snoise(a+slow),snoise(a+9.-slow),snoise(a-7.+slow*.7));
  float c=snoise(q*vec3(7.,2.6,7.)+w*.8+slow)*.55+snoise(q*vec3(15.,7.,15.)+w*1.6-slow)*.30+snoise(q*vec3(34.,18.,34.)+w*2.6)*.15;
  if(px<.006)c+=snoise(q*vec3(70.,44.,70.)+w*4.)*.10;
  float skin=smoothstep(.05,.55,snoise(q*vec3(4.4,2.4,4.4)+w*1.1+20.))*smoothstep(.55,-.35,c);
  float heat=max(.45+.17*deep+.19*c-.13*skin*(1.-.6*deep),.16);
  vec3 own=vec3(2.9*pow(heat,1.05),2.75*pow(heat,2.25),1.5*pow(heat,5.));
  own*=mix(.72,1.,smoothstep(uStep,uStep-.022,r));
  // The heart shines on what is close to it.
  own+=vec3(1.1,.62,.26)*exp(-(r-uWhole)*13.)*.7;
  return Stuff(vec3(.10),own,.4);
}
/** A ball of solid iron, grown together out of enormous crystals. */
Stuff heart(vec3 q,vec3 way,vec3 n,bool cold){
  vec2 g=grains(q*(cold?vec3(21.,11.,21.):vec3(13.,8.,13.))),g2=grains(q*34.+5.);
  vec3 lean=normalize(n+(vec3(g.x,fract(g.x*7.3),fract(g.x*13.7))-.5)*.9);
  float sheen=pow(max(dot(lean,normalize(-way+vec3(.3,.5,.2))),0.),3.),edge=clamp(dot(n,-way),0.,1.),seam=smoothstep(.05,.0,g.y);
  if(cold){
    // Grey metal with a dull red heat in it.
    vec3 c=vec3(.24,.225,.22)*(.55+.9*g2.x*g.x+.5*sheen);
    return Stuff(c,vec3(.42,.115,.028)*(.45+.75*sheen+.25*g2.x)*(.35+.8*edge)*(1.-.25*seam),.8);
  }
  return Stuff(vec3(.3),vec3(3.1,2.45,1.55)*(.62+.60*sheen+.12*(g2.x-.5))*(.50+.6*edge)*(1.-.34*seam),.3);
}
Stuff paint(int kind,vec3 q,vec3 up,float r,float top,float down,float px,float day,vec3 way,inout vec3 n){
  if(kind==SEA_)return water(q,up,r,down,day,false);
  if(kind==DARK_SEA_)return water(q,up,r,down,day,true);
  if(kind==SHELL_)return ice(q,down*.7,px,n);
  if(kind==HARD_ICE_){Stuff s=ice(q*1.3,.35+down*.5,px,n);s.back=mix(s.back,vec3(.36,.36,.37),.35);return s;}
  if(kind==HOT_ICE_){
    // Clear blocks of it, grown into one another, milky and a shade warm.
    Stuff s=ice(q*1.7,.25,px,n);vec2 g=grains(q*vec3(17.,15.,17.)+snoise(q*4.)*.4);
    float seam=smoothstep(.09,.0,g.y)*smoothstep(.016,.004,px);
    s.back=mix(s.back,vec3(.40,.57,.65),.45)*(.86+.30*g.x)*(1.-.22*seam);s.own=vec3(.012,.026,.034);return s;
  }
  if(kind==FROST_)return Stuff(vec3(.80,.72,.64)*(1.+.12*snoise(q*30.)),vec3(0.),.2);
  if(kind==CRUST_)return crust(q,up,r);
  if(kind==HEART_)return heart(q,way,n,false);
  if(kind==COLD_IRON_)return heart(q,way,n,true);
  if(kind==IRON_)return iron(q,r,px);
  if(kind==OLD_ROCK_)return rock(q,up,r,px,true,n);
  if(kind==POCKETS_){
    // The same rock, only cooler up here, with pockets of it melted and pipes leading up from them.
    Stuff s=rock(q,up,r,px,false,n);s.own*=mix(.45,1.,down*down);
    vec3 w=vec3(snoise(q*8.),snoise(q*8.+5.),snoise(q*8.-8.));
    // A few of them, each spread out sideways, and thinner towards its ends.
    float where=snoise(up*3.4+uSeed*.31+w*.05),sag=.60+.16*snoise(up*2.3+4.);
    float thick=smoothstep(.20,.75,where)*.34-.05+.05*w.x*smoothstep(.2,.5,where);
    float blob=thick-abs(down-sag);
    float pipe=smoothstep(.62,.80,where+.05*w.y)*smoothstep(.030,.012,abs(snoise(up*9.+uSeed*.3+w*.07*down)-.1)*.30)*step(down,sag);
    float melt=max(smoothstep(0.,.045,blob),pipe*smoothstep(.02,.16,thick));
    float stir=snoise(q*17.+w*1.5+uTime*.05)*.5+.5;
    s.own=mix(s.own+vec3(.70,.15,.018)*smoothstep(-.16,.0,blob)*smoothstep(.05,.3,where)*.65,vec3(2.3,.70,.10)*(.45+.75*stir),melt);
    s.back*=1.-.7*melt;return s;
  }
  return rock(q,up,r,px,false,n);
}
#endif

#ifdef GAS
uniform float uFurnace,uMethane,uPearl;
/** Something bright falling: thin streaks of it, each on its own way down. */
float falling_(vec3 up,float r,float many,float long_,float speed,float px){
  vec3 d=up*many;vec3 i=floor(d);vec3 h=hash33(i+3.);
  float lane=length((d-i-.5-(h-.5)*.5)-up*dot(d-i-.5-(h-.5)*.5,up));
  float at=fract(r*long_+uTime*speed*(.6+.8*h.x)+h.y);
  return smoothstep(.16+px*many*.6,.02,lane)*smoothstep(0.,.10,at)*smoothstep(.55,.10,at)*step(.45,h.z);
}
Stuff paint(int kind,vec3 q,vec3 up,float r,float top,float down,float px,float day,vec3 way,inout vec3 n){
  float slow=uTime*.02;
  if(kind==SHELLS_||kind==SEED_){
    if(kind==SEED_){vec2 g=grains(q*30.);return Stuff(vec3(.20,.15,.16)*(.6+.8*g.x),vec3(.05,.03,.035),.3);}
    // One thin shell upon another, never quite even. Light splits between them, so each has a colour of its own.
    vec3 w=vec3(snoise(q*1.9),snoise(q*1.9+7.),snoise(q*1.9-3.));
    float at=r+.012*w.x+.004*snoise(q*9.);
    float many=at*30.,few=at*9.+.7;float id=floor(many);
    float line=smoothstep(.10,.0,abs(fract(many)-.5)-.40),faint=px<.006?.5+.5*sin(at*760.):.5;
    float turn_=dot(n,-way)*1.1+at*5.5+w.y*.35+fract(sin(id*12.9)*43758.5)*.22;
    vec3 sheen=.5+.5*cos(6.2832*(turn_+vec3(0.,.33,.67)));
    vec3 c=mix(vec3(.80,.74,.76),mix(uColor,vec3(1.),.35),.4)*(.80+.16*sin(few*6.2832)*.5+.10*faint);
    c=mix(c,c*(.55+.9*sheen),.42);c*=.60+.40*line;
    return Stuff(c*.72,c*vec3(.16,.14,.17)*(1.+.7*exp(-r*4.)),.8);
  }
  // It is all one great body of fluid, and hotter the further down, so it is painted as one and only then told apart.
  vec3 w=vec3(snoise(q*vec3(2.2,3.6,2.2)+slow),snoise(q*vec3(2.2,3.6,2.2)+8.-slow),snoise(q*vec3(2.2,3.6,2.2)-5.));
  float c=snoise(q*vec3(4.,9.,4.)+w*.7-slow)*.5+snoise(q*vec3(9.,21.,9.)+w*1.3+slow)*.3+snoise(q*vec3(22.,44.,22.)+w*2.)*.2;
  if(px<.006)c+=snoise(q*vec3(52.,90.,52.)+w*3.)*.12;
  float in_=1.-r;
  vec3 tint=max(uColor,vec3(.04));
  // Haze up here, lit by the star, and thicker and dimmer going down.
  vec3 haze=mix(tint,mix(vec3(.95,.78,.55),vec3(.45,.78,.92),uMethane),.35);
  Stuff s=Stuff(haze*(.62+.22*c)*exp(-in_*3.4),haze*day*.16*exp(-in_*9.),.05);
  float heat=mix(.10,.30,uFurnace)+in_*.44+.045*c;
  // An ice giant's gas is cooler, and still blue where it begins to thicken.
  s.own+=mix(hot(heat),vec3(.020,.105,.150)*(.6+2.2*in_)*(1.+.5*c),uMethane);
  if(kind==CLOUD_){s.back=haze*(.85+.25*snoise(q*vec3(16.,60.,16.)));s.own=haze*day*.12+hot(.30*uFurnace+.05*uFurnace*c);return s;}
  if(kind==GAS_)return s;
  if(kind==HELIUM_){
    float drop_=falling_(up,r,54.,26.,.30,px)+falling_(up,r,83.,34.,.38,px)*.7;
    s.own+=vec3(1.15,.86,.48)*drop_*.95;return s;
  }
  if(kind==METAL_||kind==BLUR_){
    // A fluid that shines like quicksilver, lit by its own heat.
    vec3 bend=normalize(n+vec3(w.x+c*.8,w.y-c*.6,w.z+c*.5)*.62);
    float shine=pow(max(dot(bend,normalize(-way+vec3(.35,.55,.2))),0.),4.),dark=pow(1.-max(dot(bend,-way),0.),2.);
    vec3 metal=mix(vec3(.17,.155,.18),vec3(1.10,1.02,.98),shine)*(1.-.45*dark)*(1.+.35*c);
    vec3 fluid=mix(s.own*.55,metal*mix(vec3(.66,.60,.64),vec3(1.25,.66,.30),uFurnace),.72)*(.85+.9*in_);
    // There is no line where the one becomes the other.
    s.own=mix(s.own,fluid,smoothstep(0.,.055,uTops[uCount-2]-r+.016*c));
    s.back=vec3(.16);s.gloss=.6;
    // The heart has no edge. More and more of it is rock and ice, stirred through the rest, and it glows.
    float in2=smoothstep(uTops[uCount-1]*1.12,uTops[uCount-1]*.12,r+.070*c+.05*w.z);
    if(in2>.001){
      float lumps=snoise(q*7.+w*1.7+slow)*.6+snoise(q*17.+w*2.8)*.4;
      vec3 ember=hot(.46+.36*in2+.11*lumps)*1.25;
      s.own=mix(s.own,ember,smoothstep(.0,.85,in2*(1.05+.45*lumps)));
      s.back*=1.-in2*.6;s.gloss*=1.-in2;
    }
    return s;
  }
  // Below here only ice giants.
  vec3 deep_=mix(vec3(.035,.23,.30),vec3(.10,.20,.24),down);
  float thick=snoise(q*vec3(6.,13.,6.)+w*1.8+slow*1.5)*.6+snoise(q*vec3(14.,30.,14.)+w*2.7)*.4;
  Stuff slush=Stuff(deep_*(1.+.4*thick),vec3(.030,.17,.20)*(1.+.7*thick)*(1.-.45*down)+hot(.20+.10*down+.05*thick)*.55,.7);
  if(kind==SLUSH_)return slush;
  if(kind==DIAMONDS_){
    float a=falling_(up,r,46.,17.,.12,px),b=falling_(up,r,78.,25.,.16,px);
    float flash=.55+.45*sin(uTime*2.2+dot(floor(up*46.),vec3(3.1,5.7,1.9)));
    vec3 fire=.5+.5*cos(6.2832*(dot(floor(up*46.),vec3(.37,.71,.53))+vec3(0.,.33,.67)));
    slush.back*=.55;slush.own=slush.own*.55+(mix(vec3(1.),fire,.35)*a*flash*2.1+vec3(.75,.92,1.)*b*.9);return slush;
  }
  if(kind==BLACK_ICE_){
    // Black, hot and full of electricity, which runs along the seams between its crystals.
    vec2 g=grains(q*11.+w*.25),g2=px<.008?grains(q*31.):vec2(.5);
    vec3 lean=normalize(n+(vec3(g.x,fract(g.x*7.3),fract(g.x*13.7))-.5)*.7);
    float glint=pow(max(dot(lean,normalize(-way+vec3(.3,.5,.2))),0.),18.);
    float run=pow(max(.5+.5*sin(uTime*.9+g.x*40.+dot(q,vec3(9.,14.,11.))),0.),5.);
    float seam=exp(-g.y*30.)+.35*exp(-g2.y*26.);
    vec3 own=vec3(.010,.009,.016)*(.6+.8*g2.x)+vec3(.30,.32,.46)*glint*.6;
    own+=mix(vec3(.30,.045,.030),vec3(.36,.46,1.45),run)*seam*(.12+1.05*run);
    // Whatever is in the middle shines out through the nearest of it.
    own+=vec3(.55,.16,.03)*exp(-(r-uWhole)*16.)*(.5+.6*g.x);
    return Stuff(vec3(.012),own,.9);
  }
  // Something heavy and solid, right in the middle.
  vec2 g=grains(q*17.),g2=grains(q*43.);
  return Stuff(vec3(.16,.12,.09),hot(.56+.12*(g.x-.5)+.07*(g2.x-.5)-.10*smoothstep(.10,.0,g.y))*(.55+.6*max(dot(n,-way),0.)),.2);
}
#endif

#ifdef GEM
mat3 back_;
Stuff paint(int kind,vec3 q,vec3 up,float r,float top,float down,float px,float day,vec3 way,inout vec3 n){
  back_=inverse(mat3(modelMatrix));
  // It grew outwards one flat layer at a time, so its bands have the shape that it has itself.
  float grown=0.;for(int i=0;i<${FACES};i++)grown=max(grown,dot(q,uFaces[i].xyz)/uFaces[i].w);
  vec3 tint=max(uColor,vec3(.03));
  float at=grown*13.;float zone=mix(fract(sin(floor(at)*12.9+uSeed)*43758.5),fract(sin((floor(at)+1.)*12.9+uSeed)*43758.5),smoothstep(.35,.65,fract(at))),key=fract(sin(floor(at)*4.1+uSeed)*24634.6),line=exp(-abs(fract(at)-.5)*26.)*smoothstep(.55,1.,key)*(.5+.5*snoise(q*2.3+key*9.));
  // Veils of tiny bubbles, caught as it grew, and a few cracks that shine.
  vec3 w=vec3(snoise(q*1.7+uSeed),snoise(q*1.7+5.),snoise(q*1.7-3.));
  float veil=smoothstep(.30,.95,snoise(q*2.1+w*.6))*(.6+.4*snoise(q*23.)),veil2=pow(clamp(1.-abs(snoise(q*3.1-w*.5+9.)),0.,1.),26.);
  float seen=dot(n,-way);
  vec3 r_=refract(way,n,1./1.55);
  // Light that went in elsewhere comes out here, stained by all the stone it has crossed.
  float lit=.25+.75*smoothstep(-.7,.8,day);
  vec3 through=pow(tint,vec3(.55+.95*(1.-grown)+.35*zone));
  vec3 own=through*lit*(.40+.20*zone+.55*veil+.35*veil2);
  // Look into it, and there are its far faces from behind, each catching the light its own way, twice over.
  vec3 at_=q,go=r_;float path=0.;vec3 deep_=vec3(0.);
  for(int b=0;b<2;b++){
    float reach=9.;vec3 m=go;
    for(int i=0;i<${FACES};i++){float k_=dot(go,uFaces[i].xyz);if(k_<=1e-4)continue;float d=(uFaces[i].w-dot(at_,uFaces[i].xyz))/k_;if(d<reach&&d>1e-3){reach=d;m=uFaces[i].xyz;}}
    path+=reach;at_+=go*reach;
    float out_=max(dot(m,normalize(back_*(-uCenter-vWorld))),0.);
    vec3 fire=.5+.5*cos(6.2832*(dot(go,m)*1.9+dot(m,vec3(.7,1.3,.4))+vec3(0.,.33,.67)));
    deep_+=pow(tint,vec3(.40+.75*path))*(.10+.95*out_*out_+.9*pow(max(dot(go,normalize(vec3(.4,.7,.5))),0.),7.))*mix(vec3(1.),fire*1.5,.30)*(b==0?1.:.7);
    go=reflect(go,m);at_-=m*2e-3;
  }
  own=own*.42+deep_*(.62-.30*veil);
  own+=mix(tint,vec3(1.),.6)*line*.085*lit;
  return Stuff(tint*.22,own,1.);
}
#endif

void main(){
  vec3 p=vObj;
#ifndef GEM
  p=normalize(p);
#endif
  if(!TAKEN_AWAY(p))discard;
#ifdef LAND
  if(uLift>.0005||uShaped>.5)p*=1.+liftAt(p);
#endif
  float pixel=length(fwidth(vObj))*.7;
  mat3 back=inverse(mat3(modelMatrix));
  vec3 eye=back*EYE,way=normalize(p-eye),L=normalize(back*(-uCenter-vWorld));
  float t=.002,s=1.;bool met=false;
  for(int i=0;i<56;i++){
    vec3 q=p+way*t;s=solid(q);
    if(s<.0007){met=true;break;}
    t+=s;if(dot(q,q)>1.18||(dot(q,q)>1.004&&t>.02&&dot(q,way)>0.))break;
  }
  vec3 q=p+way*t;
  // Along an edge it takes too many steps to be sure, and there is something there.
  if(!met&&(dot(q,q)>1.||s>.02))discard;
  float r=length(q);vec3 up=q/r;vec3 n=facing(q);vec3 flat_=n;
  // Sunlight reaches in as well, as far as the walls let it.
  float sun=1.,far=.01;
  for(int i=0;i<18;i++){vec3 a=q+n*.004+L*far;if(dot(a,a)>1.)break;float g=solid(a);sun=min(sun,14.*g/far);far+=clamp(g,.012,.16);if(sun<.01)break;}
  sun=clamp(sun,0.,1.);
  // How much of the world one pixel covers here, so that nothing is drawn too small to see.
  float px=t*.0006+pixel;
  int k=layerAt(r-.0008);float top=uTops[k],bottom=k+1<uCount?uTops[k+1]:0.;
  float down=clamp((top-r)/max(top-bottom,1e-4),0.,1.);
  float day=smoothstep(-.12,.7,dot(up,L));
  Stuff it=paint(int(uKinds[k]+.5),q,up,r,top,down,px,day,way,n);
  // Into the corners less light comes.
  float corner=smoothstep(0.,.10,solid(q+flat_*.10));
  vec3 c=it.own*mix(.80,1.,corner)+it.back*(SUN*max(dot(n,L),0.)*sun*.78+vec3(.026,.031,.044)*mix(.5,1.,corner)+vec3(.115,.120,.135)*LAMP*max(dot(n,-way),0.)*mix(.45,1.,corner)+blast(normalize(vNormalW))*.4);
  // A cut is never quite smooth. It leans a little this way and that, or a whole wall would go white at once.
  vec3 uneven=normalize(n+vec3(snoise(q*3.3),snoise(q*3.3+5.),snoise(q*3.3-7.))*.13);
  c+=SUN*it.gloss*pow(max(dot(reflect(way,uneven),L),0.),70.)*sun*.17;

  // The one that has been picked out is lit along its edges, and the rest stand back.
  if(uPick>.003){
    float in_=int(uPicked+.5)==k?1.:0.;float wide_=max(px*2.2,.0045);
#ifdef GAS
    // What has no edge gets none here either, only a soft light.
    if(int(uKinds[k]+.5)==BLUR_||int(uKinds[k]+.5)==METAL_)wide_=.07;
#endif

    float rim=in_*max(exp(-abs(r-top)/wide_),bottom>0.?exp(-abs(r-bottom)/wide_):0.);
    c*=mix(1.,mix(.50,1.10,in_),uPick);
    c+=vec3(1.,.93,.78)*rim*uPick*(wide_>.05?.16:.85);
  }

  // A tremor. Each layer on the way from the knock takes as long as it takes.
  if(uKnock.w>=0.){
    vec3 at=uKnock.xyz;float wet=0.,no=0.,age=uKnock.w,fade=exp(-age*.32);
    float first=crossing(at,q,wet);
    float push=bump((first-age)/.050)+.35*bump((first+.13-age)/.060);
    // The other half of it sways from side to side, which is slower, and which no liquid will carry.
    float sway=(1.-wet)*(bump((first*1.75-age)/.060)+.35*bump((first*1.75+.15-age)/.07));
    // And some comes back off whatever is in the middle.
    float echo=0.;
    if(uWhole>0.&&r>uWhole){vec3 hit=normalize(normalize(at)+up)*uWhole;echo=bump((crossing(at,hit,no)+crossing(hit,q,no)-age)/.050)*.45;}
    c+=(vec3(.80,.95,1.10)*(push+echo)+vec3(1.15,.80,.36)*sway)*fade*(.62+.4*dot(c,vec3(.33)));
  }
  gl_FragColor=vec4(c,1.);
  ${OUTPUT}
}
`;
