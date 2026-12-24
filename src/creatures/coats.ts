/**
 * What is particular to each kind: how its nature shapes it, how it moves, how long its fur is and what
 * colour it is. These are pieces of the shaders in coat.ts, which does whatever they all have in common.
 */
import { SEEN } from '../shaders/cloudSea';
import type { Creature } from '../types/planet';

export interface Coat {
  /**
   * Moves a point of a plain one to where it is on somebody taller, broader or furrier:
   * `aForm` is (tall, wide, fur, ears) and `aLight` is (grand, dark, pale, …). `part` is the bone it belongs to.
   */
  shape?: string;
  /** Moves a point with its bone. `at(p)` is where a joint has got to. */
  pose: string;
  /** It bends as one, so its bones have no say. */
  whole?: boolean;
  /** Sets `fur`, the length of it here. */
  fur?: string;
  /** Sets `col`, and `wet`, `thin` and `glow` where they are wanted. */
  paint: string;
  /** Where it is too thin to shelter itself, and is lit on whichever side is seen: sets `sheer`. */
  sheer?: string;
  /** Changes how the light falls, once it has been worked out as `direct`. */
  shade?: string;
  /** Adds to the light at the very end, as `lit`. */
  shine?: string;
  /** Whatever else its colouring needs to have been told about first. */
  needs?: string;
  /** Can be seen through in places: sets `clear`, 1 where nothing shows behind it. */
  veil?: string;
  /** The same for whatever hides all of it, eyes included. Nothing about how it looks has been worked out yet. */
  haze?: string;
}

/** Eyes are larger on those who live by a dim star. */
const EYES = /* glsl */ `if(aEye>.5){vec3 e=vec3(side*uEye.x,uEye.yz);p=e+(p-e)*(1.+.62*aLight.y+.10*aForm.z);}`;

