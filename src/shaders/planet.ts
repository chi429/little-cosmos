import { MAX_MOONS } from '../simulation/planetFactory';
import { NIGHT } from './lights';
import { NOISE, OUTPUT, RING } from './noise';
import { REEF } from './reef';
import { OPENING } from './opening';

/** uFlat is a world's height as a share of its width. Its poles lie flatter, so its normals lean towards them. */
export const FLATTEN = /* glsl */ `
uniform float uFlat;
#define TO_WORLD(n) (mat3(modelMatrix)*((n)/vec3(1.,uFlat*uFlat,1.)))
`;
/** Undoes the flattening of a world-space vector, so a squashed world can be treated as a ball again. */
const ROUNDED = /* glsl */ `
vec3 rounded(vec3 v){return v+uPole*dot(v,uPole)*(1./uFlat-1.);}
`;

/** Terrain as the player has set it. Scaling heights scales the sea with them, so coastlines stay put. */
export const TERRAIN = /* glsl */ `
uniform float uHeight,uSea;
#define SEA (uSea<-.5?-1.:.5+(uSea-.5)*uHeight)
/** What the player has shaped by hand, which lies on top; see sculpt.ts. */
uniform samplerCube uHand;uniform float uShaped;
#define HAND(d,lod) (uShaped>.5?textureLod(uHand,d,lod):vec4(0.))
/** The land as it formed, worn down to its broad shape where it has been smoothed. */
float formed(vec4 m,vec4 hand,vec3 d){return hand.g>.004?mix(m.r,textureLod(uMap,d,4.5).r,hand.g):m.r;}
float rawHeight(float ground,vec4 m,vec4 hand,float craterAmt){return .5+(ground-.5)*uHeight+m.b*craterAmt*(1.-hand.g)+hand.r;}
`;

/** How far shaped land stands out from the ball, in this direction. Needs TERRAIN and uLift. */
export const LIFTED = /* glsl */ `
float liftAt(vec3 d){
  vec4 m=textureLod(uMap,d,3.);vec4 hand=HAND(d,1.5);
  float h=max(rawHeight(formed(m,hand,d),m,hand,0.),SEA);
  // What was shaped by hand stands out even where the rest of the land does not.
  return uLift*(h-.5)+max(.1-uLift,0.)*(h-max(rawHeight(m.r,m,vec4(0.),0.),SEA));
}
`;

/**
 * Far from the star a graphics chip can't tell apart places as close together as two sides of a world. So everything
 * about a world is measured from its own centre: vWorld, uMoons and uBlast. uCenter only says which way the star is.
 */
export const EYE = /* glsl */ `
uniform mat4 modelViewMatrix;
/** Where the camera is, from the centre of what is being drawn. */
#define EYE (-(modelViewMatrix[3].xyz*mat3(viewMatrix)))
`;

/** Where plants grow, what colour they are there, and where it is too cold for them. The grass underfoot uses it too. Needs NOISE and its uniforms declared. */
export const PLANTS = /* glsl */ `
/** Land like that of a real world: 1 if it is, and how rusty its brighter ground is. */
uniform vec2 uLike;
vec3 plants(vec3 d,vec4 m,float raw,float sea,float grain,out float veg){
  float shore=sea<0.?0.:1.-smoothstep(0.,.24,raw-sea);
  float suit=clamp(.52*smoothstep(.18,.8,m.g)+.34*shore+.2*(1.-abs(d.y)),0.,1.);
  float edge=1.02-uLife*1.02;
  veg=smoothstep(edge-.05,edge+.09,suit)*(1.-smoothstep(.72,.86,raw))*smoothstep(0.,.06,uLife);
  // Deserts stay deserts.
  veg*=mix(1.,smoothstep(-.25,.30,m.g),uLike.x);
  vec3 forest=mix(vec3(.035,.115,.045),vec3(.17,.30,.085),smoothstep(.3,.72,m.g+grain*.07));
  vec3 petals=mix(vec3(.46,.12,.24),vec3(.95,.52,.60),smoothstep(.3,.78,m.g+grain*.1));
  float patchy=smoothstep(.34,.62,m.g*.55+suit*.45+snoise(d*7.+uSeed)*.12);
  vec3 green=mix(forest,petals,uBloom*patchy);
  return mix(green,mix(vec3(.018,.075,.105),vec3(.10,.27,.34),smoothstep(.3,.72,m.g+grain*.07)),uLantern*.85);
}
float icing(vec3 d,vec4 m,float raw,float isSea){
  float line=.88+(uTemp-20.)*.0165;
  // Ice worlds stay sealed until they pass freezing, then open from the equator.
  line=mix(line,min(line,-.25+.95*smoothstep(-5.,4.,uTemp)),uIce);
  float iceN=abs(d.y)+(m.g-.5)*.34+(raw-.5)*.3*(1.-isSea);
  return smoothstep(line-.03,line+.07,iceN)*max(smoothstep(0.,.18,uWater),uIce);
}
`;

/** Shadows of a world's moons on its face and its rings. Needs uRadius. */
export const MOON_SHADOW = /* glsl */ `
uniform vec4 uMoons[${MAX_MOONS}];uniform int uMoonCount;   // where each one is, and its radius
float moonShadow(vec3 at,vec3 L){
  float light=1.;
  for(int i=0;i<${MAX_MOONS};i++){
    if(i>=uMoonCount)break;
    vec3 v=uMoons[i].xyz-at;float along=dot(v,L);
    if(along<=0.||uMoons[i].w<1e-4)continue;
    float off=length(v-L*along)/uMoons[i].w;
    // The further a shadow falls, the softer its edge.
    float soft=.09+.055*along/uRadius;
    light*=1.-.94*smoothstep(1.+soft,1.-soft,off);
  }
  return light;
}
`;

/** Water in a colour of somebody's own choosing: pale in the shallows and dark where it is deep, as any water is. */
export const DYE = /* glsl */ `
uniform vec4 uDye;
vec3 dyed(vec3 water,float depth){
  vec3 own=mix(uDye.rgb*.80+.035,uDye.rgb*.40,smoothstep(0.,.10,depth));
  return mix(water,mix(own,uDye.rgb*.14,smoothstep(.08,.34,depth)),uDye.w);
}
`;

export const PLANET_VERTEX = /* glsl */ `
varying vec3 vObj;varying vec3 vWorld;varying vec3 vNormalW;
${FLATTEN}
void main(){
  vObj=position;
  vWorld=mat3(modelMatrix)*position;vNormalW=normalize(TO_WORLD(normal));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
`;

/** Landscapes the player has shaped also stand out from the edge of the world. */
export const SOLID_VERTEX = /* glsl */ `
varying vec3 vObj;varying vec3 vWorld;varying vec3 vNormalW;
uniform samplerCube uMap;uniform float uLift;
${FLATTEN}${TERRAIN}${LIFTED}
void main(){
  vObj=position;
  float lift=uLift>.0005||uShaped>.5?liftAt(position):0.;
  vec3 p=position*(1.+lift);
  vWorld=mat3(modelMatrix)*p;vNormalW=normalize(TO_WORLD(normal));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}
`;

