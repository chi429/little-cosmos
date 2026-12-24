/** How stones look: what each is made of, and the light of whichever star is shining on it. */
import * as THREE from 'three';
import { OUTPUT } from '../../shaders/noise';
import { sharedUniforms } from '../shared';
import { gritOf } from './grit';

/** Everything they take from the world they lie on, by the name the world has for it. */
export const FROM_GROUND = ['uAtmos', 'uLife', 'uClear', 'uTemp', 'uColor', 'uEmber'] as const;

export const createStoneMaterial = () => {
  const { grit, slope } = gritOf();
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: sharedUniforms.uTime, uSun: sharedUniforms.uSun, uEncode: sharedUniforms.uEncode,
      uAtmos: { value: 0 }, uLife: { value: 0 }, uClear: { value: 1 }, uTemp: { value: 0 }, uColor: { value: new THREE.Color('#a8765a') },
      uFocus: { value: new THREE.Vector3(0, 0, 1) }, uStar: { value: new THREE.Vector3(1, 0, 0) }, uEyeAt: { value: new THREE.Vector3(0, 0, 2) }, uReach: { value: 0.27 },
      /** 0 while everything is changed for something else, 1 once it is all there. */
      uGrown: { value: 1 },
      /** Where the one that was tapped lies, and how high it has hopped; and how brightly its edge shows which one that is. */
      uHop: { value: new THREE.Vector4() }, uPick: { value: 0 },
      /** Where something has just come down, and how hot the ground is there; and the light of it on the way. */
      uEmber: { value: new THREE.Vector4(0, 0, 1, 0) }, uFlare: { value: new THREE.Vector4() },
      /** Where one is missing, because somebody has it in their hand. */
      uGone: { value: new THREE.Vector4() },
      /** In somebody's hand: 1. How far the violet torch has come on, and what this answers it with. */
      uHeld: { value: 0 }, uTorch: { value: 0 }, uGlow: { value: new THREE.Color(0, 0, 0) },
      /** Which way is up for whoever holds it, in the stone's own space. */
      uAbove: { value: new THREE.Vector3(0, 1, 0) },
      /** The spot the spark hits, in the stone's own space, and how bright it is by now. */
      uSpark: { value: new THREE.Vector4() }, uFlash: { value: new THREE.Color(1, 1, 1) },
      /** Something with only one thing in it: its colour and how dull it is, and what the air has done to the outside. See elements.ts. */
      uPure: { value: new THREE.Vector4() }, uSkin: { value: new THREE.Vector4() },
      /** The tile of rough surface; see grit.ts. */
      tGrit: { value: grit }, tSlope: { value: slope },
      /** What the light sees of the one in the hand, and how to get from a place on it to there. See HeldLight. */
      tShade: { value: null as THREE.Texture | null }, uLit: { value: new THREE.Matrix4() }, uCast: { value: 0 },
    },
    vertexShader: /* glsl */ `
      /** A number for this piece, what it is made of, and how deep in a hollow it lies. */
      attribute vec3 aBit;
      /** Where it lies and a number of its own; and how high the ground is there, and how big it is. */
      attribute vec4 aSpot;attribute vec2 aLie;
      uniform float uClear,uReach,uGrown,uHeld,uPick;uniform vec3 uFocus,uEyeAt,uStar;uniform vec4 uHop,uGone,uEmber,uFlare;
      varying vec3 vNor,vRest,vEye,vStar,vBit,vFlare;varying float vOwn,vPick,vHigh;
      float luck(float n){return fract(sin(aSpot.w*91.7+n*37.3)*43758.5);}
      void main(){
        // Everything is worked out in the stone's own space, where up is always y.
        vBit=aBit;vRest=position;vFlare=vec3(0.);vHigh=1.;vPick=0.;vOwn=aSpot.w;vNor=normal;
        if(uHeld>.5){
          vStar=uStar;vEye=uEyeAt-position;
          gl_Position=aBit.y>15.5?vec4(2.,2.,2.,1.):projectionMatrix*modelViewMatrix*vec4(position,1.);
          return;
        }
        vec3 d=aSpot.xyz;
        float near=distance(uEyeAt,d*(1.+aLie.x));
        float size=smoothstep(1.,.84,distance(d,uFocus)/uReach)*uClear*smoothstep(0.,.35,uGrown*1.35-luck(2.)*.35);
        // Nothing lies right in front of anybody's nose, or where somebody has just picked it up.
        size*=smoothstep(.014,.034,near)*(1.-uGone.w*step(distance(d,uGone.xyz),1e-4));
        if(size<.02){gl_Position=vec4(2.,2.,2.,1.);return;}
        float big=aLie.y*size,mine=step(distance(d,uHop.xyz),1e-4),hop=uHop.w*mine;vPick=mine*uPick;
        vec3 X=normalize(cross(vec3(.31,.93,.19),d));vec3 Z=cross(X,d);
        float round_=luck(12.)*6.283,c=cos(round_),s=sin(round_);mat2 about=mat2(c,-s,s,c);
        if(aBit.y>15.5){
          // The lower the sun, the longer its shadow, and it goes when the sun does.
          float high=dot(d,uStar);vec3 away=-(uStar-d*high);float flat_=length(away);away/=max(flat_,1e-4);
          float reach_=min(flat_/max(high,.05),3.4);
          vec3 p=X*position.x+Z*position.z;float ahead=max(dot(p,away),0.);
          p+=away*(ahead*reach_*1.45)*(1.-hop*.4);
          vStar=vec3(0.,high,0.);vRest=vec3(hop,high,length(position.xz));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(d*(1.+aLie.x+.00028)+p*big,1.);
          return;
        }
        // Hardly any of them lies as it was made: they have rolled over, and sunk in a little. Crystals stay where they grew.
        vec3 q=position;float part=aBit.y;bool sand=abs(part-4.)<.5,grew=part>14.5||abs(part-8.)<.5||abs(part-11.)<.5||sand,beds=abs(part-10.)<.5,flat_=abs(part-3.)<.5||abs(part-12.)<.5;
        float over=grew?0.:(luck(5.)-.5)*(beds?.34:flat_?.45:1.25),co=cos(over),so=sin(over);mat2 roll=mat2(co,so,-so,co);
        q.y-=.4;q.yz=roll*q.yz;q.y+=.4;if(sand)q.y*=.5;else q.y-=grew?.02:beds?.06:flat_?.02+.05*luck(6.):.09+.10*luck(6.);
        vHigh=q.y;q.xz=about*q.xz;
        vec3 at=d*(1.+aLie.x-.0004)+(X*q.x+d*(q.y+hop)+Z*q.z)*big;
        vec3 eye=(uEyeAt-at)/big;
        vStar=vec3(dot(X,uStar),dot(d,uStar),dot(Z,uStar));vStar.xz=vStar.xz*about;vStar.yz=vStar.yz*roll;
        vEye=vec3(dot(X,eye),dot(d,eye),dot(Z,eye));vEye.xz=vEye.xz*about;vEye.yz=vEye.yz*roll;
        if(uFlare.w+uEmber.w>.003){
          vec3 f=uFlare.xyz-at;float far=length(f);f*=uFlare.w/(far*(.3+far*far));
          // From underneath, where the ground has melted.
          vec3 e=uEmber.xyz*.985-at;far=length(e);f+=e/far*uEmber.w*exp(-far*far*190.);
          vFlare=vec3(dot(X,f),dot(d,f),dot(Z,f));vFlare.xz=vFlare.xz*about;vFlare.yz=vFlare.yz*roll;
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(at,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vNor,vRest,vEye,vStar,vBit,vFlare;varying float vOwn,vPick,vHigh;
      uniform float uEncode,uTime,uAtmos,uLife,uTemp,uHeld,uTorch,uCast;uniform vec3 uSun,uColor,uGlow,uFlash,uAbove;uniform vec4 uSpark,uPure,uSkin;
      uniform sampler2D tGrit,tSlope;uniform highp sampler2D tShade;uniform mat4 uLit;
      vec3 scatter(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
      /** The nearest of many points and how far it is; and then how much further the next one, and a number for the nearest. */
      vec4 site;
      vec2 cells(vec3 p){
        vec3 c=floor(p);float a=9.,b=9.,own=0.;
        for(int i=0;i<27;i++){
          vec3 k=vec3(float(i%3),float((i/3)%3),float(i/9))-1.;vec3 h=scatter(c+k);
          vec3 to=c+k+h-p;float far=dot(to,to);
          if(far<a){b=a;a=far;own=h.x;site=vec4(p+to,0.);}else if(far<b)b=far;
        }
        site.w=sqrt(a);
        return vec2(sqrt(b)-sqrt(a),own);
      }
      float mist(vec3 p){
        vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        #define R(a,b,c) scatter(i+vec3(a,b,c)).r
        return mix(mix(mix(R(0.,0.,0.),R(1.,0.,0.),f.x),mix(R(0.,1.,0.),R(1.,1.,0.),f.x),f.y),mix(mix(R(0.,0.,1.),R(1.,0.,1.),f.x),mix(R(0.,1.,1.),R(1.,1.,1.),f.x),f.y),f.z);
      }
      /** The rough tile, laid over it from three sides: how high, which crystal, how cracked, how deep a bubble; and which way it leans. */
      struct Grit{vec4 v;vec3 lean,dent;};
      Grit grit(vec3 p,vec3 w,float s){
        vec2 a=p.zy*s+.13,b=p.xz*s+.47,c=p.xy*s+.79;
        vec4 x=texture2D(tSlope,a)*2.-1.,y=texture2D(tSlope,b)*2.-1.,z=texture2D(tSlope,c)*2.-1.;
        return Grit(texture2D(tGrit,a)*w.x+texture2D(tGrit,b)*w.y+texture2D(tGrit,c)*w.z,
          vec3(0.,x.y,x.x)*w.x+vec3(y.x,0.,y.y)*w.y+vec3(z.xy,0.)*w.z,vec3(0.,x.w,x.z)*w.x+vec3(y.z,0.,y.w)*w.y+vec3(z.zw,0.)*w.z);
      }
      vec3 tilt(vec3 N,vec3 g,float k){return normalize(N-k*(g-N*dot(g,N)));}
      /** What is reflected in something shiny. In the hand: a dim room, a wide window up behind the player, and a narrow one far off to the side. */
      vec3 room(vec3 R,vec3 L,float blur,float sunny){
        float up=dot(R,uAbove);
        if(uHeld<.5)return mix(uColor*.16*sunny,mix(vec3(.008,.011,.022),vec3(.20,.33,.52)*sunny,min(1.,uAtmos*1.6)),smoothstep(-.12-blur*.5,.20+blur*.5,up));
        vec3 side=normalize(cross(uAbove,L)),far=normalize(side*.86-L*.42+uAbove*.12);
        vec3 seen=mix(vec3(.022,.019,.018),vec3(.13,.155,.20),smoothstep(-.5,1.,up))+vec3(.30,.28,.25)*pow(max(dot(R,L),0.),4.);
        vec2 w=vec2(dot(R,side),dot(R,normalize(cross(L,side))));
        float ahead=dot(R,L);
        vec2 pane=smoothstep(vec2(.36,.24)+blur*1.3,vec2(.30,.18)-blur*.7,abs(w));
        // The bars of the window.
        float bars=mix(1.,smoothstep(.0,.022,abs(w.x)),1.-min(1.,blur*4.));
        seen+=vec3(1.9,1.8,1.62)*pane.x*pane.y*smoothstep(-.1-blur*2.,.1+blur*2.,ahead)*bars/(1.+blur*3.);
        seen+=vec3(.50,.62,.82)*smoothstep(.90-blur*1.6,.96+blur*.4,dot(R,far));
        // And a lamp overhead, and a tall one to the right, as in a room where stones are photographed.
        seen+=vec3(.95,.93,.88)*smoothstep(.80-blur*1.6,.90+blur,up)*.8;
        seen+=vec3(.80,.86,1.)*smoothstep(.10+blur*1.4,.05-blur*.5,abs(w.x-.66))*smoothstep(.62,.40,abs(up-.10))*smoothstep(-.1-blur*2.,.1+blur*2.,dot(R,L+side))*.9;
        seen+=vec3(.36,.34,.33)*smoothstep(.17+blur*1.5,.08-blur*.6,abs(up+.52));
        return seen;
      }
      /** How much of the light gets to a place on the one in the hand, past the rest of it. */
      float lit(vec3 p,vec3 N,vec3 L){
        if(uCast<.5)return 1.;
        vec3 at=(uLit*vec4(p+N*.012,1.)).xyz;float sum=0.;vec2 step_=1.4/vec2(textureSize(tShade,0));
        for(int i=0;i<9;i++)sum+=step(at.z-.0045,texture2D(tShade,at.xy+(vec2(float(i%3),float(i/3))-1.)*step_).r);
        return sum/9.;
      }
      void main(){
        int part=int(vBit.y+.5);
        float soft=.10+.16*uAtmos,sunny=uHeld>.5?1.:smoothstep(-soft*.4,soft,part==16?vRest.y:vStar.y);
        if(part==16){
          // Sharp where there is no air, and softer where there is.
          float dim=smoothstep(1.,mix(.82,.45,min(1.,uAtmos*2.)),vBit.x)*sunny*mix(.86,.52,min(1.,uAtmos*2.))*(1.-vRest.x*.5);
          gl_FragColor=vec4(0.,0.,.004,dim);
          ${OUTPUT}
          return;
        }
        vec3 V=normalize(vEye),L=normalize(vStar),N0=normalize(vNor),N=N0;
        float hollow=max(vBit.z,0.),ridge=max(-vBit.z,0.),own=fract(vOwn*13.7+vBit.x);
        vec3 q=vRest+vec3(own*3.1,0.,own*1.7);
        vec3 w=pow(abs(N0),vec3(5.));w/=w.x+w.y+w.z;
        // Stretched for whatever has been drawn out or laid down in beds.
        vec3 along=part==9?vec3(.36,1.,1.):part==10?vec3(.55,1.5,.55):vec3(1.);
        Grit A=grit(q*along,w,.9),B=grit(q*along+.31,w,3.3);A.lean*=along;A.dent*=along;B.lean*=along;B.dent*=along;
        // Rock is hardly ever the colour of the land it lies on, but it takes after it.
        float grey=dot(uColor,vec3(.3,.6,.1));vec3 takes=mix(vec3(1.),mix(vec3(grey),uColor,.55)/max(grey,.04),.30);
        vec3 col=vec3(.2),f0=vec3(.035),inner=vec3(0.);float rough=.92,ao=1.,through=0.,metal=0.,glows=0.,mirror=0.,dusty=.35,there=1.;
        float m=A.v.r*.55+B.v.r*.45,patch_=mist(q*1.9)*.6+A.v.r*.4;
        if(part==0||part==15){
          // Dark lava: a salt and pepper of crystals too small to name, a few large enough to see, and rust where the weather gets at it.
          col=mix(vec3(.018,.017,.018),vec3(.080,.075,.072),smoothstep(.22,.82,m))*mix(.62,1.42,B.v.g);
          col=mix(col,vec3(.23,.225,.21),smoothstep(.90,.95,A.v.g)*.62);
          col=mix(col,vec3(.085,.105,.022),smoothstep(.10,.05,A.v.g)*.8);
          col=mix(col,vec3(.095,.054,.030)*(.6+.8*m),smoothstep(.56,.80,patch_)*.42)*takes;
          if(part==15){col=mix(col*1.5+.02,vec3(.34,.30,.09),smoothstep(.40,.68,m+.12*vRest.y)*.8);}
          N=tilt(tilt(N,A.lean,.62),B.lean,.46);
          if(part==0){N=tilt(tilt(N,A.dent,2.4),B.dent,1.5);ao*=(1.-.88*A.v.a)*(1.-.72*B.v.a);}
        }else if(part==9){
          // Froth, set hard: nothing but fine bubbles, drawn out into threads.
          col=mix(vec3(.24,.205,.165),vec3(.50,.455,.385),smoothstep(.2,.8,m))*mix(.84,1.12,B.v.g);
          col=mix(col,vec3(.30,.19,.10),smoothstep(.60,.80,patch_)*.4);
          N=tilt(tilt(tilt(N,A.lean,.5),A.dent,1.7),B.dent,1.6);N=tilt(N,B.lean,.5);
          ao*=(1.-.74*A.v.a)*(1.-.70*B.v.a);rough=.97;dusty=.1;
        }else if(part==1){
          // Glass. Rings run out from wherever each piece was struck off.
          vec2 c=cells(q*1.35+own*7.);vec3 out_=q-(site.xyz-own*7.)/1.35;
          float far=length(out_),wave=sin(far*58.+7.*mist(q*2.6))*smoothstep(.95,.15,far)*smoothstep(.0,.10,c.x)*.6+sin(far*23.)*.5;
          N=tilt(N,out_/max(far,.02),wave*.26);
          vec2 c2=cells(q*3.7+own*3.);vec3 out2=q-(site.xyz-own*3.)/3.7;N=tilt(N,out2/max(length(out2),.02),(.35+.65*sin(length(out2)*120.))*.10*step(.45,c2.y));N=tilt(N,A.lean,.012);
          float dust=smoothstep(.62,.90,B.v.r)*smoothstep(.45,.8,patch_)*.35;
          col=mix(vec3(.0025,.0025,.003),vec3(.09,.08,.07),dust*.32);
          rough=mix(.055,.62,dust);f0=vec3(.085);mirror=1.-dust*.8;dusty=.10;
          // It is brown where it is thin enough to see through.
          inner=vec3(.060,.030,.012)*pow(1.-abs(dot(N0,V)),4.)*sunny*(1.-dust);
          float seam=smoothstep(.05,.0,c.x)*smoothstep(.55,.05,vRest.y);
          inner+=vec3(2.6,.55,.06)*seam*smoothstep(420.,900.,uTemp)*(.7+.3*sin(uTime*.7+vOwn*20.+q.x*4.))*(1.-uHeld);
        }else if(part==2){
          // Old ice, pressed until it is blue: clear in places, cracked and full of tiny bubbles in others, with frost on top.
          N=tilt(tilt(N,A.lean,.12),B.lean,.05);
          vec3 in_=refract(-V,N,.76);float white=0.,deep_=0.;
          for(int i=1;i<=3;i++){vec3 p=q+in_*.13*float(i);vec4 g=grit(p,w,.62+.1*float(i)).v;white+=(g.b*.8*smoothstep(.35,.6,mist(p*2.7+4.))+smoothstep(.50,.78,mist(p*5.)*.6+mist(p*13.)*.4)*.42+smoothstep(.3,.8,g.a)*.10)*(1.15-.28*float(i));deep_+=mist(p*2.3);}
          float edge=pow(1.-abs(dot(N0,V)),2.);
          float snow=smoothstep(.50,.86,N0.y*.46+mist(q*4.7)*.34+B.v.r*.30+hollow*.25)*.85;
          float frost=clamp(snow+smoothstep(.10,.75,ridge)*.55+A.v.b*.35,0.,1.);
          col=mix(vec3(.012,.100,.200),vec3(.13,.36,.48),clamp(smoothstep(.25,.75,deep_/3.)*.8+edge*.5,0.,1.));
          inner=room(in_,L,.25,sunny)*vec3(.16,.42,.55)*(1.-frost)*.55;
          col=mix(col,vec3(.55,.68,.75),clamp(white*.62,0.,.85));col=mix(col,vec3(.66,.72,.76)*(.80+.3*B.v.r),frost*.85);
          N=tilt(N,B.lean,frost*.55);
          rough=mix(.10,.75,max(frost,.12*m));mirror=1.-frost;through=.75-.35*frost;f0=vec3(.022);dusty=.04;
        }else if(part==3){
          // Rolled about until it is smooth, but never shiny once it is dry. One old crack has filled up with something white.
          vec3 one=own<.3?vec3(.060,.060,.062):own<.6?vec3(.125,.110,.095):vec3(.17,.165,.155);
          col=one*mix(.62,1.40,B.v.g)*mix(.78,1.22,m)*takes;
          float bent=dot(q,normalize(vec3(.35,.86,-.36)))+.10*(mist(q*1.7)-.5)+.035*(A.v.r-.5)-.42;
          float vein=smoothstep(.030*(.35+mist(q*3.1+5.)),.0,abs(bent)-.004)+.55*smoothstep(.007,.001,abs(bent+.17+.05*mist(q*2.3)))+A.v.b*.25;
          col=mix(col,vec3(.44,.425,.39)*mix(.78,1.1,B.v.g),clamp(vein,0.,1.)*step(.02,1.-own*.98)*.9);
          col=mix(col,col*.45,smoothstep(.72,.92,A.v.r)*.5);
          N=tilt(tilt(N,A.lean,.13),B.lean,.20);N=tilt(N,B.dent,.5*step(.35,A.v.r));ao*=1.-.35*B.v.a*step(.35,A.v.r);
          rough=mix(.55,.72,m);dusty=.22;
        }else if(part==4){
          // Every grain of it has a colour of its own.
          Grit C=grit(q+.17,w,uHeld>.5?3.6:7.5);
          vec3 pale=mix(uColor*vec3(.80,.72,.66),vec3(.46,.34,.22),uHeld>.5?.42:.16);
          col=pale*mix(.42,1.45,C.v.g);
          col=mix(col,vec3(.055,.050,.048),smoothstep(.12,.05,C.v.g)*.85);col=mix(col,vec3(.62,.56,.46),smoothstep(.88,.95,C.v.g)*.7);
          float wave=sin((vRest.x+sin(vRest.z*3.1+vOwn*9.)*.12+mist(q*3.)*.12)*34.);
          vec3 lee=vec3(cos((vRest.x+mist(q*3.)*.12)*34.),0.,0.);
          if(uHeld<.5){N=tilt(N,lee,.10*smoothstep(.02,.2,vRest.y));col*=1.+.10*wave;}
          N=tilt(tilt(tilt(N,C.lean,.85),B.lean,.55),A.lean,.28);
          ao*=mix(.45,1.,smoothstep(.12,.55,C.v.r));rough=.95;dusty=0.;
          inner=vec3(1.,.95,.85)*uSun*.55*smoothstep(.985,1.,fract(C.v.g*17.+dot(N0,V)*6.))*step(.7,C.v.r)*max(dot(N0,L),0.)*sunny;
        }else if(part==5){
          // Bits of older rock, large and small, stuck together by the blow that broke them.
          vec3 bent=q+(vec3(A.v.r,B.v.r,m)-.5)*.13;
          vec2 a=cells(bent*2.9),b=cells(bent*7.5+3.);
          float bits=max(step(.66,a.y)*smoothstep(.03,.13,a.x),step(.74,b.y)*smoothstep(.04,.16,b.x)*.8);
          vec3 paste=mix(vec3(.050,.048,.047),vec3(.135,.128,.120),smoothstep(.2,.8,m))*mix(.72,1.28,B.v.g);
          vec3 bit=mix(vec3(.155,.150,.142),vec3(.30,.29,.272),fract(a.y*7.))*mix(.78,1.16,B.v.r)*mix(.85,1.1,B.v.g);
          col=mix(paste,bit,bits*.72)*takes;col*=1.-.45*A.v.b;
          N=tilt(tilt(N,A.lean,.85),B.lean,.62);N=tilt(N,B.dent,.55);ao*=(1.-.45*B.v.a)*mix(.72,1.,smoothstep(.15,.5,m));
          glows=mix(.05,1.,bits);rough=.96;dusty=.5;
        }else if(part==6){
          // Metal, with a skin that burnt black on the way down, rust in the dents, and bare where it has been rubbed.
          float bare=smoothstep(-.05,.55,ridge-hollow*.5+(m-.5)*1.1),rust=smoothstep(.50,.78,patch_+hollow*.16-ridge*.2);
          N=tilt(tilt(N,A.lean,.24),B.lean,.20);N=tilt(N,B.dent,.4);
          f0=mix(vec3(.150,.132,.120),vec3(.46,.44,.41),bare);
          f0=mix(f0,vec3(.13,.060,.026),rust*.85);col=mix(vec3(.012,.010,.009),vec3(.115,.048,.018)*(.5+B.v.r),rust);
          rough=mix(mix(.50,.29,bare),.90,rust)+.12*(B.v.r-.5);metal=1.-rust*.75;mirror=1.;ao*=mix(.6,1.,smoothstep(.15,.5,m))*(1.-.3*B.v.a);dusty=.10;
        }else if(part==7){
          // A drop of melted rock: clear, with bubbles caught in it, and pecked at by dust ever since.
          vec3 tint=own<.34?vec3(.50,.27,.055):own<.67?vec3(.16,.30,.17):vec3(.27,.285,.29);
          float peck=smoothstep(.55,.95,B.v.a)*step(.55,A.v.r);
          N=tilt(N,B.dent,.55*step(.55,A.v.r));N=tilt(N,A.lean,.03);N=tilt(N,B.lean,.015+.20*peck);
          vec3 in_=refract(-V,N,.64);float air=0.,dark_=0.,through_=-2.*dot(in_,N0);
          vec3 p2=normalize(N0+in_*through_),out_=refract(in_,-p2,1.55);if(dot(out_,out_)<.5)out_=reflect(in_,-p2);
          for(int i=1;i<=3;i++){vec3 p=q+in_*.21*float(i);vec2 c=cells(p*7.1);float r_=.07+.12*fract(c.y*7.);air+=(smoothstep(r_,r_-.03,site.w)-.75*smoothstep(r_-.025,r_-.07,site.w))*step(.70,c.y)*(1.2-.3*float(i));dark_+=smoothstep(.45,.75,mist(p*3.1)*.7+mist(p*9.)*.3);}
          vec3 SUN_=vec3(1.,.955,.88)*uSun;
          // The light goes right through, and gathers on the far side.
          float gathers=max(dot(p2,-L),0.);vec3 left=exp(-(1.-tint/max(tint.r,max(tint.g,tint.b)))*through_*1.35);
          inner=left*(room(out_,L,.42,sunny)*.72+SUN_*sunny*(1.5*pow(gathers,14.)+.30*pow(gathers,3.))+vec3(.020,.024,.032))*(1.-.24*dark_)+left*air*(.16+.7*gathers)*sunny;
          float dust=smoothstep(.60,.90,m)*smoothstep(.50,.72,patch_)*.45;
          inner*=1.-dust*.85;col=mix(tint*.015,vec3(.16,.15,.14)*mix(.7,1.2,B.v.g),max(dust,peck*.5));
          rough=mix(.05,.85,max(dust,peck*.6));mirror=1.-max(dust,peck*.5);f0=vec3(.07);dusty=.05;
        }else if(part==8){
          // Crystals the light gets into, paler where they are thin, with growth lines and a dusting of their own crumbs.
          float line=sin(dot(q,normalize(vec3(.2,1.,.1)))*150.+B.v.r*3.)*.5+.5;
          vec3 in_=refract(-V,N0,.52);vec4 g=grit(q+in_*.10,w,1.7).v;
          vec2 c=cells((q+in_*.10)*7.);vec3 p_=(q+in_*.2)*3.1;vec3 back_=reflect(in_,normalize(vec3(.35,.8,.3)+1.1*(vec3(mist(p_),mist(p_+7.),mist(p_+13.))-.5)));
          col=mix(vec3(.21,.105,.002),vec3(.50,.40,.022),clamp(smoothstep(.0,.60,vRest.y)*.45+.45*own+.10*(c.y-.3),0.,1.));
          inner=room(back_,L,.50,sunny)*vec3(.95,.72,.07)*.50*(1.-smoothstep(.56,.80,m)*.75)*ao*(1.-hollow*.8);
          col=mix(col,vec3(.74,.70,.32),clamp(g.b*.55+smoothstep(.60,.85,g.r)*.45,0.,.75));
          float crumb=smoothstep(.52,.78,m)*.65;col=mix(col,vec3(.68,.61,.20)*mix(.7,1.15,B.v.g),crumb);
          N=tilt(tilt(N,A.lean,.10),B.lean,.10+.45*crumb);N=tilt(N,vec3(.1,1.,.1),(line-.5)*.05);
          rough=mix(.24,.82,crumb);f0=vec3(.09);mirror=.8*(1.-crumb);through=.72;dusty=.05;
        }else if(part==14&&uPure.w>1.5&&vBit.x<.5){
          // A gas, shut in glass. With electricity running through it, it shines, and most of all down the middle.
          float mid=max(dot(normalize(vec3(N0.x,0.,N0.z)+1e-4),normalize(vec3(V.x,0.,V.z)+1e-4)),0.),on=step(2.5,uPure.w);
          float wall=smoothstep(.48,.84,mid),low=mix(1.,smoothstep(1.02,.10,vRest.y+.25*(mist(q*2.2)-.5)),1.-on),core=pow(mid,9.);
          inner=mix(uPure.rgb*(.10+.62*smoothstep(.1,1.,mid))*(.75+.5*mist(q*2.6)),uPure.rgb*(.05+.42*wall*mid*mid+1.7*core)+vec3(.85,.80,.90)*pow(mid,40.)*.85,on);
          // The glass itself shows only at its edges.
          float glass=smoothstep(.50,.12,mid);inner+=vec3(.16,.20,.24)*glass*(1.+.8*max(dot(N0,L),0.));
          there=mix(.03+.58*mid*low+.25*glass,.12+.30*glass+.85*smoothstep(.45,.95,mid),on);
          col=vec3(0.);rough=.05;f0=vec3(.05);mirror=1.;dusty=0.;
        }else if(part==14){
          bool cap=vBit.x>.5&&uPure.w>1.5;vec3 shine=cap?vec3(.60,.59,.57):uPure.rgb;float dull=cap?.34:uPure.w;
          float skin=smoothstep(.40,.72,patch_+hollow*.35-ridge*.30+(uSkin.w-.5)*.5)*step(.01,uSkin.w);
          N=tilt(tilt(N,A.lean,.10+.30*dull),B.lean,.06+.24*dull);N=tilt(N,B.lean,skin*.3);
          f0=mix(shine*mix(.86,1.08,m),vec3(.04),skin);col=mix(vec3(.006),uSkin.rgb*mix(.72,1.2,B.v.g),skin);
          rough=mix(dull+.10*(B.v.r-.5),.92,skin);metal=1.-skin;mirror=1.;ao*=mix(.72,1.,smoothstep(.1,.45,m));dusty=0.;
        }else if(part==10){
          // Mud that settled a little at a time, in beds as thin as pages. Sand came with the floods, and stands out.
          float at=vRest.y+.030*(mist(q*vec3(1.4,.4,1.4))-.5)+.010*(A.v.r-.5);
          float line=mist(vec3(at*46.,vOwn*50.,1.)),wide=mist(vec3(at*11.,vOwn*31.,5.)),leaf=mist(vec3(at*130.,3.,vOwn*9.));
          vec3 warm=mix(mix(vec3(grey),uColor,.75)*.75,vec3(.235,.125,.080),.55);
          col=mix(warm*.42,mix(warm,vec3(.42,.33,.235),.50),smoothstep(.28,.72,wide));
          col*=mix(.70,1.22,line)*mix(.86,1.12,leaf)*mix(.84,1.14,B.v.g);
          // Broken across, it shows its beds; along them, only dust and dried mud.
          float top=smoothstep(.55,.9,abs(N0.y));col=mix(col,warm*mix(.75,1.15,m),top*.7);
          col*=1.-.62*A.v.b*(1.-top*.3);
          N=tilt(N,vec3(0.,1.,0.),(line-.5)*.55*(1.-top));N=tilt(tilt(N,A.lean,.45),B.lean,.50);
          ao*=1.-.35*smoothstep(.42,.22,line)*(1.-top);rough=.96;dusty=.55;
        }else if(part==11){
          // Clear at heart, clouded where brine was caught, and split along flat planes. Handled salt is always a little scratched.
          vec3 in_=refract(-V,N0,.65);float cloud=0.,split=0.;
          vec3 back_=reflect(in_,normalize(vec3(.9,.25,.35)+.35*(vec3(mist(q*2.1),mist(q*2.1+7.),mist(q*2.1+13.))-.5)));
          for(int i=1;i<=3;i++){vec3 p=q+in_*.11*float(i);cloud+=smoothstep(.42,.75,mist(p*4.1)*.65+mist(p*11.)*.35);vec4 g=grit(p,w,.8).v;split+=g.b*(1.2-.3*float(i))+smoothstep(.55,.9,g.a)*.3;}
          // Steps where it grew from the edges in.
          float steps=smoothstep(.55,.9,ridge)*0.;
          float clay=smoothstep(.62,.90,patch_+hollow*.35)*.45;
          float white=clamp(.08+smoothstep(.12,.75,cloud/3.)*.72+split*.5+ridge*.35+smoothstep(.62,.9,m)*.3+smoothstep(.2,.9,1.-abs(dot(N0,V)))*.12,0.,1.);
          col=mix(vec3(.075,.080,.088),vec3(.64,.635,.62),white);
          inner=(room(back_,L,.55,sunny)*.45+room(in_,L,.45,sunny)*.35)*vec3(.95,.97,1.)*(1.-white*.75)*(1.-hollow*.7);
          col=mix(col,vec3(.42,.27,.19)*mix(.7,1.2,B.v.g),clay*.6);
          float worn=smoothstep(.55,.8,m)*.6+steps*.4;
          N=tilt(tilt(N,A.lean,.10),B.lean,.07+.35*max(worn,clay));N=tilt(N,B.dent,.35*step(.5,A.v.r));
          rough=mix(.13,.80,max(worn,clay));f0=vec3(.045);mirror=1.-max(worn,clay);through=.78;glows=(.55+.45*mist(q*6.))*(1.-clay*.6);dusty=.05;
        }else if(part==12){
          // Snow that has packed down into ice: grains that glitter, and a little of the light lost inside.
          Grit C=grit(q+.17,w,7.);
          col=mix(vec3(.40,.345,.30),vec3(.57,.555,.53),smoothstep(.10,.75,m+.25*N0.y-hollow*.35))*mix(.84,1.10,C.v.g);
          N=tilt(tilt(tilt(N,A.lean,.60),B.lean,.55),C.lean,.45);
          inner=vec3(1.)*uSun*sunny*max(dot(N0,L),0.)*1.5*smoothstep(.975,1.,fract(C.v.g*13.+dot(N0,V)*7.+dot(N0,L)*2.));
          float clear_=smoothstep(.58,.34,A.v.r*.6+mist(q*3.3)*.4)*(uHeld>.5?.75:.35);vec3 in_=refract(-V,N,.8);
          col=mix(col,vec3(.20,.215,.235)*mix(.8,1.2,mist((q+in_*.2)*6.)),clear_);inner+=room(in_,L,.2,sunny)*.35*clear_;
          ao*=mix(.72,1.,smoothstep(.15,.55,B.v.r));rough=mix(.80,.24,clear_);mirror=clear_;f0=vec3(.03);through=.5;dusty=.03;
        }else{
          // As dark as coal and hardly holding together, with a few pale grains from before there were any worlds.
          col=mix(vec3(.0125,.0120,.0125),vec3(.046,.043,.042),smoothstep(.2,.85,m))*mix(.60,1.45,B.v.g);
          vec2 c=cells(q*9.5);float drop=smoothstep(.34,.22,site.w)*step(.80,c.y);
          col=mix(col,vec3(.105,.094,.082)*mix(.6,1.2,B.v.r),drop*.7);
          col=mix(col,vec3(.34,.33,.31),smoothstep(.955,.985,A.v.g)*.7+smoothstep(.965,.99,B.v.g)*.35);
          N=tilt(tilt(N,A.lean,1.0),B.lean,.75);N=tilt(N,A.dent,.4);ao*=mix(.55,1.,smoothstep(.15,.55,m))*(1.-.35*A.v.b);rough=.97;dusty=.22;
        }
        // Dust settles on top, and stays in the hollows, unless something is growing there.
        vec3 dust=mix(vec3(grey),uColor,uHeld>.5?.45:.9)*.62;
        float lies=smoothstep(.45,.95,N0.y+(m-.5)*.8)*(uHeld>.5?.25:1.)+smoothstep(.15,.8,hollow+(m-.5)*.5)*.6;
        lies=clamp(lies,0.,1.)*dusty*(1.-uLife*.8)*(1.-ridge*.5);
        col=mix(col,dust*mix(.75,1.15,B.v.g),lies);rough=mix(rough,.97,lies);mirror*=1.-lies;metal*=1.-lies;
        // Dark in every hollow, and underneath, where it touches the ground.
        ao*=1.-.72*smoothstep(.0,1.,hollow);if(uHeld<.5&&part!=4)ao*=mix(.35,1.,smoothstep(-.02,.26,vHigh));

        vec3 SUN=vec3(1.,.955,.88)*uSun;
        float nv=max(dot(N,V),.03),nl=dot(N,L),thrown=lit(vRest,N0,L);
        // Light that has got in comes out again round the corner.
        float open_=mix(smoothstep(-.03,.16,dot(N0,L))*thrown,1.,0.),wrap=through*.45;
        float day=max(0.,(nl+wrap)/(1.+wrap))*mix(open_,mix(1.,thrown,.55),through)*sunny;
        if(uHeld<.5&&part!=4)day*=mix(.25,1.,smoothstep(-.01,.12,vHigh));
        // Dusty rock sends light back the way it came, so that it is flat and bright when the sun is behind you.
        float s_=dot(L,V)-nl*dot(N,V),flat_=1.+.38*s_/(s_>0.?max(max(nl,nv),.05):1.)*step(.5,rough);
        vec3 lit_=col*(1.-metal)*SUN*day*max(flat_*.94,0.)*1.72*mix(1.,ao,.55);
        // From the sky, and from the ground, which is the only light there is in the shade where there is no air.
        vec3 sky=uHeld>.5?mix(vec3(.040,.036,.036),vec3(.110,.128,.165),.5+.5*dot(N,uAbove))+vec3(.10,.125,.17)*max(dot(N,normalize(cross(uAbove,L)*.85-L*.5)),0.)
          :vec3(.055,.095,.150)*(.6+.4*N.y)*min(1.,uAtmos*2.2)*smoothstep(-.12,.35,vStar.y)+uColor*.075*(.5-.5*N.y)*sunny+vec3(.010,.013,.020);
        lit_+=col*(1.-metal)*sky*ao*1.6;
        vec3 H=normalize(L+V);float nh=max(dot(N,H),0.),a2=max(rough*rough,.0035);a2*=a2;
        float d_=nh*nh*(a2-1.)+1.,k_=(rough+1.)*(rough+1.)*.125,nlc=max(nl,0.);
        vec3 F=f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-max(dot(V,H),0.),5.);
        lit_+=SUN*F*min(a2/(d_*d_)*nlc/(4.*(nlc*(1.-k_)+k_)*(nv*(1.-k_)+k_)),14.)*open_*sunny*1.72*ao*(uHeld>.5&&rough<.2?.25:1.);
        if(mirror>.01||metal>.01){
          vec3 Fr=f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-nv,5.);
          lit_+=room(reflect(-V,N),L,mix(rough*rough,rough*.75,metal),sunny)*Fr*max(mirror,metal)*ao*mix(1.,.45+.55*thrown,.6);
        }
        lit_+=col*through*SUN*sunny*.42*pow(max(dot(-L,V)*.5+.5,0.),2.)*(1.-abs(dot(N0,V))*.6)*ao;
        lit_+=inner*mix(1.,ao,.6);
        // By starlight, just enough to see them by.
        lit_+=mix(col,f0,metal)*ao*vec3(.09,.13,.22)*smoothstep(.06,-.16,vStar.y)*(uHeld>.5?0.:.26);
        float flare_=length(vFlare);
        if(flare_>.002)lit_+=vec3(1.,.56,.27)*(mix(col,f0*.7,metal)*(1.9*max(dot(N,vFlare),0.)+.18*flare_)*ao+f0*flare_*pow(max(dot(reflect(-V,N),vFlare/flare_),0.),mix(40.,4.,rough))*1.4);
        lit_+=vec3(1.,.80,.46)*vPick*(.03+.8*pow(1.-abs(dot(N0,V)),2.6));
        if(uTorch>.001){
          vec3 violet=mix(col,f0*.5,metal)*ao*vec3(.10,.03,.34)*(.35+.65*max(nl,0.)*thrown)+vec3(.16,.05,.55)*pow(nh,18.)*.35*(1.-rough*.8);
          lit_=mix(lit_,violet+uGlow*glows*(.22+.78*nv)*(.6+.4*max(nl,0.))*ao,uTorch);
        }
        if(uSpark.w>.001){
          float off=distance(vRest,uSpark.xyz);
          lit_+=uFlash*uSpark.w*(2.6*smoothstep(.10,.0,off)+1.1*exp(-off*off*26.)+.34*exp(-off*off*3.)*ao);
        }
        // A dune has no edge. It is only where the sand is deeper.
        gl_FragColor=vec4(lit_,part==4&&uHeld<.5?smoothstep(.0,.10,vRest.y):min(1.,there+(there<1.?dot(lit_,vec3(.3)):0.)));
        ${OUTPUT}
      }`,
  });
};
