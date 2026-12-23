import { NOISE } from './noise';

/** Points drawn at once. Phones promise room for 224 numbers of this kind. */
export const SCULPT_POINTS = 96;

/**
 * Adds strokes to what a world's owner has shaped so far. It is kept apart from
 * the terrain, so either can change without the other.
 * R height added · G how far the land beneath is smoothed · B lava, and the dark
 * rock round it · A bare peaks above 0, crater floors below
 */
export const SCULPT_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vDir;uniform samplerCube uBefore;uniform float uAny;uniform int uCount;
/** xyz is where; w is tool*2, plus 1 at the end of a stroke, plus its size. */
uniform vec4 uPoints[${SCULPT_POINTS}];
/** How far each has risen, 0-1. */
uniform float uGrown[${SCULPT_POINTS}];
${NOISE}
float ridges(vec3 p){
  float s=0.,a=.5,crest=1.;
  for(int i=0;i<5;i++){float n=1.-abs(snoise(p));n*=n;s+=n*a*crest;crest=clamp(n*1.6,0.,1.);p=p*2.07+vec3(5.2,1.3,8.1);a*=.52;}
  return s;
}
void main(){
  vec3 d=normalize(vDir);
  vec4 s=uAny>.5?textureLod(uBefore,d,0.):vec4(0.);
  float build=0.; // the stroke so far; where it crosses itself it gets no stronger
  for(int i=0;i<${SCULPT_POINTS};i++){
    if(i>=uCount)break;
    float code=floor(uPoints[i].w);float size=fract(uPoints[i].w);
    int tool=int(code*.5);bool ends=mod(code,2.)>.5;float grown=uGrown[i];
    vec3 c=normalize(uPoints[i].xyz);vec3 e=d-c;
    float q=length(e)/size;
    if(q<1.6){
      // Edges wander, or everything would come out perfectly round.
      float stray=snoise(d*(2.4/size)+4.)*.7+snoise(d*(5.6/size)-9.)*.3;
      if(tool==0){
        float k=clamp(1.-pow(q*(1.+.24*stray),2.),0.,1.);
        build=max(build,k*k*(3.-2.*k)*grown);
      }else if(tool==3){
        build=max(build,(1.-smoothstep(.42,1.,q*(1.+.26*stray)))*grown);
      }else if(tool==4){
        build=max(build,(1.-smoothstep(.5,1.,q))*grown);
      }else if(tool==2){
        float r=q*(1.+.07*stray);
        float inside=1.-smoothstep(.72,.96,r);
        float bowl=-(1.-smoothstep(.18,.86,r))*.85;
        float rim=exp(-pow((r-.93)/.15,2.))*.6;
        // The largest rebound in the middle.
        float peak=exp(-q*q*60.)*.5*smoothstep(.2,.36,size);
        // A new one breaks up whatever stood there.
        s.r=mix(s.r,s.r*.35,inside*grown);
        s.g=mix(s.g,max(s.g,.55),inside*grown);
        s.r+=(bowl+rim+peak)*(.13+.36*size)*grown;
        s.b*=1.-inside*grown;
        s.a=mix(s.a,-1.,inside*grown);
      }else{
        // Gullies and lava run outwards, so they follow the bearing from the summit.
        vec3 t=normalize(cross(c,abs(c.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.)));vec3 b=cross(c,t);
        vec2 way=normalize(vec2(dot(e,t),dot(e,b))+1e-5);
        if(q<1.){
          float gully=snoise(vec3(way*3.4,q*1.8+c.x*40.));
          float cone=pow(1.-q,1.7)*(1.+.16*gully*smoothstep(.1,.5,q));
          cone-=smoothstep(.17,.09,q)*.26;
          float flow=smoothstep(.62,.80,gully+.28*(1.-q))*smoothstep(.86,.2,q)*smoothstep(.06,.16,q);
          float lava=max(smoothstep(.15,.07,q),flow*.8)*smoothstep(.55,1.,grown);
          s.r+=cone*(.36+.45*size)*grown;
          s.b=max(s.b,max(.25*(1.-smoothstep(.45,.9,q))*grown,lava));
          s.a*=smoothstep(.2,1.,q);
        }
      }
    }
    if(ends&&build>0.){
      if(tool==0){
        float crest=ridges(d*(1.5/size)+vec3(7.3,1.9,4.1));
        // Higher each time, up to a point.
        s.r+=build*(.10+.30*size+.26*crest)*(1.-smoothstep(.30,.75,s.r));
        s.a=mix(s.a,1.,smoothstep(.08,.45,build));
        s.b*=1.-build*.8;
      }else if(tool==3){
        s.r-=build*.32*(1.-smoothstep(.25,.6,-s.r));
        s.a*=1.-build;s.b*=1.-build;
      }else if(tool==4){
        float wear=build*.72;
        s.g+=(1.-s.g)*wear;
        s.r*=1.-wear;s.b*=1.-wear;s.a*=1.-wear;
      }
    }
    if(ends)build=0.;
  }
  gl_FragColor=s;
}
`;