export const TURNING = 'vec3 rotY(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);}';
export const COMMON = /* glsl */ `
precision highp float;
varying vec3 vObj;varying vec3 vWorld;varying vec3 vNormalW;
uniform samplerCube uMap;uniform float uTime,uSeed,uEncode,uDirect,uRings,uRadius,uAtmos,uTemp;
uniform vec3 uColor,uCenter,uPole,uSun;uniform vec4 uBlast;
#define SUN (vec3(1.,.955,.88)*uSun)
${EYE}${RING}${MOON_SHADOW}
${TURNING}
float ringShadow(vec3 L){
  if(uRings<.01)return 1.;
  float dn=dot(L,uPole);if(abs(dn)<1e-3)return 1.;
  float t=-dot(vWorld,uPole)/dn;if(t<0.)return 1.;
  float r=length(vWorld+L*t)/uRadius;
  float form=mix(1.,uWreck.w*min(1.,uWreck.z/6.),fresh((r-RING_IN)/(uRingOut-RING_IN)));
  return 1.-.78*uRings*form*ringDensity(r,uSeed);
}
/** Light from a moon breaking up nearby. */
vec3 blast(vec3 N){
  if(uBlast.w<.003)return vec3(0.);
  vec3 to=uBlast.xyz-vWorld;float d=length(to);float q=d/uRadius;
  return vec3(1.,.62,.32)*uBlast.w*1.7*max(dot(N,to/d),0.)/(.3+q*q);
}
`;

/**
 * Down in thick air, anything this far off is as hidden as the ground is from space, in the world's radii. Worlds here
 * are small, and this is a little past the horizon: what is underfoot stays plain to see.
 */
export const HAZE_FAR = 0.7;

