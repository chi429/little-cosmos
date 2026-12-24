/** How creatures move, and what light does to fur, skin, wet hide and glass eyes. */
import * as THREE from 'three';
import { OUTPUT } from '../shaders/noise';
import { EYE } from '../shaders/planet';
import type { Creature } from '../types/planet';
import type { Look } from './looks';

export const NOISE3 = /* glsl */ `
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
/** Soft round spots of uneven size: 1 in the middle of one, 0 between them. */
float spots(vec3 p,float few){vec3 i=floor(p),f=fract(p);float s=0.;
  // No spot reaches further than .4, so only the nearer neighbour on each side can have one that comes this far.
  vec3 near_=mix(vec3(-1.),vec3(1.),step(.5,f));
  for(int k=0;k<8;k++){vec3 g=near_*vec3(k&1,(k>>1)&1,k>>2);
    if(h13(i+g+7.)<few)continue;vec3 o=h33(i+g);float r=.20+.20*h13(i+g+3.);s=max(s,smoothstep(r,r*.62,length(g+o-f)));}
  return s;}
`;

const VERTEX = /* glsl */ `
attribute float aOpen,aEye,aShell;attribute vec4 aMats,aBones;
/** Seed; how briskly it walks, 0-1; how far its head is down to graze, 0-1; how young it is, 0-1. */
attribute vec4 aLife;
attribute vec3 aTint;
varying vec3 vRest,vRestN,vN,vAt,vTint,vSheet;varying float vOpen,vEye,vShell,vFur,vSeed,vBlink;varying vec4 vMats;
uniform float uTime;uniform vec3 uEye;
mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
void swing(inout vec3 p,inout vec3 n,vec3 at,mat3 m){p=at+m*(p-at);n=m*n;}
void pose(float bone,inout vec3 p,inout vec3 n,float side){
  float t=uTime,s=aLife.x*40.;
#ifdef GRAZER
  float step_=t*5.2+s,walk=aLife.y,graze=aLife.z,young=aLife.w;
  float breath=sin(t*1.7+s);
  if(bone>4.5){ // legs
    bool front=bone<5.5;float ph=step_+(side>0.?0.:3.14159)+(front?0.:1.9);
    vec3 hip=front?vec3(side*.15,.56,.22):vec3(side*.155,.58,-.30);
    float lift=max(0.,cos(ph))*.055*walk;
    swing(p,n,hip,rx(sin(ph)*.42*walk));p.y+=lift*smoothstep(.5,.1,p.y);
  }else if(bone>3.5){swing(p,n,vec3(0.,.8,-.47),ry(sin(t*2.6+s)*.35)*rx(-.12+sin(t*1.3+s)*.12));}
  else if(bone>.5){
    if(bone>1.5){
      if(bone>2.5){ // ears flick now and then
        float flick=pow(max(0.,sin(t*.9+s+side*1.3)),24.)*sin(t*26.)*.28;
        swing(p,n,vec3(side*.16,1.43,.5),rz(side*(-.06*breath+flick-.35*graze))*rx(.05*sin(t*.8+s)));}
      p=mix(p,vec3(0.,1.25,.55)+(p-vec3(0.,1.25,.55))*1.32,young);
      swing(p,n,vec3(0.,1.2,.5),rx(-.55*graze+.05*sin(t*.9+s))*rz(.07*sin(t*.6+s*1.7))*ry(.30*sin(t*.37+s)*(1.-graze)));
    }
    swing(p,n,vec3(0.,.84,.3),rx(1.75*graze+.05*sin(step_*2.)*walk+.03*breath));
  }else{p.xy*=1.+.010*breath*smoothstep(.4,.7,p.y);}
  p.y+=abs(sin(step_))*.028*walk;p.z+=0.;
#endif
#ifdef WHALE
  float beat=t*1.7+s;
  float bend=sin(beat-p.z*1.6)*.055*(1.-smoothstep(-.3,.7,p.z))*2.;
  if(bone>8.5)swing(p,n,vec3(side*.2,-.1,.3),rz(side*.28*sin(beat*.7)));
  p.y+=bend;
  if(bone>7.5&&bone<8.5)swing(p,n,vec3(0.,.03+bend,-.98),rx(.45*cos(beat+1.6)));
#endif
#ifdef FLYER
  float beat=t*4.2+s;float glide=smoothstep(-.2,.6,sin(t*.55+s));
  if(bone>6.5&&bone<7.5){
    float out_=abs(p.x);float a=(sin(beat)*.42*glide+.10);float b=(sin(beat-1.1)*.62*glide-.06)*smoothstep(.36,.75,out_);
    swing(p,n,vec3(side*.05,.02,.0),rz(side*a));
    vec3 elbow=vec3(side*(.05+.39*cos(a)),.02+.39*sin(a),.05);
    p=mix(p,elbow+rz(side*b)*(p-elbow),smoothstep(.36,.5,out_));n=mix(n,rz(side*b)*n,smoothstep(.36,.5,out_));
  }
  if(bone>3.5&&bone<4.5)p.y+=sin(t*3.+s+p.z*5.)*.05*smoothstep(-.2,-.9,p.z);
  p.y-=sin(beat)*.03*glide;
#endif
}
void main(){
  vRest=position;vRestN=normal;vOpen=aOpen;vEye=aEye;vShell=aShell;vMats=aMats;vSeed=aLife.x;vTint=aTint;
  float side=position.x<0.?-1.:1.;
  float fur=0.;
#ifdef GRAZER
  float face=smoothstep(.50,.74,position.z)*smoothstep(1.1,1.2,position.y);
  float eye=smoothstep(.045,.10,distance(vec3(abs(position.x),position.yz),uEye));
  fur=mix(.040,.013,face)*mix(.25,1.,eye);
  fur*=mix(.38,1.,smoothstep(.05,.13,distance(position.xy,vec2(0.,1.235))+step(position.z,.7)));
  float stalk=smoothstep(1.555,1.585,position.y)*step(abs(position.x),.13)*step(.52,position.z);fur*=1.-stalk;
  fur=mix(fur,.013,smoothstep(.42,.16,position.y));       // short on the shins
  fur=mix(fur,.016,step(2.5,aBones.x)*step(aBones.x,3.5)); // and on the ears
  fur=mix(fur,.004,max(aMats.x,aMats.y*.7));
  fur=mix(fur,.070,aMats.w*(1.-face));                     // long on the tail and the crown
  fur*=1.-aMats.z;
  // a ruff under the throat
  fur+=.03*smoothstep(.75,.95,position.y)*smoothstep(1.2,1.0,position.y)*smoothstep(-.2,.5,normal.z);
  vBlink=smoothstep(.9985,.9995,sin(uTime*.7+aLife.x*50.));
#endif
#ifdef FLYER
  fur=.016*(1.-aMats.z)*(1.-smoothstep(.10,.20,abs(position.x)))*smoothstep(-.34,-.2,position.z)*smoothstep(.030,.07,distance(vec3(abs(position.x),position.yz),uEye));
#endif
  vFur=fur;
  vec3 comb=vec3(0.,-.75,-.55);
  vec3 p=position+normal*fur*aShell+comb*fur*aShell*aShell*.55*(1.-aEye);
  vec3 n=normal;
  vec3 p2=p,n2=n,p3=p,sheet=vec3(0.,1.,0.);
  pose(aBones.x,p,n,side);pose(aBones.x,p3,sheet,side);
  if(aBones.w>.01){pose(aBones.z,p2,n2,side);p=mix(p,p2,aBones.w);n=mix(n,n2,aBones.w);}
  // From the world's own centre: far from the star, a graphics chip can't tell apart places this close together.
  mat3 m=mat3(modelMatrix)*mat3(instanceMatrix);
  vec4 own=instanceMatrix*vec4(p,1.);vAt=mat3(modelMatrix)*own.xyz;vN=normalize(m*n);vSheet=normalize(m*sheet);
  gl_Position=projectionMatrix*modelViewMatrix*own;
}`;

const FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vRest,vRestN,vN,vAt,vTint,vSheet;varying float vOpen,vEye,vShell,vFur,vSeed,vBlink;varying vec4 vMats;
uniform vec3 uEye;uniform vec3 uSun,uCenter,uBack,uBelly,uAccent,uFoot,uLantern,uGround,uSky;uniform float uEncode,uTime,uGlow,uNear;
${EYE}${NOISE3}
void main(){
  // Anybody who walks right up to the camera thins out, so that they never fill the view.
  float off=1./gl_FragCoord.w;
  if(off<uNear&&h13(vec3(gl_FragCoord.xy,7.))>smoothstep(uNear*.5,uNear,off))discard;
  vec3 N=normalize(vN),V=normalize(EYE-vAt),L=normalize(-uCenter-vAt),U=normalize(vAt);
  float up=dot(N,U);
  float day=smoothstep(-.12,.22,dot(U,L));
  vec3 r=vRest,m=vec3(abs(r.x),r.yz);

  // ---- glass eyes: dark, deep, and always holding a little of the sky
  if(vEye>.5){
    vec3 e=vRestN;float look=dot(normalize(vec3(e.x*sign(r.x),e.y,e.z)),normalize(vec3(.72,.06,.69)));
    vec3 iris=mix(vec3(.004,.003,.004),uAccent*vec3(.16,.09,.07)+vec3(.05,.022,.01),smoothstep(.80,.42,look)*smoothstep(-.1,.3,look)*(.55+.45*smoothstep(.5,-.6,e.y)));
    vec3 lit=iris*(.3+1.2*day);
    vec3 R=reflect(-V,N);
    lit+=mix(uGround*.03,uSky*.30,smoothstep(-.1,.7,dot(R,U)))*(.04+.55*pow(1.-max(dot(N,V),0.),3.))*(.1+day);
    // A large spark and a small one, placed as a painter would, so that it always looks alive.
    vec3 Rt=normalize(cross(U,V));vec3 Ut=cross(V,Rt);
    vec2 q=vec2(dot(N,Rt),dot(N,Ut));
    float near_=dot(L,Rt)>0.?1.:-1.;
    lit+=vec3(1.,.98,.94)*(smoothstep(.27,.20,length(q-vec2(.30*near_,.40)))*1.5+smoothstep(.12,.07,length(q-vec2(-.26*near_,-.30)))*.55)*(.22+.78*day);
#ifdef GRAZER
    float lid=smoothstep(.0,.06,e.y-mix(.86,-.95,vBlink));
    lit=mix(lit,uBack*vTint*(.18+1.1*max(dot(N,L),0.)*day),lid);
#endif
    gl_FragColor=vec4(lit,1.);
    ${OUTPUT}
    return;
  }

  // ---- fur, cut from the shells
  float root=1.;
#ifdef FURRY
  if(vShell>0.){
    if(vFur<.006)discard;
    float grain=vMats.w>.5?125.:mix(178.,132.,smoothstep(.014,.034,vFur));
    vec3 q=r*grain;vec3 i=floor(q);
    float tall=.45+.55*h13(i+3.);
    if(vShell>tall)discard; // most strands end below here, so nothing more needs working out
    vec3 f=fract(q)-.5-(h33(i)-.5)*.5;
    float clump=.75+.25*n3(r*17.);
    if(vShell>tall*clump||length(f)>.70*(1.-vShell/(tall*clump)*.72))discard;
  }
  root=mix(mix(.86,.52,smoothstep(.012,.040,vFur)),1.10,pow(vShell,.8));
  if(vFur<.006)root=1.;
#endif

  vec3 col=uBack*vTint;float wet=0.,thin=0.,glow=0.;
#ifdef GRAZER
  float soft=n3(r*9.+vSeed*20.);
  col*=mix(.80,1.14,soft);
  // paler underneath, inside the legs, on the chest and round the muzzle
  float belly=smoothstep(.12,-.62,vRestN.y+(soft-.5)*.3)*smoothstep(.95,.62,r.y);
  belly=max(belly,smoothstep(.02,.4,vRestN.z)*smoothstep(.10,.0,abs(r.x)-.05)*smoothstep(1.15,.8,r.y)*smoothstep(.45,.62,r.y)*.9);
  belly=max(belly,smoothstep(.70,.80,r.z+(1.27-r.y)*.5)*smoothstep(1.05,1.15,r.y));
  belly=max(belly,smoothstep(.45,.0,vRestN.x*sign(r.x)+.35)*smoothstep(.55,.4,r.y)*.7);
  col=mix(col,uBelly*mix(vec3(1.),vTint,.3),clamp(belly,0.,1.));
  // darker along the spine, then dappled like a fawn
  col*=1.-.30*smoothstep(.13,.0,abs(r.x))*smoothstep(.35,.9,vRestN.y)*step(r.y,1.1);
  float dapple=smoothstep(.60,.76,r.y+(soft-.5)*.1)*smoothstep(1.02,.86,r.y)*smoothstep(.40,.12,r.z)*(1.-belly);
  if(dapple>.01)dapple*=spots(r*vec3(8.5,8.5,7.5)+vSeed*9.,.35);
  col=mix(col,uBelly*1.05,dapple*.82);
  // socks and little hooves
  col=mix(col,uFoot,smoothstep(.30,.15,r.y+(soft-.5)*.06));
  col=mix(col,uFoot*.34,smoothstep(.075,.055,r.y));
  // rosy ears and cheeks, a dark nose and a smile
  col=mix(col,uAccent,vMats.x*.92);
  float cheek=smoothstep(.085,.0,distance(m,vec3(.165,1.255,.665)));col=mix(col,uAccent,cheek*.50);
  float nose=smoothstep(1.,.72,length((m-vec3(0.,1.285,.838))/vec3(.047,.030,.05)));
  col=mix(col,vec3(.045,.022,.024),nose);wet=nose;
  float mouth=smoothstep(.0075,.002,abs(r.y-(1.218+m.x*m.x*3.4)))*smoothstep(.075,.06,m.x)*step(.79,r.z);
  mouth=max(mouth,smoothstep(.006,.002,m.x)*step(1.218,r.y)*step(r.y,1.262)*step(.8,r.z));
  col=mix(col,vec3(.10,.045,.04),mouth*.8);
  col=mix(col,mix(uBelly,uAccent,.35)*1.05,vMats.w*.9);
  col*=mix(.34,1.,smoothstep(.050,.078,distance(m,uEye))); // a soft dark rim round the eyes
  thin=smoothstep(1.36,1.45,r.y)*smoothstep(.17,.24,m.x);
  glow=vMats.z;
#endif
#ifdef WHALE
  float soft=n3(r*7.+vSeed*20.);
  float line=-.045+.05*sin(r.z*4.+.4)+.05*smoothstep(.35,.85,r.z)-.10*smoothstep(-.2,-.8,r.z)+(soft-.5)*.03;
  float under=smoothstep(.012,-.012,r.y-line)*smoothstep(-1.02,-.75,r.z)*(1.-smoothstep(.27,.33,m.x));
  col*=mix(.80,1.16,soft);col=mix(col,col*1.45+vec3(.0,.01,.016),smoothstep(.2,-.3,vRestN.y)*(1.-under));
  col=mix(col,uBelly,under);
  // pleats along the throat
  float pleat=sin(atan(r.x,-r.y-.02)*22.);
  col*=1.-.26*under*smoothstep(.15,-.55,pleat)*smoothstep(.0,.15,r.z)*smoothstep(.82,.6,r.z);
  N=normalize(N+cross(N,normalize(vec3(.2,.1,1.)))*pleat*.05*under);
  // starry freckles that shine at night
  float fleck=spots(r*vec3(17.,17.,14.),.62)*(1.-under)*smoothstep(.1,.5,vRestN.y+.35);
  col=mix(col,uSky*.75+.12,fleck*.55);glow=fleck*.8;
  float lip=line+.004-.055*smoothstep(.66,.50,r.z);
  float smile=smoothstep(.0085,.003,abs(r.y-lip))*smoothstep(.47,.50,r.z);
  col*=1.-.62*smile;
  col=mix(col,uBelly,smoothstep(.034,.028,distance(m,uEye+vec3(0.,.050,.012)))*.0);
  col*=mix(.30,1.,smoothstep(.034,.060,distance(m,uEye)));
  col=mix(col,uAccent,smoothstep(.075,.0,distance(m,uEye+vec3(-.004,-.080,-.060)))*.45);
  wet=1.;thin=smoothstep(.06,.0,abs(r.x)-.62)*0.+smoothstep(.27,.36,m.x)*.5;
#endif
#ifdef FLYER
  float soft=n3(r*11.+vSeed*20.);
  float out_=m.x;
  float top=smoothstep(-.15,.35,vRestN.y);
  // dove cream above, white below, and wings that blush towards the tips
  col=mix(uBelly,uBack*vTint,top)*mix(.92,1.06,soft);
  float wing=smoothstep(.13,.24,out_);
  vec3 blush=mix(uAccent,uFoot,smoothstep(.62,.95,out_));
  col=mix(col,blush,wing*smoothstep(.28,.92,out_+(soft-.5)*.10)*.95);
  // two rows of rounded feathers, each edge catching a little shade
  float sweep=.03+.09*sin(out_*3.3)-.38*out_*out_;
  float along=out_*15.+(r.z-sweep)*3.;
  float scallop=abs(fract(along)-.5)*2.;
  float trail=r.z-sweep;
  float long_=smoothstep(.0,-.05,trail);
  float gap=smoothstep(.86,1.,scallop)*long_;
  float row=smoothstep(.022,.0,abs(trail+.012+.030*scallop*scallop));
  col*=1.-wing*top*(.30*gap+.20*row);
  col*=1.-.10*wing*top*long_*step(.5,fract(along*.5));
  col=mix(col,mix(uAccent,uFoot,.4),vMats.w);
  col=mix(col,vec3(1.,.50,.12),vMats.z);
  col=mix(col,uAccent,smoothstep(.055,.01,distance(m,uEye+vec3(.006,-.050,-.008)))*.62);
  col*=mix(.45,1.,smoothstep(.030,.046,distance(m,uEye)));
  thin=smoothstep(.14,.34,out_)*.8;
#endif

  // ---- light
  // Wings, flukes and flippers are too thin to shelter themselves, and are lit on whichever side is seen.
  float sheer=0.;
#ifdef FLYER
  sheer=smoothstep(.12,.2,m.x)+step(r.z,-.3);
#endif
#ifdef WHALE
  sheer=smoothstep(-.98,-1.08,r.z)+smoothstep(.30,.38,m.x);
#endif
  sheer=min(sheer,1.);
  N=normalize(mix(N,vSheet*(dot(vSheet,V)<0.?-1.:1.)+N*.25,sheer*.9));
  float nl=dot(N,L);
  float open_=mix(mix(vOpen,1.,.12),1.,sheer);
#ifdef GRAZER
  float stalk=smoothstep(1.54,1.60,r.y)*step(abs(r.x),.13)*step(.52,r.z);
  open_=mix(open_,1.,stalk*.85);
#endif
  float wrap=smoothstep(-.35,1.,nl);
  vec3 term=mix(vec3(1.15,.62,.42),vec3(1.),smoothstep(-.1,.45,nl)); // light warms as it slides round fur and skin
  vec3 direct=uSun*term*wrap*1.75*day*mix(.45,1.,open_);
#ifdef FLYER
  direct*=.56;thin*=.45;
#endif
  vec3 around=mix(uGround*.44,uSky*.74,.5+.5*up)*open_*open_*(.05+day);
  vec3 lit=col*root*(direct+around);
  // light through ears, wings and flippers
  lit+=uAccent*thin*uSun*pow(max(-nl,0.),1.)*.75*day;
  float edge=1.-max(dot(N,V),0.);
  // a soft halo where fur catches the sky, or a clean shine on wet hide
  lit+=mix(col*(uSky*.5+uSun*max(0.,nl+.35))*pow(edge,2.6)*.75,uSky*pow(edge,4.)*.55,wet)*open_*(.08+day);
  vec3 H=normalize(L+V);
  lit+=uSun*wet*(pow(max(dot(N,H),0.),70.)*.9+pow(max(dot(N,H),0.),14.)*.13)*day*step(0.,nl);
  // little lanterns, and stars along a whale's back
  float dark=1.-day;
  lit+=uLantern*glow*(uGlow+dark*2.4)*(.85+.15*sin(uTime*2.+vSeed*30.));
  lit+=col*mix(uGround*.02,uSky*.11,.5+.5*up)*dark*open_;
  lit+=uSky*pow(edge,3.)*.10*dark*open_;
#ifdef GRAZER
  vec3 lamp=vec3(0.,1.70,.66)-r;
  lit+=col*root*uLantern*dark*.55*max(dot(normalize(lamp),normalize(vRestN))+.45,0.)/(1.+dot(lamp,lamp)*9.);
#endif
  gl_FragColor=vec4(lit,1.);
  ${OUTPUT}
}`;

const tints = (look: Look) => ({ uBack: look.back, uBelly: look.belly, uAccent: look.accent, uFoot: look.foot, uLantern: look.lantern, uGround: look.ground, uSky: look.sky });
/** Dresses a coat for the world its wearers live on. */
export function dress(coat: THREE.ShaderMaterial, look: Look) {
  for (const [name, hex] of Object.entries(tints(look))) coat.uniforms[name]!.value.set(hex);
}

export function createCoat(kind: Creature, look: Look, shared: Record<string, THREE.IUniform>, furry: boolean) {
  // Written into the shader itself, so that anything comparing two shaders can tell them apart.
  const words = `#define ${kind.toUpperCase()}\n${furry ? '#define FURRY\n' : ''}`;
  return new THREE.ShaderMaterial({
    vertexShader: words + VERTEX, fragmentShader: words + FRAGMENT,
    side: kind === 'grazer' ? THREE.FrontSide : THREE.DoubleSide,
    uniforms: {
      ...shared, uCenter: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3() }, uGlow: { value: 0.35 }, uNear: { value: 0 },
      ...Object.fromEntries(Object.entries(tints(look)).map(([name, hex]) => [name, { value: new THREE.Color(hex) }])),
    },
  });
}