const grazer: Coat = {
  shape: /* glsl */ `
    float tall=aForm.x,wide=aForm.y,fur=aForm.z,hot=aForm.w,pale=smoothstep(.15,.6,aLight.z);
    ${EYES}
    float x=abs(p.x);
    // the third pair of legs is folded away inside until it is needed
    if(part>9.5&&part<10.5){p=mix(vec3(side*.08,.66,-.04),p,smoothstep(.2,.55,wide));x=abs(p.x);}
    float legs=1.+.95*tall-.40*wide-.30*fur+.20*hot;
    vec3 girth=vec3(1.-.24*tall+.60*wide+.30*fur-.17*hot,1.-.10*tall+.12*wide+.20*fur-.10*hot,1.-.05*tall+.24*wide+.06*fur);
    float thick=1.-.30*tall+.34*wide+.20*fur-.12*hot;
    float rise=.45*(legs-1.);
    float neck=.46*tall-.16*wide-.14*fur+.10*hot;
    vec3 lift=vec3(0.,.15*(girth.y-1.)+rise,.34*(girth.z-1.))+vec3(0.,.87,.49)*neck;
    if(part>10.5){ // the sunshade, which is a plain tail to everybody else
      p=mix(vec3(0.,.86,-.5),p,pale);
      float over=smoothstep(.9,1.8,p.y);
      p.y+=mix(rise,lift.y+.05*fur,over);p.z+=lift.z*over;p.x*=1.+.2*over*(wide+fur);
      return;
    }
    p=mix(p,vec3(p.x*.2,.82,-.46),smoothstep(-.46,-.53,p.z)*pale);
    // ears, from where they grow out of the head
    vec3 root=vec3(side*.165,1.43,.5);
    float ear=smoothstep(-.01,.10,dot(p-root,vec3(side*.69,.655,-.31)))*smoothstep(.135,.19,x)*step(.2,p.z);
    p=root+(p-root)*mix(1.,1.-.62*fur+1.30*hot+.10*tall-.18*wide,ear);
    x=abs(p.x);
    vec3 b=vec3(x*girth.x,.69+(p.y-.69)*girth.y+rise,-.04+(p.z+.04)*girth.z);
    float middle=part>9.5?-.04:p.z>-.035?.235:-.315;
    float foot=.14*thick;
    vec3 l=vec3(.157*girth.x+(x-.157)*thick,p.y<.14?p.y*thick:p.y<.45?foot+(p.y-.14)*(.45*legs-foot)/.31:p.y+rise,-.04+(middle+.04)*girth.z+(p.z-middle)*thick);
    float low=smoothstep(.60,.38,p.y),high=smoothstep(.86,1.20,p.y)*smoothstep(-.02,.22,p.z);
    vec3 q=mix(b,l,low);q.x*=side;
    vec3 c=vec3(0.,1.33,.55);
    p=mix(q,c+(p-c)*(1.+.16*fur+.10*wide-.05*tall+.05*aLight.y)+lift,high);
    n=normalize(n/mix(mix(girth,vec3(thick,legs,thick),low),vec3(1.),high));`,
  pose: /* glsl */ `
    float hop=smoothstep(.2,.6,aForm.x);
    float step_=t*5.2+s,walk=aLife.y,graze=aLife.z,young=aLife.w;
    float breath=sin(t*1.7+s);
    if(bone>10.5){swing(p,n,at(vec3(0.,.86,-.5)),rz(.05*sin(t*.9+s))*rx(.04*sin(t*1.3+s)));}
    else if(bone>4.5){ // legs
      bool front=bone<5.5,mid=bone>9.5;float ph=step_+(side>0.?0.:3.14159)+(front?0.:mid?3.14159:mix(1.9,0.,smoothstep(.2,.6,aForm.y)));
      vec3 hip=at(front?vec3(side*.15,.56,.22):mid?vec3(side*.15,.57,-.04):vec3(side*.155,.58,-.30));
      // Whoever hops kicks off with every leg at once, and reaches out with them to land.
      swing(p,n,hip,rx(mix(sin(ph)*(.42-.10*aForm.y),aLight.w*(front?.55:.85),hop)*walk));p.y+=max(0.,cos(ph))*.055*walk*(1.-hop)*smoothstep(.5,.1,p.y);
    }else if(bone>3.5){swing(p,n,at(vec3(0.,.8,-.47)),ry(sin(t*2.6+s)*.35)*rx(-.12+sin(t*1.3+s)*.12));}
    else if(bone>.5){
      if(bone>1.5){
        if(bone>2.5){ // ears flick now and then, and the largest ones fan
          float flick=pow(max(0.,sin(t*.9+s+side*1.3)),24.)*sin(t*26.)*.28*(1.-.7*aForm.w);
          swing(p,n,at(vec3(side*.16,1.43,.5)),rz(side*(-.06*breath+flick-.35*graze-.16*aForm.w*sin(t*1.9+s)))*rx(.05*sin(t*.8+s))*ry(side*.30*aForm.w*sin(t*1.9+s+.6)));}
        vec3 brow=at(vec3(0.,1.25,.55));
        p=mix(p,brow+(p-brow)*1.32,young);
        swing(p,n,at(vec3(0.,1.2,.5)),rx(-.55*graze+.05*sin(t*.9+s))*rz(.07*sin(t*.6+s*1.7))*ry(.30*sin(t*.37+s)*(1.-graze)));
      }
      swing(p,n,at(vec3(0.,.84,.3)),rx((1.75-.12*aForm.x-.45*aForm.y-.4*aForm.z)*graze+.05*sin(step_*2.)*walk*(1.-hop)+.03*breath+.16*aLight.w*hop*walk));
    }else{p.xy*=1.+.010*breath*smoothstep(.4,.7,p.y);}
    p.y+=abs(sin(step_))*.028*walk*(1.-hop);`,
  fur: /* glsl */ `
    float face=smoothstep(.50,.74,position.z)*smoothstep(1.1,1.2,position.y);
    float eye=smoothstep(.045,.10,distance(vec3(abs(position.x),position.yz),uEye)/(1.+.62*aLight.y+.10*aForm.z));
    fur=mix(.040*(1.+1.75*aForm.z-.3*aForm.w-.15*aForm.x),.013*(1.+aForm.z),face)*mix(.25,1.,eye);
    fur*=mix(.38,1.,smoothstep(.05,.13,distance(position.xy,vec2(0.,1.235))+step(position.z,.7)));
    float stalk=smoothstep(1.555,1.585,position.y)*step(abs(position.x),.13)*step(.52,position.z);fur*=1.-stalk;
    fur=mix(fur,.013*(1.+1.6*aForm.z),smoothstep(.42,.16,position.y));       // short on the shins
    fur=mix(fur,.016*(1.+1.2*aForm.z),step(2.5,aBones.x)*step(aBones.x,3.5)); // and on the ears
    fur=mix(fur,.004,max(aMats.x,aMats.y*.7));
    fur=mix(fur,.070,aMats.w*(1.-face));                     // long on the tail and the crown
    fur*=1.-aMats.z;
    // a ruff under the throat
    fur+=.03*smoothstep(.75,.95,position.y)*smoothstep(1.2,1.0,position.y)*smoothstep(-.2,.5,normal.z)*step(aBones.x,9.);
    if(aBones.x>10.5)fur=.050*smoothstep(.95,1.25,position.y)+.012;
    vBlink=smoothstep(.9985,.9995,sin(uTime*.7+aLife.x*50.));`,
  paint: /* glsl */ `
    float tall=vForm.x,wide=vForm.y,cold=vForm.z,hot=vForm.w,dim=vLight.y,pale=vLight.z;
    float soft=n3(r*9.+vSeed*20.);
    if(vPart>10.5){
      // panels like those of a parasol, or of a shell
      float round_=atan(r.x,r.z-.02),out_=length(vec2(r.x,(r.z-.02)*.85));
      float panel=smoothstep(-.25,.25,sin(round_*9.));
      col=mix(uBelly,mix(uAccent,uSky,.25),panel*.62*smoothstep(1.55,1.8,r.y))*mix(.9,1.06,soft);
      col=mix(col,uAccent*.9,smoothstep(.62,.80,out_)*.35);
      thin=.55*smoothstep(1.5,1.8,r.y);
    }else{
    col*=mix(.80,1.14,soft);
    // paler underneath, inside the legs, on the chest and round the muzzle
    float belly=smoothstep(.12,-.62,vRestN.y+(soft-.5)*.3)*smoothstep(.95,.62,r.y);
    belly=max(belly,smoothstep(.02,.4,vRestN.z)*smoothstep(.10,.0,abs(r.x)-.05)*smoothstep(1.15,.8,r.y)*smoothstep(.45,.62,r.y)*.9);
    belly=max(belly,smoothstep(.70,.80,r.z+(1.27-r.y)*.5)*smoothstep(1.05,1.15,r.y));
    belly=max(belly,smoothstep(.45,.0,vRestN.x*sign(r.x)+.35)*smoothstep(.55,.4,r.y)*.7);
    col=mix(col,mix(uBelly,vec3(.80,.89,1.),.30),.66*cold);
    col=mix(col,vec3(.90,.60,.30)*(.55+.45*soft),.50*hot);
    col=mix(col,uBack*vec3(.52,.50,.58),.42*wide);
    // the tall ones have bands round their legs
    col=mix(col,mix(uBelly,uFoot,smoothstep(-.35,.35,sin(r.y*44.+soft*2.))),.62*tall*smoothstep(.52,.44,r.y)*smoothstep(.13,.17,r.y));
    col=mix(col,uBelly*mix(vec3(1.),vTint,.3),clamp(belly,0.,1.));
    // darker along the spine, then dappled like a fawn
    col*=1.-.30*smoothstep(.13,.0,abs(r.x))*smoothstep(.35,.9,vRestN.y)*step(r.y,1.1)*(1.-cold);
    float dapple=smoothstep(.60,.76,r.y+(soft-.5)*.1)*smoothstep(1.02,.86,r.y)*smoothstep(.40,.12,r.z)*(1.-belly)*(1.-cold);
    if(dapple>.01)dapple*=spots(r*mix(vec3(8.5,8.5,7.5),vec3(5.2,5.2,4.6),wide)+vSeed*9.,.35);
    col=mix(col,uBelly*1.05,dapple*.82);
    // dark by a dim star, with spots that are never quite out; and by a fierce one, all but white
    col*=mix(vec3(1.),vec3(.17,.12,.19),dim*(1.-.45*belly));glow=dapple*dim*.75;
    col=mix(col,vec3(.93,.95,1.)*mix(.88,1.04,soft),.80*pale*(1.-.4*belly));wet=.22*pale;
    // socks and little hooves
    col=mix(col,uFoot*mix(1.,.45,dim),smoothstep(.30,.15,r.y+(soft-.5)*.06)*(1.-tall*.5));
    col=mix(col,uFoot*.34,smoothstep(.075,.055,r.y));
    // rosy ears and cheeks, a dark nose and a smile
    col=mix(col,uAccent*mix(1.,.55,dim),vMats.x*.92);
    float cheek=smoothstep(.085,.0,distance(m,vec3(.165,1.255,.665)));col=mix(col,uAccent,cheek*.50);
    float nose=smoothstep(1.,.72,length((m-vec3(0.,1.285,.838))/vec3(.047,.030,.05)));
    col=mix(col,vec3(.045,.022,.024),nose);wet=max(wet,nose);
    float mouth=smoothstep(.0075,.002,abs(r.y-(1.218+m.x*m.x*3.4)))*smoothstep(.075,.06,m.x)*step(.79,r.z);
    mouth=max(mouth,smoothstep(.006,.002,m.x)*step(1.218,r.y)*step(r.y,1.262)*step(.8,r.z));
    col=mix(col,vec3(.10,.045,.04),mouth*.8);
    col=mix(col,mix(uBelly,uAccent,.35)*1.05,vMats.w*.9*(1.-.7*dim));
    col*=mix(.34,1.,smoothstep(.050,.078,distance(m,uEye)/(1.+.62*dim+.10*cold))); // a soft dark rim round the eyes
    thin=smoothstep(1.36,1.45,r.y)*smoothstep(.17,.24,m.x);
    }
    glow=max(glow,vMats.z);`,
  shade: /* glsl */ `
    float stalk=smoothstep(1.54,1.60,r.y)*step(abs(r.x),.13)*step(.52,r.z)*step(vPart,10.);
    open_=mix(open_,1.,stalk*.85);
    // It really is cooler under a sunshade.
    if(vPart<10.5)direct*=1.-.34*smoothstep(.4,.8,vLight.z)*smoothstep(.25,.8,dot(U,L));`,
  shine: /* glsl */ `
    if(vPart<10.5){vec3 lamp=vec3(0.,1.70,.66)-r;
    lit+=col*root*uLantern*dark*.55*max(dot(normalize(lamp),normalize(vRestN))+.45,0.)/(1.+dot(lamp,lamp)*9.);}`,
};