export const SOLID_FRAGMENT = /* glsl */ `
${COMMON}
uniform mat4 modelMatrix;
uniform float uDwarf,uHeart;
uniform float uWater,uLife,uBloom,uIce,uAurora,uReef,uCloudy,uFloat;
uniform float uPeaks,uStrata,uVents,uSand,uLift;
/** A lamp to work by: which way it shines from, and how bright it is, 0-1. */
uniform vec4 uLamp;
/** The sculpting tool: where it is over the world, and how far it reaches. */
uniform vec4 uTool;
/** How far clouds have parted for somebody standing underneath them, 0-1. */
uniform float uClear;
/** Where something has come down out of the sky, and how hot the ground still is there. */
uniform vec4 uEmber;
/** What the palest ground of a real world is made of, and what the darkest is stained with. */
uniform vec3 uPale,uStain;
/** How far thick air hides the ground, 0-1, and what colour its haze is; see haze.ts. */
uniform float uVeil;uniform vec3 uMurk;
const float HAZE_FAR=${HAZE_FAR.toFixed(2)};
${DYE}${FLATTEN}${TERRAIN}${NOISE}${NIGHT}${PLANTS}${REEF}
float craterAmt;float sea;
/** Whatever is seen through haze is blurred by it: this many times coarser, each one twice the last. */
float blur;
float heightAt(vec3 d,float lod){
  vec4 m=textureCube(uMap,d,blur);vec4 hand=HAND(d,lod);
  return rawHeight(formed(m,hand,d),m,hand,craterAmt);
}

${OPENING}
void main(){
  if(TAKEN_AWAY(vObj))discard;
  vec3 d=normalize(vObj);
  vec3 L=normalize(-uCenter-vWorld);vec3 V=normalize(EYE-vWorld);vec3 N=normalize(vNormalW);
  if(uLamp.w>.001)L=normalize(mix(L,uLamp.xyz,uLamp.w)+vec3(0.,.01,0.));
  // ---- thick air
  // From above, there is most of it to look through at the edge of the world. From down in it, what is underfoot is
  // plain to see, and the further off anything is, the less of it shows. It parts for somebody at work on the land, as clouds do.
  float veil=uVeil*(1.-.94*uLamp.w),through=1.;
  if(veil>.001)through=exp(-veil*2.3*min(pow(length(EYE-vWorld)/(uRadius*HAZE_FAR),2.),1./max(dot(N,V),.18)));
  blur=(1.-through)*5.2;
  vec4 m=textureCube(uMap,d,blur);
  float px=length(fwidth(d));
  float lod=max(0.,log2(px*float(textureSize(uHand,0).x)*.64))+blur;
  vec4 hand=HAND(d,lod);
  float wet=smoothstep(0.,.35,uWater);
  // On volcanic worlds that channel holds lava instead.
  craterAmt=mix(.52,.03,wet)*(1.-.45*uAtmos)*min(uHeight,1.5)*(1.-.92*uVents);
  sea=SEA;
  float raw=rawHeight(formed(m,hand,d),m,hand,craterAmt);
  // Down on the ground there is more to see: 1 where a pixel is small enough to show it.
  float close=uClear*smoothstep(.0045,.0010,px);
  float fine=0.,even=raw;
  if(close>.01){
    fine=snoise(d*240.+uSeed)*.5+snoise(d*760.)*.35*smoothstep(.0016,.0004,px)+snoise(d*2300.)*.3*smoothstep(.0005,.00012,px);
    raw+=fine*.011*close*smoothstep(.05,.0,abs(raw-sea));
  }
  float h=max(raw,sea);

  // Dwarf planets carry one great heart of frost, which melts if they warm up.
  vec3 hz=vec3(cos(uHeart),0.,sin(uHeart));
  vec2 hp=vec2(dot(d,vec3(hz.z,0.,-hz.x)),d.y)*2.05+(vec2(m.g,m.a)-.5)*.17+vec2(0.,.05);
  float ha=dot(hp,hp)-1.;
  float heart=smoothstep(.05,-.04,ha*ha*ha-hp.x*hp.x*hp.y*hp.y*hp.y)*step(0.,dot(d,hz))
    *uDwarf*smoothstep(5.,-55.,uTemp)*(1.-wet);

  // Close-up grain, faded out before it can alias.
  float grain=(snoise(d*46.+uSeed)*smoothstep(.02,.004,px)+.6*snoise(d*110.)*smoothstep(.008,.0018,px))*through;

  vec3 T=normalize(cross(abs(d.y)>.98?vec3(1.,0.,0.):vec3(0.,1.,0.),d));vec3 B=cross(d,T);
  float e=max(.0042,px);
  vec2 round_=vec2(heightAt(normalize(d+T*e),lod),heightAt(normalize(d+B*e),lod));
  vec2 g=(max(round_,vec2(sea))-h)/e;
  float shaped=max(clamp(uLift*14.,0.,1.),smoothstep(.01,.10,abs(hand.r)));
  float relief=mix(mix(.2,.075,wet),mix(.24,.17,wet),shaped)*(1.-.5*uDwarf*(1.-shaped))*(1.-.85*heart);
  vec3 nO=normalize(d-(T*g.x+B*g.y)*relief);
  vec3 n=normalize(TO_WORLD(nO));

  // ---- bare ground
  vec3 deep=uColor*vec3(.40,.34,.34);
  vec3 high=mix(uColor,vec3(.93,.87,.79),.42);
  float rel=clamp(raw,0.,1.);
  vec3 land=mix(deep,uColor,smoothstep(.28,.52,rel));
  land=mix(land,high,smoothstep(.54,.82,rel)*(1.-.55*uLike.x));
  land=mix(land,land*vec3(1.22,.92,.72),smoothstep(.45,.8,m.g)*.75*mix(1.,uLike.y,uLike.x));
  land*=mix(.72,1.18,smoothstep(.2,.8,m.g))*(1.+.13*grain);
  land*=1.+m.b*craterAmt*1.8*(1.-hand.g);
  land*=1.+min(hand.a,0.)*.34;

  // ---- what each kind of land is made of
  float layer=.5+.5*sin(raw*105.+m.g*6.);
  land=mix(land,land*mix(vec3(.58,.46,.42),vec3(1.34,1.10,.92),layer),uStrata*smoothstep(.60,.52,raw)*.85*(1.-.75*uLike.x));
  vec3 sand=mix(uColor*vec3(.62,.55,.52),mix(uColor,vec3(1.,.88,.68),.38),smoothstep(.36,.66,rel));
  land=mix(land,sand*(1.+.05*grain),uSand*.85);
  land=mix(land,land*vec3(.40,.35,.37),max(uVents*smoothstep(.46,.72,raw)*(1.-hand.g),smoothstep(0.,.22,hand.b))*.75);

  // ---- the palest and the darkest places of a real world
  if(uLike.x>.5){
    land*=mix(vec3(1.),uStain,smoothstep(.10,-.75,m.g)*(1.-hand.g));
    land=mix(land,uPale*(.80+.30*m.r+.05*grain),smoothstep(.95,1.75,m.g)*.92);
  }

  // ---- dwarf planets: rusty highlands around the pale heart
  land=mix(land,land*vec3(.50,.32,.27),smoothstep(.42,.66,m.g)*uDwarf*.9);
  land=mix(land,vec3(.80,.72,.62)*(.80+.34*m.r+.06*grain),heart*.95);

  // ---- heat
  float hot=smoothstep(42.,125.,uTemp);
  land=mix(land,land*vec3(1.02,.66,.50)+vec3(.035,.004,0.),hot*.7);
  float vein=smoothstep(.045,0.,abs(m.g-.47))*smoothstep(.5,.3,raw);
  vec3 lava=vec3(2.6,.62,.10)*vein*smoothstep(88.,150.,uTemp)*(.75+.25*sin(uTime*.8+m.r*30.));

  // ---- life
  float lat=abs(d.y);
  float veg;vec3 green=plants(d,m,raw,sea,grain,veg);
  land=mix(land,green*(1.+fine*.55*close),veg*.94);
  float cap=max(uPeaks,hand.a)*smoothstep(.66,.78,raw+(m.g-.5)*.16)*smoothstep(32.,8.,uTemp);
  land=mix(land,vec3(.84,.88,.93),cap*.92);

  // ---- sea
  float isSea=sea<0.?0.:smoothstep(mix(-.004,-.0006,close),mix(.006,.0012,close),sea-raw);
  float depth=sea-raw;
  vec3 water=mix(vec3(.055,.34,.40),vec3(.012,.115,.24),smoothstep(0.,.10,depth));
  water=mix(water,vec3(.004,.035,.105),smoothstep(.08,.34,depth));
  water=mix(water,vec3(.05,.24,.20),uLife*.35*smoothstep(.09,0.,depth));
  water=mix(water,mix(vec3(.020,.16,.42),vec3(.003,.018,.12),smoothstep(0.,.20,depth)),uLantern*.8);
  water=dyed(water,depth);
  // Around a reef it is so clear that the bottom shows: pale over sand, and bright wherever coral has grown.
  vec3 fluor=vec3(0.);
  if(uReef>.01){
    float to=sea-even+snoise(d*8.+uSeed)*.007+snoise(d*27.)*.0035+snoise(d*80.)*.0016*close;
    // How far it is from here to the edge, whether the bottom drops away steeply or not.
    float brink=abs(to-REEF_EDGE+.004+.0015*sin(uTime*.5+m.a*40.))/max(length(round_-even)/e,.35);
    if(isSea>.001){
      vec3 lagoon=mix(vec3(.50,.88,.74),vec3(.050,.60,.62),smoothstep(0.,.040,depth));
      lagoon=mix(lagoon,vec3(.018,.42,.56),smoothstep(.036,REEF_EDGE,to));
      lagoon=mix(lagoon,vec3(.007,.125,.36),smoothstep(REEF_EDGE,REEF_EDGE+.018,to));
      lagoon=mix(lagoon,vec3(.003,.040,.16),smoothstep(REEF_EDGE+.015,.28,depth));
      lagoon=dyed(lagoon,max(to,0.)*1.6);
      float alive=garden(d,m.g,depth);
      if(alive>.004){
        vec2 one=heads(d*38.);
        // From far off a garden is one cloud of colour, with only a hint of what it is made of.
        vec3 hue=coralHue(d,one.y);float solid=mix(.84,1.,smoothstep(1.25,.70,one.x));float dome=1.-.34*min(one.x*one.x,1.4);
        float near_=smoothstep(.0034,.0010,px);
        if(near_>.01){
          // Every head is made of smaller ones.
          vec2 two=heads(d*150.+3.);
          hue=mix(hue,coralHue(d,mix(one.y,two.y,.42)),near_);dome=mix(dome,(1.-.62*two.x*two.x)*(1.-.2*one.x),near_*.85);
          solid=mix(solid,smoothstep(1.25,.85,one.x)*smoothstep(1.2,.7,two.x),near_);
        }
        float show=alive*solid;
        // Red is the first thing that water takes away.
        hue*=exp(-depth*vec3(6.,5.,2.));
        lagoon=mix(lagoon,mix(hue*max(dome,.25)*mix(1.05,.86,near_),lagoon,mix(.0,.04,near_)+mix(.20,.34,near_)*smoothstep(.02,REEF_EDGE,depth)),show);
        fluor=hue*show*max(dome,.2);
      }
      // Waves break along its edge.
      float line=max(.0025,px*1.3);
      float surf=smoothstep(line,line*.2,brink)*smoothstep(-.35,.25,snoise(d*19.+vec3(0.,uTime*.03,0.)));
      if(close>.01)surf*=mix(1.,smoothstep(-.55,.35,snoise(d*170.+vec3(uTime*.05,0.,0.))),close*smoothstep(.0045,.0015,px));
      lagoon=mix(lagoon,vec3(.86,.95,.94),surf*mix(.42,.80,close));
      water=mix(water,lagoon,uReef);
    }
  }
  float beach=(1.-isSea)*(sea<0.?0.:smoothstep(mix(.022,.036,uReef),.004,raw-sea));
  land=mix(land,mix(uColor,mix(vec3(.86,.76,.56),vec3(.97,.91,.78),uReef),.65)*(1.+fine*.16*close),beach*mix(mix(.55,.86,uReef),.86,close)*(1.-hot));
  if(close>.01&&sea>0.){
    // Sand is darker where a wave has just been, and light runs in nets over the shallows.
    float swash=.5+.5*sin(uTime*.55+snoise(d*9.)*3.);
    land*=1.-.34*close*smoothstep(.0045+.004*swash,.001,raw-sea)*beach;
    float net=pow(1.-abs(snoise(d*210.+vec3(uTime*.16,0.,uTime*.11))),5.)*smoothstep(.0016,.0005,px);
    water+=mix(vec3(.10,.26,.24),uDye.rgb*.4+.06,uDye.w)*net*close*smoothstep(.075,.008,depth);
    float lace=snoise(d*330.+vec3(0.,uTime*.10,0.))*.5+fine*.6;
    float foam=smoothstep(.010,.0,abs(depth-.001-.007*swash)-.0022*lace)*.8+.5*smoothstep(.0045,.0008,depth);
    water=mix(water,vec3(.86,.94,.95),clamp(foam*smoothstep(-.5,.45,lace),0.,1.)*close*.85*(1.-hot));
  }
  vec3 col=mix(land,water,isSea);
  // Vents glow whatever the weather, but not from under the sea.
  float vent=max(uVents*smoothstep(.30,.85,-m.b)*(1.-hand.g),smoothstep(.30,.85,hand.b))*(1.-isSea);
  lava+=mix(vec3(1.3,.14,.02),vec3(3.6,1.15,.20),vent)*vent*(.78+.22*sin(uTime*.7+m.g*26.));

  // ---- ice
  float moist=max(smoothstep(0.,.18,uWater),uIce);
  float frost=smoothstep(-10.,-75.,uTemp)*.45*(1.-moist)*(1.-.75*uDwarf);
  float ice=icing(d,m,raw,isSea);
  // Close up, snow lies in drifts with an edge to them.
  ice=mix(ice,smoothstep(.40,.56,ice+fine*.34),close);
  float crack=smoothstep(.022,.0,abs(m.g-.5))+.6*smoothstep(.014,.0,abs(m.a-.52));
  vec3 iceCol=mix(vec3(.23,.46,.60),vec3(.74,.84,.89),smoothstep(.36,.66,h+m.b*.12+grain*.02));
  iceCol=mix(iceCol,iceCol*mix(vec3(1.),uColor,.7)*1.06,uIce);
  iceCol=mix(iceCol,vec3(.10,.33,.47),crack*.6*mix(1.,.5*(1.-close),1.-isSea));
  iceCol*=1.+fine*.22*close;
  col=mix(col,iceCol,clamp(ice+frost*smoothstep(.35,.7,m.g),0.,1.));

  // ---- clouds and their shadows
  vec3 LO=normalize((L*mat3(modelMatrix))/vec3(1.,uFlat*uFlat,1.));
  float cover=uCloudy;
  float th=mix(.98,.50,cover);
  float drift=uTime*.008;
  float c1=0.,cs=0.,cloud=0.,cloudShade=0.;
  if(uClear<.995){
  c1=textureCube(uMap,rotY(d,drift),blur).a;
  float c2=textureCube(uMap,rotY(d,-drift*.6+2.1),blur).g;
  vec3 dc=rotY(d,drift);
  float wisp=snoise(dc*vec3(13.,19.,13.)+c1*3.)*.055*smoothstep(.05,.012,px)+snoise(dc*vec3(34.,48.,34.)+c1*5.)*.032*smoothstep(.02,.005,px);
  cloud=smoothstep(th-.05,th+.36,c1*.86+c2*.17+wisp)*smoothstep(0.,.1,cover);
  cloud*=.55+.45*smoothstep(.1,.7,cloud);
  cs=textureCube(uMap,rotY(normalize(d+LO*mix(.03,.045,uFloat)),drift),blur).a;
  cloudShade=smoothstep(th,th+.34,cs*.86+c2*.17)*cover;
  // Those that float are drawn over the world, and only their shadows are here.
  cloud*=1.-uFloat;
  // Clouds part for someone at work on the land.
  cloud*=1.-.88*uLamp.w;cloudShade*=1.-uLamp.w;
  cloud*=1.-uClear;cloudShade*=1.-uClear;
  }

  // ---- light
  float nl=dot(n,L);float nlG=dot(N,L);
  float soft=.10+.16*uAtmos;
  float day=max(0.,nl)*smoothstep(-soft*.4,soft,nlG);
  float glowDay=smoothstep(-soft,soft*1.6,nlG);
  float shade=ringShadow(L)*moonShadow(vWorld,L);
  vec3 lit=col*(SUN*day*1.85*shade*(1.-.55*cloudShade)*mix(1.,.42,veil)+vec3(.010,.014,.024)*(1.+uAtmos)+.10*uLamp.w);
  // Under haze the star is dimmer, and what light there is comes from the whole sky.
  lit+=col*uMurk*SUN*glowDay*shade*.34*veil;
  // Standing on it, a whole sky lights whatever the star doesn't reach.
  lit+=col*vec3(.055,.085,.140)*glowDay*close*min(1.,uAtmos*2.2);
  // And where nothing lives, starlight does at night, just enough to see where you are going.
  lit+=col*vec3(.070,.098,.155)*(.55+.45*dot(n,N))*smoothstep(.06,-.16,nlG)*close*(1.-uLife);
  vec3 H=normalize(L+V);
  vec3 nSea=normalize(N+(snoise(d*70.+uTime*.05)*.012)*T);
  if(close>.01&&isSea>.01){
    // Ripples, and the sky lying on the water further out.
    vec3 q=d*170.;float far=smoothstep(.0022,.0006,px);
    vec2 rip=vec2(snoise(q+vec3(uTime*.35,0.,0.)),snoise(q+vec3(9.,uTime*.31,4.)))*.055
      +vec2(snoise(q*3.1+vec3(0.,uTime*.7,2.)),snoise(q*3.1+vec3(5.,0.,uTime*.64)))*.05*far;
    nSea=normalize(N+(T*rip.x+B*rip.y)*close);
    float skim=pow(1.-max(dot(nSea,V),0.),4.);
    lit+=(mix(vec3(.05,.12,.30),vec3(.16,.34,.66),smoothstep(-.1,.7,nlG))*skim*.7+col*(rip.x+rip.y)*1.1)*glowDay*isSea*(1.-ice)*close*min(1.,uAtmos*2.2);
  }
  float spec=pow(max(dot(nSea,H),0.),160.)*.85+pow(max(dot(nSea,H),0.),22.)*.12;
  lit+=SUN*spec*isSea*(1.-ice)*day*shade*(1.-cloud)*(1.-.85*uLamp.w);
  float cl=smoothstep(-soft,.75,nlG+(c1-cs)*.55);
  vec3 cloudCol=mix(vec3(.90,.62,.45),vec3(1.),smoothstep(0.,.35,nlG))*SUN*cl*1.28*shade+vec3(.006,.009,.016);
  lit=mix(lit,cloudCol,cloud*.93);
  if(uEmber.w>.003){
    float off=distance(d,uEmber.xyz);
    if(off<.24){
      // Melted at the bottom, and glowing through the cracks further up.
      float n1=snoise(d*64.+3.),n2=snoise(d*171.);
      float melt=smoothstep(.034,.004,off+n1*.010+n2*.004);
      float cracks=smoothstep(.13,.0,abs(n1*.7+n2*.3))*smoothstep(.070,.018,off+n2*.006);
      lava+=(vec3(3.,.95,.17)*melt*melt+vec3(2.2,.36,.05)*max(cracks,melt*.6))*uEmber.w*(.86+.14*sin(uTime*.9+n1*7.));
      vec3 up=normalize(TO_WORLD(uEmber.xyz*.998-d));
      lit+=col*vec3(1.,.42,.13)*uEmber.w*(.30+.70*max(dot(n,up),0.))*exp(-off*off*230.)*.9;
    }
  }
  lit+=lava*(1.-cloud);
  lit+=mix(col,vec3(.9),cloud)*blast(n);

  // ---- night on a living world
  float night=smoothstep(.06,-.16,nlG);
  if(night>.001&&uLife>.01){
    float clear=1.-.86*cloud;
    float open_=isSea*(1.-ice);
    // Starlight, enough to tell land from water.
    lit+=(mix(land,mix(vec3(.02,.06,.11),uDye.rgb*.14,uDye.w),open_)*vec3(.012,.019,.031)+vec3(.0008,.0017,.0036)*(1.+open_))*night*uLife*clear*(1.+4.*close);
    // Waves glimmer where they break.
    lit+=mix(vec3(.02,.30,.34),vec3(.34,.16,.34),uBloom)*open_*smoothstep(.030,.0,depth)*night*uLife*mix(.045,.16,uLantern)*clear;
    // Some corals shine by themselves once it is dark.
    lit+=fluor*open_*night*uLife*uReef*clear*(.10+.05*sin(uTime*.7+m.g*50.));
    if(uTouches>0)lit+=seaGlow(d,px)*open_*night*uLife*clear;
    if(uLights>.001||uFirst[0].w>.001){
      // Nobody lives on the ice caps, but when a whole world freezes its lamps shine on through the frost until they go out.
      float frozen=smoothstep(0.,-14.,uTemp);
      float dry=(1.-isSea)*mix((1.-ice)*(1.-cap),1.-smoothstep(.5,.72,abs(d.y)),frozen)*(1.-smoothstep(.80,.9,raw));
      vec3 shine;
      // From right beside one, a lamp is only a glow on the ground.
      vec3 lamps=lamplight(d,m,raw-sea,min(px,.02),shine)*dry*(1.-.86*close);shine*=1.-.6*close;
      // At the very edge a pixel spans too much ground to say which lamps it holds.
      float seen=smoothstep(.03,.16,dot(N,V));
      lamps*=seen; shine*=seen;
      // Cloud hides the lamps under it, and glows with them where it is thin.
      lit+=(lamps*(clear+vec3(.22,.16,.11)*cloud)+shine*(1.-.7*cloud))*night;
    }
  }

  // ---- air
  vec3 air=mix(vec3(.30,.55,1.),vec3(1.,.48,.22),hot);
  air=mix(air,vec3(.62,.86,1.),uIce*.6);air=mix(air,vec3(.78,.60,1.),uBloom*.45);air=mix(air,vec3(.42,.95,.78),uAurora*.45);air=mix(air,vec3(.34,.86,1.),uReef*.55);

  // ---- thick air: what is left to see is the top of the haze, with next to nothing on it, lit softly right round to the edge of night
  if(veil>.001){
    vec3 dw=rotY(d,drift*1.6);
    // Faint streaks, drawn out along the wind and bent towards the poles.
    float streak=textureCube(uMap,normalize(vec3(dw.x,dw.y*3.4+abs(dw.x)*.55,dw.z)),2.6).a-.5;
    vec3 top=uMurk*(1.+.20*streak-.07*smoothstep(.55,.95,lat))*(SUN*smoothstep(-.32,.88,nlG)*1.18*shade+vec3(.012,.016,.026));
    lit=mix(top,lit,through);
    air=mix(air,uMurk,min(1.,veil*1.4)*.8);
  }

  // ---- aurora: folded curtains around both poles, brightest at night
  if(uAurora>.01){
    float fold=snoise(vec3(d.xz*2.3,uTime*.035+d.y))*.075+snoise(vec3(d.xz*6.5,uTime*.06))*.022;
    float up=lat-.60-fold;
    float curtain=smoothstep(-.012,.012,up)*exp(-max(up,0.)*9.);
    float up2=lat-.78-fold*.7;
    curtain+=.7*smoothstep(-.01,.01,up2)*exp(-max(up2,0.)*14.);
    float rays=.6+.4*snoise(vec3(normalize(d.xz+1e-4)*15.,uTime*.14));
    float swell=.65+.35*snoise(vec3(normalize(d.xz+1e-4)*1.6,uTime*.07+5.));
    vec3 veil=mix(vec3(.10,1.,.52),vec3(.62,.26,1.),smoothstep(.02,.19,up));
    lit+=veil*curtain*rays*swell*uAurora*mix(1.7,.36,smoothstep(-.15,.38,nlG));
  }

  // The less air there is in between, the less of it shows.
  float fres=pow(1.-clamp(dot(N,V),0.,1.),3.2)*smoothstep(0.,1.2,length(EYE-vWorld)/uRadius);
  lit=mix(lit,air*glowDay*1.15,clamp(fres*uAtmos*1.15,0.,.85));
  float dusk=exp(-pow(nlG/.16,2.));
  lit+=vec3(.75,.26,.09)*dusk*uAtmos*.022;

  if(uTool.w>.001){
    float away=length(d-uTool.xyz);float line=max(px*1.6,uTool.w*.028);
    float mark=smoothstep(line,line*.35,abs(away-uTool.w));
    lit=mix(lit,vec3(1.,.86,.55)*1.1,mark*.85)+vec3(.05,.042,.026)*smoothstep(uTool.w,uTool.w*.9,away);
  }
  gl_FragColor=vec4(lit,1.);
  ${OUTPUT}
}
`;

