import { LANTERNS } from '../simulation/firstLights';
import { TOUCHES } from '../simulation/seaGlow';

/** What a living world does in the dark. Needs NOISE, and uTime, uSeed, uLife and uDirect declared. */
export const NIGHT = /* glsl */ `
uniform float uLights,uLantern;
uniform vec4 uFirst[${LANTERNS}];  // the first lanterns: where they stand, and how brightly they burn
uniform vec4 uTouch[${TOUCHES}];   // where the sea was touched, and how much of the glow is left
uniform int uTouches;

/**
 * Lamplight on land that is \`above\` the sea by this much. Every place has its
 * turn, so lights spread as uLights rises and go out in the opposite order.
 * \`shine\` is what the first lanterns cast around them, on land and water alike.
 */
vec3 lamplight(vec3 d,vec4 m,float above,float px,out vec3 shine){
  float flame=0.,pool=0.,near=0.;
  for(int i=0;i<${LANTERNS};i++){
    float w=uFirst[i].w;
    if(w<.001)continue;
    float q=2.*(1.-dot(d,uFirst[i].xyz)); // angle away, squared
    flame+=w*exp(-q/max(.000042,px*px*2.));
    pool+=w*exp(-q/.0012);
    near=max(near,min(w,1.)*exp(-q/.018));
  }
  // The shore first, then the lowlands, and some regions long before others.
  float region=.5+.5*snoise(d*1.7+uSeed*1.31);
  float inland=smoothstep(.012,.2,above);
  float turn=.05+.30*region*region+.50*inland;
  // Quick to begin, slow to finish.
  float here=smoothstep(turn,turn+.30,pow(uLights,.72)*1.08);
  here=max(here,near*.72*smoothstep(.004,.05,uLights));

  float fine=smoothstep(.0085,.0025,px);
  float s1=.5+.5*snoise(d*58.+uSeed);
  float s2=mix(.5,.5+.5*snoise(d*150.-uSeed),fine);
  // Towns gather in some places and leave others dark, however long they are given.
  float gather=smoothstep(-.35,.75,snoise(d*4.3-uSeed*.7)+.55*(1.-inland));
  float full=here*mix(.25,1.,gather);
  float towns=smoothstep(.95-.27*full,1.08-.20*full,s1+.10*(s2-.5))*here;
  float homes=smoothstep(.96-.25*full,1.06-.16*full,s2)*here*fine;

  // Lamps strung along the water's edge.
  float edge=exp(-pow(max(above-.004,0.)/.013,2.))*here;
  float strung=edge*(.16+.84*smoothstep(.42,.9,s2*.6+s1*.4));

  // Roads, once there are towns enough to join.
  float joined=smoothstep(.40,.85,here)*smoothstep(.34,.85,uLights);
  float web=0.;
  if(joined>.001){
    vec3 bend=d+(m.gar-.5)*.05;
    float r1=1.-abs(snoise(bend*5.2+uSeed));
    float r2=1.-abs(snoise(bend*11.5-uSeed));
    float w=max(.014,px*7.);
    web=(smoothstep(1.-w*2.6,1.-w*.3,r1)+.6*smoothstep(1.-w*4.4,1.-w*.6,r2)*(.3+.7*gather))*(.22+.95*s2*s2)*joined;
  }

  float bright=towns*1.1+homes*.42+strung*mix(.62,1.05,uLantern)+web*.85;
  vec3 gold=mix(vec3(1.,.47,.13),vec3(1.,.74,.40),clamp(bright*.8,0.,1.));
  vec3 lit=gold*bright*1.25;
  // Without bloom, the air around the lamps has to be lit here.
  lit+=vec3(1.,.44,.12)*(full*full*.028+here*edge*.05+web*.05)*mix(1.,1.8,uDirect);
  float flicker=.94+.06*sin(uTime*2.3+dot(d,vec3(40.)));
  shine=(vec3(3.1,1.95,.86)*min(flame,1.6)+vec3(1.,.46,.13)*pool*mix(.17,.30,uDirect))*flicker;
  return lit;
}

/** Tiny sea creatures light up where the water has been stirred. */
vec3 seaGlow(vec3 d,float px){
  float g=0.;
  for(int i=0;i<${TOUCHES};i++){
    if(i>=uTouches)break;
    vec4 t=uTouch[i];
    float q=2.*(1.-dot(d,t.xyz));
    // It spreads through the water as it fades.
    g+=t.w*t.w*exp(-q/mix(.0052,.0011,t.w));
  }
  if(g<.003)return vec3(0.);
  g=1.-exp(-g*1.15);
  float swirl=.5+.5*snoise(d*17.+vec3(0.,uTime*.16,0.));
  swirl*=.55+.45*snoise(d*47.-vec3(uTime*.12,0.,0.));
  float motes=smoothstep(.66,.95,.5+.5*snoise(d*125.+uTime*.22))*smoothstep(.009,.003,px);
  vec3 c=mix(vec3(.004,.12,.26),vec3(.03,.62,.60),g*g);
  return c*g*(.22+1.15*swirl)+vec3(.45,1.35,1.15)*motes*g*1.5;
}
`;