const whale: Coat = {
  shape: /* glsl */ `
    float grand=smoothstep(.2,.6,aLight.x);
    ${EYES}
    if(part>11.5){p.y+=.035;p=mix(vec3(0.,.1,.12),p,grand);return;}
    vec3 girth=vec3(1.+.12*aForm.z+.08*grand,1.+.14*aForm.z+.06*grand,1.);
    float trunk=smoothstep(.42,.24,abs(p.x))*smoothstep(-1.,-.5,p.z);
    p.xy*=mix(vec2(1.),girth.xy,trunk);n=normalize(n/mix(vec3(1.),girth,trunk));`,
  pose: /* glsl */ `
    float beat=t*mix(1.7,.95,aLight.x)+s;
    float bend=sin(beat-p.z*1.6)*.055*(1.-smoothstep(-.3,.7,p.z))*2.;
    if(bone>8.5&&bone<9.5)swing(p,n,vec3(side*.2,-.1,.3),rz(side*.28*sin(beat*.7)));
    p.y+=bend;
    if(bone>7.5&&bone<8.5)swing(p,n,vec3(0.,.03+bend,-.98),rx(.45*cos(beat+1.6)));`,
  paint: /* glsl */ `
    float grand=vLight.x,dim=vLight.y,pale=vLight.z;
    float soft=n3(r*7.+vSeed*20.);
    if(vPart>11.5){
      // sand along the edge, grass above it, and round green trees
      float grass=smoothstep(.232,.262,r.y+(soft-.5)*.04);
      col=mix(vec3(.86,.70,.42),mix(vec3(.13,.36,.09),vec3(.30,.52,.13),n3(r*38.)),grass);
      float tree=vMats.w;col=mix(col,vec3(.34,.20,.10),smoothstep(.29,.30,r.y)*(1.-tree));
      col=mix(col,mix(vec3(.10,.34,.10),vec3(.42,.62,.16),smoothstep(-.4,.9,vRestN.y)+(n3(r*46.)-.5)*.5),tree);
    }else{
    float line=-.045+.05*sin(r.z*4.+.4)+.05*smoothstep(.35,.85,r.z)-.10*smoothstep(-.2,-.8,r.z)+(soft-.5)*.03;
    float under=smoothstep(.012,-.012,r.y-line)*smoothstep(-1.02,-.75,r.z)*(1.-smoothstep(.27,.33,m.x));
    col*=mix(.80,1.16,soft);col=mix(col,col*1.45+vec3(.0,.01,.016),smoothstep(.2,-.3,vRestN.y)*(1.-under));
    col*=mix(vec3(1.),vec3(.30,.24,.34),dim);col=mix(col,vec3(.80,.89,1.),.62*pale);
    col=mix(col,uBelly*mix(1.,.55,dim),under);
    // pleats along the throat
    float pleat=sin(atan(r.x,-r.y-.02)*22.);
    col*=1.-.26*under*smoothstep(.15,-.55,pleat)*smoothstep(.0,.15,r.z)*smoothstep(.82,.6,r.z);
    N=normalize(N+cross(N,normalize(vec3(.2,.1,1.)))*pleat*.05*under);
    // starry freckles that shine at night
    float fleck=spots(r*vec3(17.,17.,14.),.62)*(1.-under)*smoothstep(.1,.5,vRestN.y+.35);
    col=mix(col,uSky*.75+.12,fleck*.55);glow=fleck*(.8+.8*dim);
    // the oldest are weathered, with shells on their brows
    col=mix(col,uBelly*.8,grand*.6*spots(r*vec3(30.,30.,26.)+4.,.55)*smoothstep(.45,.75,r.z)*smoothstep(-.02,.12,r.y));
    float lip=line+.004-.055*smoothstep(.66,.50,r.z);
    float smile=smoothstep(.0085,.003,abs(r.y-lip))*smoothstep(.47,.50,r.z);
    col*=1.-.62*smile;
    col*=mix(.30,1.,smoothstep(.034,.060,distance(m,uEye)/(1.+.62*dim)));
    col=mix(col,uAccent,smoothstep(.075,.0,distance(m,uEye+vec3(-.004,-.080,-.060)))*.45);
    wet=1.;thin=smoothstep(.27,.36,m.x)*.5;
    }`,
  sheer: 'sheer=(smoothstep(-.98,-1.08,r.z)+smoothstep(.30,.38,m.x))*step(vPart,11.);',
};