/**
 * What colour a giant is, looking this way from its centre. `mu` is 1 where it is seen face on. Also says how light the
 * band is there, what the map holds, and how far its clouds are soot over a furnace. Needs TURNING, SKIN(map, way) to
 * read the map with, and FRAY(m, way) for whatever is too small for the map: it may change what was read, and gives how
 * light or dark the small clouds are there.
 */
export const GAS_LOOK = /* glsl */ `
uniform float uFurnace,uMethane,uPearl;
/** What its clouds are laid out by, which is its own seed until somebody shuffles them. */
uniform float uSky;
/** How many stripes it has, how far they stand out, how far the wind has stirred them and how stormy it is: 1 is as it formed. */
uniform vec4 uWeather;
/** Colours somebody gave its dark stripes and its storms, and how far each has taken. */
uniform vec4 uBelt,uSpot;
/** How far its storms lie in pale hollows of their own, as Jupiter's great red one does. */
uniform float uHollow;
/** 0 for a giant as dark as coal, whose palest clouds are dark as well, or it would come out striped like a zebra. */
float paleness(){return smoothstep(.012,.06,dot(uColor,vec3(.2126,.7152,.0722)));}
float hash1(float n){return fract(sin(n*78.233+uSky)*43758.5453);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(hash1(i),hash1(i+1.),f);}
vec3 gasLook(vec3 d,samplerCube map,float mu,out float band,out vec4 m,out float heat){
  m=SKIN(map,d);
  float small=FRAY(m,d);
  vec4 m2=SKIN(map,rotY(d,uTime*.006*(1.+d.y)));
  float bold=uWeather.y,stir=uWeather.z;
  float mixv=mix(m.r,m2.r,.35);
  float y=(d.y+(mixv*.055+m.g*.012)*stir)*uWeather.x;
  band=.62*n1(y*7.5)+.27*n1(y*17.+4.)+.11*n1(y*41.+9.);
  band=smoothstep(.22,.78,band+((m2.g)*.13+m.r*.07)*stir);
  // Bolder stripes are darker and lighter than they were, but no harder at the edge, where they would look cut out.
  float faint=min(bold,1.),deep=max(bold-1.,0.);
  band=mix(.5,band,faint);
  band=mix(band,smoothstep(.14,.86,band),deep);
  vec3 dark=mix(uColor*vec3(.56,.36,.25)*(1.-.34*deep),uBelt.rgb,uBelt.w);
  vec3 light=mix(uColor*1.6,mix(uColor,vec3(.98,.90,.76),.62),paleness());
  vec3 col=mix(dark,uColor,smoothstep(0.,.5,band));
  col=mix(col,light,smoothstep(.42,1.,band));
  col=mix(col,col*vec3(1.16,.84,.66),smoothstep(.5,.8,n1(y*5.+20.))*.55*min(bold,1.)*(1.-uBelt.w));
  // A storm of somebody's own colour is that colour right through, with only a pale eye. On a world made stormier than
  // it formed, they are a deeper red than its stripes, as Jupiter's great one is, or nobody would find them.
  float more=clamp(uWeather.w-1.,0.,1.),plain=max(uSpot.w,more);
  col=mix(col,light,clamp(-m.b*2.6,0.,1.)*.92*uHollow);
  vec3 spot=mix(uColor*mix(vec3(.92,.50,.34),vec3(.86,.29,.15),more),uSpot.rgb,uSpot.w);
  col=mix(col,mix(spot,light,smoothstep(.3,1.1,m.b)*(1.-.9*uSpot.w)*(1.-.5*more)),clamp(mix(abs(m.b),max(m.b,0.),uHollow)*mix(1.,1.5,plain),0.,1.)*mix(.62,.94,max(uSpot.w,.75*more)));
  col*=.94+.12*m.a+m.g*.10;
  col*=1.+small*mix(.18,.12,band);
  col=mix(col,uColor*vec3(.62,.66,.72),smoothstep(.74,.98,abs(d.y))*.6);

  // ---- ice giants: calm blue haze, white streaks and one dark storm
  vec3 calm=mix(mix(uColor*vec3(.30,.52,.80),uBelt.rgb,uBelt.w),mix(uColor,vec3(.70,.92,1.),.22),smoothstep(.1,1.1,band*.62+.12+m.r*.4));
  calm=mix(calm,mix(uColor*vec3(.10,.17,.34),uSpot.rgb,uSpot.w),clamp(m.b,0.,1.)*.85);
  float streaks=smoothstep(.08,.55,m.g)*smoothstep(.14,.46,m2.r)*smoothstep(.9,.6,abs(d.y));
  calm=mix(calm,vec3(.92,.98,1.),streaks*.8*min(stir,1.));
  calm=mix(calm,mix(uColor,vec3(.88,1.,1.),.42),smoothstep(.6,.98,abs(d.y))*.28);
  col=mix(col,calm,uMethane);

  // ---- pearl giants: a thin film of cloud that splits the light, like the inside of a shell
  float film=mu*1.25+band*.34+m.r*.30+m.g*.16+d.y*.45;
  vec3 nacre=.5+.5*cos(6.2831853*(film+vec3(0.,.36,.70)));
  vec3 shell=mix(uColor,mix(uColor,nacre,.62)*1.12,.72)*(.80+.26*band);
  shell=mix(shell,vec3(1.,.98,.95),smoothstep(.55,1.05,band)*.34);
  shell=mix(shell,uBelt.rgb,(1.-band)*.55*uBelt.w);
  shell=mix(shell,uSpot.rgb,clamp(abs(m.b),0.,1.)*.75*uSpot.w);
  col=mix(col,shell,uPearl);

  // ---- hot Jupiters: soot-dark cloud over a glowing furnace
  heat=uFurnace*smoothstep(35.,95.,uTemp);
  col=mix(col,uColor*mix(.18,.62,band)*(1.+m.g*.5),heat);
  return col;
}
`;