const flyer: Coat = {
  shape: /* glsl */ `
    float grand=aLight.x,fluff=aForm.z;
    ${EYES}
    float x=abs(p.x),wing=smoothstep(.10,.2,x);
    vec3 girth=vec3(1.)+vec3(.20,.20,.06)*fluff+vec3(.10,.08,.06)*grand;
    p*=mix(girth,vec3(1.),max(wing,smoothstep(-.3,-.4,p.z)));
    p.x=side*(x<.1?abs(p.x):mix(abs(p.x),.1+(x-.1)*(1.+.62*grand),wing));p.z*=1.+.28*grand*wing;`,
  pose: /* glsl */ `
    float beat=t*mix(4.2,1.7,aLight.x)+s;float glide=smoothstep(-.2,.6,sin(t*mix(.55,.33,aLight.x)+s));
    if(bone>6.5&&bone<7.5){
      float out_=abs(p.x),far=1.+.62*aLight.x;float a=(sin(beat)*.42*glide+.10);float b=(sin(beat-1.1)*.62*glide-.06)*smoothstep(.36*far,.75*far,out_);
      swing(p,n,vec3(side*.05,.02,.0),rz(side*a));
      vec3 elbow=vec3(side*(.05+.39*far*cos(a)),.02+.39*far*sin(a),.05);
      p=mix(p,elbow+rz(side*b)*(p-elbow),smoothstep(.36*far,.5*far,out_));n=mix(n,rz(side*b)*n,smoothstep(.36*far,.5*far,out_));
    }
    if(bone>3.5&&bone<4.5)p.y+=sin(t*3.+s+p.z*5.)*.05*smoothstep(-.2,-.9,p.z);
    p.y-=sin(beat)*.03*glide;`,
  fur: /* glsl */ `fur=.016*(1.+1.5*aForm.z)*(1.-aMats.z)*(1.-smoothstep(.10,.20,abs(position.x)))*smoothstep(-.34,-.2,position.z)*smoothstep(.030,.07,distance(vec3(abs(position.x),position.yz),uEye)/(1.+.62*aLight.y));`,
  paint: /* glsl */ `
    float dim=vLight.y,pale=vLight.z;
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
    col*=mix(vec3(1.),vec3(.26,.20,.30),dim*(.55+.45*top));col=mix(col,vec3(.93,.95,1.),.6*pale*(1.-.6*wing));
    glow=dim*.5*vMats.w;
    col=mix(col,vec3(1.,.50,.12),vMats.z);glow*=1.-vMats.z;
    col=mix(col,uAccent,smoothstep(.055,.01,distance(m,uEye+vec3(.006,-.050,-.008)))*.62);
    col*=mix(.45,1.,smoothstep(.030,.046,distance(m,uEye)/(1.+.62*dim)));
    thin=smoothstep(.14,.34,out_)*.8;`,
  sheer: 'sheer=smoothstep(.12,.2,m.x)+step(r.z,-.3);',
  shade: 'direct*=.56;thin*=.45;',
};

/** Works out which way a bent surface faces, from how it bends to either side. */
const BENT = /* glsl */ `
  vec3 a_=normalize(cross(n,abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.))),b_=cross(n,a_);
  vec3 q_=bend(p,t,s);n=normalize(cross(bend(p+a_*.02,t,s)-q_,bend(p+b_*.02,t,s)-q_));p=q_;`;

const ray: Coat = {
  whole: true,
  pose: `${BENT}`,
  shape: `${EYES}`,
  paint: /* glsl */ `
    float dim=vLight.y,pale=vLight.z,ice=smoothstep(1.2,1.8,vLight.w);
    float soft=n3(r*6.+vSeed*20.);
    float top=smoothstep(-.25,.15,vRestN.y);
    float out_=m.x;
    // darker along the back, and brighter towards the ends of its wings
    vec3 above=mix(uBack*vTint*mix(.82,1.12,soft),mix(uBack,uAccent,.75),smoothstep(.45,1.05,out_+(soft-.5)*.16));
    // rings and dots, larger in the middle than at the edges
    vec2 g=r.xz*vec2(1.,1.)*5.4+vec2(vSeed*7.*0.,0.);
    float dots=spots(vec3(m.x*6.2,.5,r.z*6.2+2.),.22);
    float rim=smoothstep(.030,.012,abs(r.z-(.50-.62*out_-.30*out_*out_)+.06))*smoothstep(.2,.4,out_)*smoothstep(1.02,.8,out_);
    above=mix(above,uFoot,dots*.92);
    above=mix(above,uBelly,rim*.8);
    col=mix(uBelly*mix(.92,1.04,soft),above,top);
    col*=mix(vec3(1.),vec3(.34,.28,.40),dim);col=mix(col,vec3(.9,.95,1.),.45*pale);
    // a smile, on the front of it
    float smile=smoothstep(.010,.003,abs(r.y-(-.012+.55*m.x*m.x)))*smoothstep(.13,.11,m.x)*smoothstep(.40,.46,r.z);
    col*=1.-.6*smile;
    col=mix(col,uAccent,smoothstep(.07,.0,distance(m,uEye+vec3(-.03,-.05,.045)))*.4);
    col*=mix(.35,1.,smoothstep(.047,.072,distance(m,uEye)/(1.+.62*dim)));
    glow=max(dots*.75,rim)*top;
    wet=.8;thin=smoothstep(.35,.8,out_)*.55;`,
  sheer: 'sheer=smoothstep(.45,.75,m.x)*.8+step(r.z,-.62);',
  // Pressed flat under the ice, its belly would show through its back.
  haze: 'if(vLight.w>.5&&vRestN.y<-.02&&vEye<.5)discard;',
  veil: /* glsl */ `
    float below=smoothstep(0.,1.,vLight.w),frozen=smoothstep(1.2,1.8,vLight.w);
    if(below>0.){
      // Seen from above, through water or ice: softer the nearer it is to the edge, and always wavering.
      float body=smoothstep(1.12,.72,m.x)*smoothstep(-1.36,-.5,r.z+.0)*smoothstep(.78,.5,r.z);
      vec3 through=mix(lit*vec3(.70,.95,1.)*.9+uGround*.10*day,uLantern*(.16+glow*1.5+.42*smoothstep(.5,1.,m.x)+.20*smoothstep(-.5,-1.,r.z))*(.75+.6*dark),frozen);
      lit=mix(lit,through,below);
      clear=mix(1.,mix(.80,.62+.3*glow,frozen)*mix(.35,1.,body),below);
    }`,
};
/** How a ray's wings roll, one wave after another, from its shoulders to their tips. */
const RAY_BEND = /* glsl */ `
vec3 bend(vec3 p,float t,float s){
  float x=abs(p.x),beat=t*2.5+s,brisk=.55+.45*aLife.y;
  float flap=sin(beat-x*2.3-p.z*.8)*.34*smoothstep(.08,1.,x)*x*brisk;
  p.y+=flap+.05*x*x+sin(beat*.6+p.z*3.)*.05*smoothstep(-.3,-1.3,p.z);
  p.x*=1.-.12*abs(flap);
  p.x+=sin(t*1.2+s+p.z*2.4)*.13*smoothstep(-.35,-1.35,p.z);
  return p;}
`;