/** Its clouds are deeper than they look: the ball of them sinks out of sight as somebody comes down into the real thing. */
export const GAS_VERTEX = PLANET_VERTEX.replace('void main(){', 'uniform float uSink;\nvoid main(){').replace('vec4(position,1.)', 'vec4(position*(1.-uSink),1.)');
export const GAS_FRAGMENT = /* glsl */ `
${COMMON}${NOISE}
#define SKIN(m,d) textureCube(m,d)
uniform float uSink;
/** How far haze hides its clouds, 0-1; see haze.ts. */
uniform float uVeil;
/**
 * The eddies and threads between the points of the map, which is far too coarse to be looked at from close by. Large ones
 * stir the map itself, and carry smaller ones along with them. Each is gone before it is smaller than a pixel.
 */
float fray(inout vec4 m,vec3 d){
  // Nobody sees it once the ball is under real clouds.
  float px=length(fwidth(d));float near_=smoothstep(.018,.006,px)*smoothstep(.095,.06,uSink);
  if(near_<.01)return 0.;
  vec3 o=vec3(uSeed*.71,-uSeed*.37,uSeed*.19);
  // The wind blows along the bands.
  vec3 east=normalize(vec3(-d.z,0.,d.x)+1e-5),north=cross(d,east);
  vec3 q=d*vec3(15.,30.,15.)+vec3(m.r,m.g,m.a)*2.2+o;
  float e1=snoise(q),e2=snoise(q*1.9+vec3(e1,-e1,e1)*.8+31.);
  vec3 stir=east*(e1*.020+e2*.011)+north*(e2*.011-e1*.006);
  m=mix(m,textureLod(uMap,normalize(d+stir),max(0.,log2(px*float(textureSize(uMap,0).x)*.35))),near_);
  vec3 p=(d+stir*2.4)*vec3(40.,92.,40.)-o;
  float a=snoise(p);
  float b=snoise(p*2.2+vec3(a,e2,-a)*1.3)*smoothstep(.0085,.0032,px);
  float c=px>.0042?0.:snoise(p*4.9+vec3(b,a,-b)*1.5)*smoothstep(.0042,.0014,px);
  // Threads, along the folds between one eddy and the next.
  float thread=(1.-abs(e2+a*.35))*.6+(1.-abs(a+b*.4))*.4-.66;
  m.r+=(a*.060+b*.045+c*.030)*near_;
  m.g+=(e2*.10+a*.085+b*.065+c*.045)*near_;
  // Some places are calm, and others churn.
  float churn=smoothstep(-.5,.7,e1+m.r*1.4);
  return (thread+a*.30+b*.26+c*.20)*mix(.30,1.,churn)*near_;
}
#define FRAY(m,d) fray(m,d)
${GAS_LOOK}${OPENING}
void main(){
  if(TAKEN_AWAY(vObj))discard;
  vec3 d=normalize(vObj);
  vec3 L=normalize(-uCenter-vWorld);vec3 V=normalize(EYE-vWorld);vec3 N=normalize(vNormalW);
  float mu=clamp(dot(N,V),0.,1.),band,heat;vec4 m;
  vec3 col=gasLook(d,uMap,mu,band,m,heat);
  // Haze high above its clouds hides them, and most of all towards the edge, where there is more of it to look through.
  if(uVeil>.001){
    float through=exp(-uVeil*1.7/max(mu,.2));
    vec3 pale=mix(uColor,mix(vec3(.98,.92,.80),vec3(.80,.95,1.),uMethane),.36)*(.985+.03*band);
    col=mix(pale,col,through);heat*=mix(.45,1.,through);
  }

  float nl=dot(N,L);
  float day=smoothstep(-.10,1.05,nl)*1.18;
  float shade=ringShadow(L)*moonShadow(vWorld,L);
  vec3 lit=col*(SUN*day*1.22*shade+vec3(.010,.012,.02))*mix(.55,1.,pow(mu,.55));
  lit+=col*blast(N);
  float deep=clamp((1.-band)*.52+m.r*.62+m.g*.55+m.b*.18+.12,0.,1.);
  vec3 ember=mix(vec3(.16,.008,.003),vec3(1.15,.13,.018),smoothstep(.05,.6,deep));
  ember=mix(ember,vec3(2.7,.92,.20),smoothstep(.52,1.,deep));
  lit+=ember*mix(.24,1.,smoothstep(-.55,.8,nl))*heat*mix(.55,1.,mu);
  vec3 air=mix(uColor,mix(vec3(1.,.86,.66),vec3(.72,.94,1.),uMethane),.5);
  air=mix(air,vec3(1.5,.42,.12),heat);
  lit+=air*pow(1.-mu,3.)*smoothstep(-.12,.4,nl)*.42*uAtmos*mix(.5,1.,shade);
  lit+=vec3(.7,.25,.08)*exp(-pow(nl/.14,2.))*.05*(1.-uMethane)*mix(.2,1.,paleness());
  gl_FragColor=vec4(lit,1.);
  ${OUTPUT}
}
`;