const petal: Coat = {
  shape: `${EYES}`,
  pose: /* glsl */ `
    float beat=t*7.5+s,rest=1.-aLife.y,shut=aLife.z*rest;
    bool fore=bone>8.5;
    if(fore||bone>6.5&&bone<7.5){
      // Once it has settled it opens and closes slowly, and after dark it folds right up.
      float a=mix(sin(beat-(fore?0.:.7))*.62+.30,(fore?.34:.26)+.16*(1.-shut)*sin(t*1.1+s)+(fore?.96:.86)*shut,rest);
      swing(p,n,vec3(side*.07,.04,0.),rz(side*a));
    }
    if(bone>2.5&&bone<3.5)swing(p,n,vec3(side*.05,.18,.26),rx(.12*sin(t*2.3+s+side))*rz(side*.10*sin(t*1.7+s)));
    p.y-=sin(beat)*.035*(1.-rest);`,
  fur: /* glsl */ `fur=.030*(1.-aMats.z)*smoothstep(.21,.15,abs(position.x))*step(aBones.x,2.5)*smoothstep(.050,.10,distance(vec3(abs(position.x),position.yz),uEye)/(1.+.62*aLight.y))*mix(1.,.12,smoothstep(.24,.33,position.z)*smoothstep(.23,.16,position.y));
    vBlink=smoothstep(.9985,.9995,sin(uTime*.7+aLife.x*50.));`,
  paint: /* glsl */ `
    float dim=vLight.y,pale=vLight.z;
    float soft=n3(r*12.+vSeed*20.);
    float leaf=smoothstep(.10,.17,m.x)*step(5.,vPart);
    // cream fur with a rosy band or two
    col=uBelly*mix(.90,1.05,soft);
    col=mix(col,uAccent,.55*smoothstep(-.3,.3,sin(r.z*34.+.6))*smoothstep(-.02,-.10,r.z));
    // each is a blossom of its own: most are pink, some white and some lilac
    vec3 own=mix(uBack,uBelly,step(.72,vSeed)),throat=uAccent;own=mix(own,mix(uSky,uBack,.25),step(vSeed,.22));throat=mix(throat,mix(uSky,uAccent,.35)*.9,step(vSeed,.22));
    // petals: deep in the throat, pale at the rim, with fine lines running along them
    float fore=smoothstep(7.4,8.6,vPart);
    vec2 d=m.xz-mix(vec2(.05,-.05),vec2(.05,.04),fore);
    float along=length(d)/mix(.78,.98,fore),round_=atan(d.y,d.x)-mix(-.62,.50,fore);
    float vein=smoothstep(.72,1.,abs(sin(round_*17.+sin(along*6.)*.22)))*smoothstep(1.02,.35,along)*smoothstep(.12,.3,along);
    vec3 pink=mix(throat,own*vTint,smoothstep(.16,.66,along+(soft-.5)*.14));
    pink=mix(pink,mix(own,uBelly,.65),smoothstep(.80,1.02,along)*.7);
    pink=mix(pink,uFoot,vein*.26+.75*smoothstep(.34,.10,along));
    // a ring of gold where they meet, as if it had been in the pollen
    pink=mix(pink,uLantern,smoothstep(.05,.0,abs(along-.30-.02*sin(round_*17.)))*.55);
    col=mix(col,pink,leaf);
    col=mix(col,uFoot,smoothstep(.215,.25,r.y)*step(m.x,.13)*step(.24,r.z)*(1.-vMats.z)*.6);
    col*=mix(vec3(1.),vec3(.36,.24,.38),dim);col=mix(col,vec3(.97,.97,1.),.5*pale*(1.-.5*leaf));
    // a small dark nose, a smile and rosy cheeks
    float nose=smoothstep(1.,.7,length((m-vec3(0.,.092,.382))/vec3(.021,.014,.02)));
    float mouth=smoothstep(.0055,.0015,abs(r.y-(.052+m.x*m.x*6.)))*smoothstep(.042,.034,m.x)*step(.30,r.z);
    col=mix(col,vec3(.10,.04,.05),max(nose,mouth*.8)*(1.-leaf));
    col=mix(col,uAccent,smoothstep(.055,.01,distance(m,uEye+vec3(.012,-.060,.0)))*.7*(1.-leaf));
    col*=mix(.45,1.,smoothstep(.053,.074,distance(m,uEye)/(1.+.62*dim)));
    glow=vMats.z*.9;thin=leaf*.6;`,
  sheer: 'sheer=smoothstep(.10,.17,m.x)*step(5.,vPart);',
  shade: 'direct*=mix(1.05,.60,sheer);root=mix(1.,root,.45);',
};

const firefly: Coat = {
  shape: `${EYES}`,
  pose: /* glsl */ `
    if(bone>6.5&&bone<7.5)swing(p,n,vec3(side*.09,.09,.02),rz(side*(.25+.5*sin(t*46.+s))));
    if(bone>2.5&&bone<3.5)swing(p,n,vec3(side*.06,.17,.3),rx(.14*sin(t*3.+s+side)));
    if(bone>3.5&&bone<4.5)swing(p,n,vec3(0.,0.,-.02),rx(.16*sin(t*2.1+s)));
    p.y+=.06*sin(t*2.7+s);`,
  paint: /* glsl */ `
    // Its flash comes from outside: they all keep time together.
    float flash=vLife.z,soft=n3(r*10.+vSeed*20.);
    col=uBack*mix(.85,1.15,soft);
    col=mix(col,uAccent*.8,smoothstep(.2,.05,abs(r.z-.08))*.35);
    col=mix(col,uAccent,smoothstep(.075,.01,distance(m,uEye+vec3(.012,-.085,.0)))*.75);
    float smile=smoothstep(.009,.003,abs(r.y-(-.005+m.x*m.x*3.5)))*smoothstep(.055,.045,m.x)*step(.36,r.z);
    col*=1.-.7*smile;
    float lamp=vMats.z*smoothstep(.0,-.10,r.z);
    float ring=.82+.18*smoothstep(-.2,.5,sin(r.z*52.));
    col=mix(col,uBelly*ring,lamp);
    col=mix(col,uBelly,vMats.x*.8);col=mix(col,uAccent,vMats.w);
    glow=lamp*(.35+2.6*flash)*ring;thin=vMats.x*.7;wet=.35;`,
  // It is lit by its own lamp, and by those of its friends.
  shine: 'lit+=(col*.5+.05*pow(edge,2.))*uLantern*(.16+.9*vLife.z)*(1.-vMats.z)*(.35+.65*max(0.,dot(normalize(vec3(r.x,r.y+.15,r.z+.28)),vec3(0.,.1,-1.))+.55));',
  sheer: 'sheer=vMats.x;',
};

const beetle: Coat = {
  shape: `${EYES}`,
  pose: /* glsl */ `
    float walk=aLife.y,ph=t*7.5+s;
    if(bone>4.5&&bone<6.5||bone>9.5){
      bool mid=bone>9.5,front=bone<5.5;
      // three feet at a time, so that it always stands on a tripod
      float q=ph+((side>0.)==mid?0.:3.14159);
      swing(p,n,vec3(side*.24,.3,front?.27:mid?0.:-.28),ry(-side*sin(q)*.30*walk)*rz(side*max(0.,cos(q))*.24*walk));
    }else{
      if(bone>1.5&&bone<3.5){
        if(bone>2.5)swing(p,n,vec3(side*.09,.52,.63),rx(.16*sin(t*1.9+s+side*1.4))*rz(side*.12*sin(t*1.3+s)));
        swing(p,n,vec3(0.,.36,.42),ry(.20*sin(t*.5+s))*rx(-.25*aLife.z+.05*sin(t*.9+s)));
        p=mix(p,vec3(0.,.38,.5)+(p-vec3(0.,.38,.5))*1.2,aLife.w);
      }
      p.y+=.018*sin(ph*2.)*walk+.010*sin(t*1.6+s);p.xz=mat2(cos(.05*walk*sin(ph)),sin(.05*walk*sin(ph)),-sin(.05*walk*sin(ph)),cos(.05*walk*sin(ph)))*p.xz;
    }`,
  paint: /* glsl */ `
    float soft=n3(r*5.+vSeed*20.);
    float shell_=step(vPart,.5)*smoothstep(.22,.30,r.y);
    // Cut like a gem: each patch of it faces one way, and is lit as one.
    vec3 g=r*vec3(4.1,4.8,3.8);vec3 cell_=floor(g);float first=9.,second=9.;vec3 mine=vec3(0.);
    for(int k=0;k<27;k++){vec3 o=vec3(k%3,(k/3)%3,k/9)-1.;vec3 h=h33(cell_+o+3.);vec3 e=o+h-fract(g);float d=dot(e,e);if(d<first){second=first;first=d;mine=h;}else if(d<second)second=d;}
    float edge_=smoothstep(.055,.0,sqrt(second)-sqrt(first));
    float cut=smoothstep(.12,.2,r.y);
    N=normalize(mix(N,normalize(N+(mine-.5)*1.15),.85*cut));
    // light goes in, turns round inside and comes out in another colour
    vec3 in_=refract(-V,N,.62);vec3 back_=reflect(in_,normalize(mine-.5+U*.4));
    float sky_=smoothstep(-.35,.75,dot(back_,U)),sun_=pow(max(dot(back_,L),0.),5.);
    vec3 deep=uBack*uBack*.55+uBack*.10;
    vec3 spectrum=.5+.5*cos(6.283*(dot(back_,vec3(.7,.9,.5))*1.2+vec3(0.,.33,.67)));
    col=mix(deep,mix(uBack,uBelly,.35),sky_*sky_)*mix(vec3(1.),spectrum*1.5,.34)+uBelly*sun_*1.1;
    col=mix(col,uBelly,edge_*.38*cut);
    float seam=smoothstep(.014,.006,m.x)*step(.5,r.y)*step(r.z,.27)*shell_;
    col*=1.-.45*seam;
    col=mix(col,uBack*.62,smoothstep(.10,.03,r.y));
    col=mix(col,uAccent,smoothstep(.09,.01,distance(m,uEye+vec3(.02,-.105,-.02)))*.6);
    float smile=smoothstep(.009,.003,abs(r.y-(.262+m.x*m.x*3.)))*smoothstep(.07,.058,m.x)*step(.64,r.z);
    col*=1.-.65*smile;
    col*=mix(.40,1.,smoothstep(.070,.096,distance(m,uEye)));
    // it lights up from inside whenever it rings
    glow=vMats.z*.8+vLife.z*(.5*sky_+.7*edge_+.25)*cut;
    wet=1.5;thin=.25;`,
  // Clear in the middle and bright round the rim, as glass is.
  veil: 'clear=min(1.,.74+.5*edge+.4*glow+smoothstep(.12,.05,r.y));',
};