/** Glow outside the limb, from how close each view ray passes to the world. */
export const ATMOSPHERE_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vWorld;
uniform vec3 uCenter,uAir,uPole;uniform float uRadius,uShell,uDensity,uEncode,uFlat,uOpen,uShut;
/** How hazy the air is, 0-1, and the colour of its haze; see haze.ts. */
uniform float uVeil,uRim;uniform vec3 uMurk;
${EYE}${ROUNDED}
void main(){
  vec3 V=normalize(rounded(vWorld-EYE));
  vec3 oc=rounded(-EYE);
  float ahead=dot(oc,V);
  // Looking up from inside the air, what is thickest is right here, and thins towards the top of the sky.
  vec3 off=max(ahead,0.)*V-oc;
  float alt=clamp((length(off)/uRadius-1.)/(uShell-1.),0.,1.);
  float a=(exp(-alt*6.5)*.9+exp(-alt*2.2)*.14)*(1.-alt)*(1.-alt);
  // There is no air to look through where the world has been taken away.
  if(uOpen>.002&&uShut<.5)a*=smoothstep(.975,1.,length(off)/uRadius);
  float high=length(oc)/uRadius;
  a*=.15/(max(-ahead,0.)/(high*uRadius)+.15);
  float nl=dot(normalize(off),normalize(-uCenter));
  float lit=smoothstep(-.55,.75,nl);
  // From down on the ground, the sky burns low around a rising star.
  vec3 L=normalize(-uCenter);
  float inside=smoothstep(uShell,1.12,high);
  // From under a haze, the whole sky is the colour of it.
  vec3 sky=mix(uAir,uMurk,uVeil*mix(uRim,.92,inside));
  // Seen from space, a haze is its own colour right round to where night begins.
  vec3 c=mix(sky*vec3(1.35,.62,.42),sky,mix(smoothstep(-.25,.45,nl),1.,uVeil*uRim*(1.-inside)));
  float low_=dot(normalize(-oc),L);
  float near_=max(dot(V,L),0.);
  c*=1.-.45*inside;
  c+=vec3(1.5,.50,.16)*inside*(pow(near_,5.)*.55+pow(near_,40.)*.9)*exp(-pow((low_-.03)/.22,2.))*smoothstep(-.55,-.1,low_);
  gl_FragColor=vec4(c*a*mix(lit,max(lit,pow(near_,4.)*smoothstep(-.35,.0,low_)),inside)*uDensity*(1.+uVeil*mix(.45,1.5,inside))*.85,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const RING_VERTEX = /* glsl */ `
varying vec2 vPos;varying vec3 vWorld;
void main(){vPos=position.xy;vWorld=mat3(modelMatrix)*position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
export const RING_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vPos;varying vec3 vWorld;
uniform vec3 uCenter,uSun,uPole;uniform float uRadius,uRings,uSeed,uEncode,uFlat,uHeat;
uniform vec4 uBlast;
#define BANDS 6
uniform vec4 uBands[BANDS];      // colour, and 1 for a world's own ice
uniform float uBandEnds[BANDS];  // outer edge of each, as a share of the way across
${EYE}${ROUNDED}
${RING}${MOON_SHADOW}
/** Neighbouring bands fray into each other rather than meeting at a line. */
vec4 band(float r,float t){
  float at=t+(ringNoise(r*21.+uSeed)-.5)*.075+(ringNoise(r*70.+uSeed)-.5)*.03;
  vec4 c=uBands[0];
  for(int i=1;i<BANDS;i++)c=mix(c,uBands[i],smoothstep(-.014,.014,at-uBandEnds[i-1]));
  return c;
}
void main(){
  float r=length(vPos);
  float reveal=smoothstep(0.,.2,uRings*1.25-(r-RING_IN)/(uRingOut-RING_IN));
  float dens=ringDensity(r,uSeed)*reveal;
  float t=(r-RING_IN)/(uRingOut-RING_IN);
  // A broken moon winds itself into place: every lane turns at its own speed.
  float newer=fresh(t);
  if(newer>.001){
    float lead=atan(-vPos.y,vPos.x)-uWreck.x-uWreck.y*pow(r,-1.5);
    float away=abs(mod(lead+3.14159265,6.2831853)-3.14159265);
    float ragged=1.+.5*(ringNoise(r*34.)-.5);
    dens*=mix(1.,smoothstep(uWreck.z*ragged,uWreck.z*.4,away)*uWreck.w,newer);
  }
  if(dens<.004)discard;
  vec3 L=normalize(-uCenter);
  // The rings lie in the plane of the equator, so only the light needs rounding.
  vec3 S=normalize(rounded(L));
  float along=dot(vWorld,S);float off=length(vWorld-S*along)/uRadius;
  // Soft-edged and never black, or the planet's shadow looks like a piece missing from the ring.
  float soft=.05+.08*max(0.,-along/uRadius);
  float shadow=(along<0.?smoothstep(1.-soft,1.+soft,off):1.)*moonShadow(vWorld,L);
  vec4 made=band(r,t);
  vec3 ice=made.rgb;
  vec3 col=mix(ice*vec3(.60,.48,.40),ice,ringNoise(t*17.+uSeed));
  col=mix(col,ice*vec3(.72,.74,.82),smoothstep(.7,1.,t)*.6);
  // Wide rings shift from rust to ice blue, lane by lane.
  vec3 hue=mix(vec3(1.16,.84,.64),vec3(.74,.90,1.14),clamp(t*.8+ringNoise(r*2.6+uSeed*1.7)*.5-.12,0.,1.));
  col*=mix(vec3(1.),hue,smoothstep(1.2,2.4,uRingOut-RING_IN)*.85*made.a);
  // Light scattering forward through the ice when looking towards the star.
  float fwd=pow(max(dot(normalize(vWorld-EYE),L),0.),5.);
  vec3 lit=col*uSun*(.72+fwd*.8)*mix(.22,1.,shadow);
  if(uBlast.w>.003){float q=length(uBlast.xyz-vWorld)/uRadius;lit+=col*vec3(1.,.6,.3)*uBlast.w*1.6/(.2+q*q);}
  // New rings are still warm.
  lit+=mix(vec3(.9,.13,.02),vec3(1.9,.8,.25),uHeat)*uHeat*newer*(.35+.65*ringNoise(r*60.+uSeed));
  gl_FragColor=vec4(lit,clamp(dens*1.12,0.,.95));
  ${OUTPUT}
}
`;

export const MOON_VERTEX = /* glsl */ `
attribute vec4 aParent;attribute vec3 aTint;attribute float aStrain;
varying vec3 vObj;varying vec3 vWorld;varying vec3 vNormalW;varying vec4 vParent;varying vec3 vTint;varying float vStrain;varying vec3 vStar;
void main(){
  vObj=position;vParent=aParent;vTint=aTint;vStrain=aStrain;
  // Moons are placed around the camera, wherever that is, for the same reason that worlds are measured from their centres.
  vec4 w=instanceMatrix*vec4(position,1.);vStar=-modelMatrix[3].xyz;
  vWorld=w.xyz;vNormalW=normalize(mat3(instanceMatrix)*normal);
  gl_Position=projectionMatrix*modelViewMatrix*w;
}
`;
export const MOON_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vObj;varying vec3 vWorld;varying vec3 vNormalW;varying vec4 vParent;varying vec3 vTint;varying float vStrain;varying vec3 vStar;
uniform samplerCube uMap;uniform float uEncode;uniform float uNeeded;uniform vec3 uSun;
${EYE}
float hgt(vec3 d){vec4 m=textureCube(uMap,d);return m.r*.5+m.b*.55;}
void main(){
  vec3 d=normalize(vObj);vec3 L=normalize(vStar-vWorld);vec3 N=normalize(vNormalW);
  vec4 m=textureCube(uMap,d);
  vec3 T=normalize(cross(abs(d.y)>.98?vec3(1.,0.,0.):vec3(0.,1.,0.),d));vec3 B=cross(d,T);
  float e=max(.008,length(fwidth(d)));float h=hgt(d);
  vec2 g=vec2(hgt(normalize(d+T*e))-h,hgt(normalize(d+B*e))-h)/e;
  vec3 n=normalize(N-(T*g.x+B*g.y)*.3);
  vec3 v=vWorld-vParent.xyz;float along=dot(v,L);float off=length(v-L*along)/vParent.w;
  float eclipse=along<0.?smoothstep(.9,1.08,off):1.;
  vec3 col=vTint*mix(.42,1.05,smoothstep(.3,.7,m.r))*(1.+m.b*.9);
  vec3 lit=col*uSun*(max(dot(n,L),0.)*2.*eclipse+.012);
  // Light from its world, for when a hand has to find it in the dark.
  lit+=col*vec3(.62,.72,1.)*uNeeded*(.10+.34*pow(1.-clamp(dot(n,normalize(EYE-vWorld)),0.,1.),2.));
  // Under strain it cracks, and the cracks open onto a molten heart.
  if(vStrain>.004){
    float w=.012+.085*vStrain*vStrain;
    float open_=smoothstep(w,w*.12,abs(m.g-.5))+.8*smoothstep(w*.8,0.,abs(m.r-.5))+.6*smoothstep(w*.7,0.,abs(m.a-.48));
    float seep=smoothstep(w*5.,0.,min(abs(m.g-.5),abs(m.r-.5)));
    float on=smoothstep(.02,.35,vStrain);
    lit+=mix(vec3(1.7,.24,.03),vec3(5.,2.3,.75),vStrain*min(open_,1.))*min(open_,1.4)*on;
    lit+=vec3(1.1,.17,.02)*seep*vStrain*vStrain*1.1+vec3(1.3,.36,.08)*pow(vStrain,5.);
  }
  gl_FragColor=vec4(lit,1.);
  ${OUTPUT}
}
`;