const skywhale: Coat = {
  whole: true,
  shape: `${EYES}`,
  pose: `${BENT}`,
  paint: /* glsl */ `
    float soft=n3(r*4.+vSeed*20.),fine=n3(r*13.+vSeed*9.);
    float body=smoothstep(.42,.28,m.x)*smoothstep(-1.5,-1.0,r.z);
    float line=-.055+.045*sin(r.z*3.2+.5)+.05*smoothstep(.5,1.,r.z)-.10*smoothstep(-.3,-1.,r.z)+(soft-.5)*.05;
    float under=smoothstep(.03,-.03,r.y-line)*body;
    // Its back is the colour of the clouds it hides in, in the same long bands.
    float band=sin(r.z*7.+soft*3.4+m.x*2.);
    col*=mix(.70,1.22,.5+.5*band*.7+(fine-.5)*.35);
    float reach=smoothstep(.45,1.5,m.x);
    vec3 fin=mix(mix(uBack*vTint,uAccent,.30),mix(uAccent,uBelly,.22)*.80,reach);
    col=mix(col,fin,smoothstep(.26,.40,m.x)*(.55+.45*reach));
    // bones showing through the wings, like the ribs of a sail
    col*=1.-.15*smoothstep(.80,1.,abs(sin(atan(r.z+.95,m.x+.05)*17.)))*smoothstep(.36,.6,m.x)*step(-1.1,r.z);
    // its tail: two leaves with ribs and a pale rim, and a string of lights down each streamer. See bodies.ts for how they lie.
    float tail=smoothstep(-1.10,-1.30,r.z);
    vec2 l=vec2(m.x+.02,r.z+1.26);l=vec2(.8776*l.x-.4794*l.y,.4794*l.x+.8776*l.y);
    float out_=clamp(l.x/1.08,0.,1.),leaf_=abs(l.y+.28*out_*out_)/(.29*pow(sin(3.1416*(.22+.76*out_)),.7));
    vec2 q=vec2(m.x-.10,r.z+1.40);q=vec2(.1502*q.x-.9887*q.y,.9887*q.x+.1502*q.y);
    float down=clamp(q.x/1.45,0.,1.),trail=smoothstep(.95,1.05,leaf_)*smoothstep(.05,.12,down);
    float rim=smoothstep(.74,.98,leaf_)*smoothstep(.10,.25,out_)*tail*(1.-trail);
    vec3 tail_=mix(uBack*vTint,mix(uAccent,uBelly,.10)*.80,smoothstep(.10,.62,out_+.25*leaf_));
    tail_*=1.-.24*smoothstep(.60,1.,abs(sin((l.y+.28*out_*out_)/(.10+.32*out_)*9.)))*(1.-rim)*(1.-trail);
    tail_=mix(tail_,mix(uAccent,uBelly,.6)*.95,max(rim*.62,trail*smoothstep(.15,.9,down)*.75));
    col=mix(col,tail_,tail);
    float beads=smoothstep(1.,.45,length(vec2((fract(down*9.)-.5)*.161,q.y-.13*sin(down*4.5))/(.030-.016*down)))*trail;
    col=mix(col,uBelly,under);
    float pleat=sin(atan(r.x,-r.y-.02)*20.);
    float throat=under*smoothstep(.0,.2,r.z)*smoothstep(1.04,.8,r.z);
    col*=1.-.24*throat*smoothstep(.15,-.55,pleat);
    N=normalize(N+cross(N,normalize(vec3(.2,.1,1.)))*pleat*.05*throat);
    // constellations along its back, and a row of lights down either side
    float stars_=spots(r*vec3(9.,9.,7.5)+2.,.55)*(1.-under)*body*smoothstep(.0,.4,vRestN.y+.3);
    float row=smoothstep(.030,.014,length(vec2(fract(r.z*7.)-.5,(r.y-line-.055)*7.)*.143))*body*smoothstep(-1.,-.7,r.z)*smoothstep(.72,.5,r.z);
    col=mix(col,uSky,max(stars_*.55,row*.7));
    // It glows in its throat while it sings.
    float song=vLife.z;
    glow=stars_*.7+row*1.1+throat*smoothstep(-.3,.5,pleat)*(.10+1.5*song)+smoothstep(1.2,1.6,m.x)*.16+rim*.22+beads*1.3;
    float lip=line+.006-.05*smoothstep(.86,.70,r.z);
    float smile=smoothstep(.0085,.003,abs(r.y-lip))*smoothstep(.66,.70,r.z)*body;
    col*=1.-.55*smile;
    col=mix(col,uAccent,smoothstep(.085,.0,distance(m,uEye+vec3(-.004,-.085,-.075)))*.5);
    col*=mix(.35,1.,smoothstep(.033,.058,distance(m,uEye)));
    wet=.28;thin=smoothstep(.36,.7,m.x)*.5+tail*.4;`,
  sheer: 'sheer=smoothstep(.36,.5,m.x)+smoothstep(-1.2,-1.4,r.z);',
  shade: 'direct*=.60;',
  needs: SEEN,
  // The deeper it is in the clouds, the less of it there is to see.
  haze: 'clear=seenThrough(vOwn,vClip)*(1.-vLight.w);if(clear<.004)discard;',
  // Down there the sun can't reach it, and it is only somebody's shadow. Its lights still show.
  veil: 'lit=mix(uBack*(.03+.20*day)+uLantern*glow*(.10+dark*.9),lit,smoothstep(.10,.80,clear));',
};
const SKYWHALE_BEND = /* glsl */ `
vec3 bend(vec3 p,float t,float s){
  float beat=t*.85+s,x=abs(p.x),side=p.x<0.?-1.:1.;
  // long, slow strokes, with the ends of its wings always a little behind
  float out_=smoothstep(.16,1.5,x);
  float a=(sin(beat)*.34+.10)*(.6+.4*aLife.y),b=sin(beat-1.0)*.42;
  float r=max(x-.2,0.);float wing=smoothstep(.2,.3,x)*smoothstep(-1.1,-.95,p.z);
  p.y+=wing*(sin(a)*r+b*r*r*.42);p.x-=wing*side*(1.-cos(a+b*r*.6))*r;
  float back_=smoothstep(.4,-1.2,p.z);
  p.y+=sin(beat*1.0-p.z*1.25-.6)*.10*back_*back_*(1.+max(0.,-1.2-p.z));
  p.x+=sin(t*.6+s+p.z*1.9)*.10*smoothstep(-1.4,-2.4,p.z);
  return p;}
`;

export const COATS: Record<Creature, Coat> = { grazer, whale, flyer, ray, petal, firefly, beetle, skywhale };
/** What has to be said before any of that. */
export const BENDS: Partial<Record<Creature, string>> = { ray: RAY_BEND, skywhale: SKYWHALE_BEND };
