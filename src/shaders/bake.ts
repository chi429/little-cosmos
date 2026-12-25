import { NOISE } from './noise';

export const BAKE_VERTEX = /* glsl */ `
varying vec3 vDir;
void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;

/**
 * Terrain fields for solid worlds. Everything that changes during play (sea
 * level, ice, plants) is a threshold over these, so nothing is ever re-baked.
 * R height · G variation · B craters (signed) · A cloud density
 * On volcanic worlds B holds vents and the lava running from them instead.
 */
export const BAKE_SOLID = /* glsl */ `
precision highp float;
varying vec3 vDir;uniform float uSeed,uDetail;uniform int uLand;
${NOISE}
float craters(vec3 p,float density){
  vec3 i=floor(p),f=fract(p);float h=0.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
    vec3 g=vec3(x,y,z);vec3 r=hash33(i+g+uSeed);
    if(r.z>density)continue;
    float size=.22+.36*fract(r.x*7.31);
    float d=length(g+.25+.5*r-f)/size;
    if(d<1.5){
      float bowl=-(1.-smoothstep(0.,.86,d))*.85;
      float rim=exp(-pow((d-.93)/.14,2.))*.6;
      h+=(bowl+rim)*size;
    }
  }
  return h;
}

// Chains of sharp ridges: each finer layer grows only on the crests of the last.
float ridges(vec3 p){
  float s=0.,a=.5,crest=1.;
  for(int i=0;i<6;i++){float n=1.-abs(snoise(p));n*=n;s+=n*a*crest;crest=clamp(n*1.6,0.,1.);p=p*2.07+vec3(5.2,1.3,8.1);a*=.52;}
  return s;
}
// Volcanoes stand on the surface itself, one to a cell. Returns height and lava.
vec2 volcanoes(vec3 d,float scale,float density){
  vec3 p=d*scale;vec3 i=floor(p);vec2 best=vec2(0.);
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
    vec3 cell=i+vec3(x,y,z);vec3 r=hash33(cell+uSeed+17.);
    vec3 at=cell+.2+.6*r;float out_=length(at)-scale;
    if(abs(out_)>.5||fract(r.x*13.7+r.y*7.1)>density)continue;
    vec3 c=normalize(at);float size=(.45+.5*fract(r.z*9.3))/scale;
    vec3 e=d-c;float k=length(e)/size;
    if(k>1.)continue;
    // Gullies and lava spread outwards, so they follow the bearing from the summit.
    vec3 t=normalize(cross(c,abs(c.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.)));vec3 b=cross(c,t);
    vec2 way=normalize(vec2(dot(e,t),dot(e,b))+1e-5);
    float gully=snoise(vec3(way*3.4,k*1.8+r.x*40.));
    float cone=pow(1.-k,1.7)*(1.+.16*gully*smoothstep(.1,.5,k));
    float mouth=smoothstep(.17,.09,k);
    cone-=mouth*.26;
    float flow=smoothstep(.62,.80,gully+.28*(1.-k))*smoothstep(.86,.2,k)*smoothstep(.06,.16,k);
    if(cone>best.x)best=vec2(cone,max(smoothstep(.15,.07,k),flow*.8));
  }
  return best;
}
// Wind-blown crests: a long climb, then a steep slip face.
float dunes(vec3 d,vec3 o,float waves){
  vec3 wind=normalize(vec3(.62,.34,.71));
  vec3 bend=vec3(fbm(d*1.6+o,3),fbm(d*1.6+o+7.,3),fbm(d*1.6+o-7.,3));
  float x=fract(dot(d+bend*.13,wind)*waves+snoise(d*9.+o)*.10);
  float crest=x<.72?smoothstep(0.,.72,x):1.-smoothstep(.72,1.,x);
  return crest*(.55+.45*smoothstep(-.4,.4,snoise(d*3.1+o.zxy)));
}

void main(){
  vec3 d=normalize(vDir);vec3 s=d*uDetail;
  vec3 o=vec3(uSeed*.37,uSeed*.11,-uSeed*.23);
  vec3 q=s*1.35+o;
  vec3 w=vec3(fbm(q+3.1,4),fbm(q+17.7,4),fbm(q-9.2,4));
  float base=fbm(q+w*.75,7);
  float ridge=1.-abs(snoise(s*4.+o+w*1.4));
  ridge=ridge*ridge*(.6+.4*fbm(s*11.+o,4));
  float h=.5+base*.52+(ridge-.42)*.16*smoothstep(-.1,.35,base);
  float v=.5+.62*fbm(s*3.4+o.zxy+w*.6,6);
  float c=craters(s*2.6+o,.42)*.5+craters(s*6.2+o,.5)*.24+craters(s*14.+o,.55)*.1;

  // Reshaping any of these moves its shorelines: measure SEA_LEVELS again if you do.
  if(uLand==1){        // mountains
    float range=smoothstep(-.30,.30,fbm(q*1.15+w*.5,4));
    h=.46+base*.20+(ridges(s*1.9+o+w*.55)-.36)*mix(.12,.95,range);
    c*=.12;
  }else if(uLand==2){  // canyons: flat tops, stepped walls, side valleys that join the main ones
    float main_=abs(snoise(s*1.25+o+w*.85));float side=abs(snoise(s*3.1+o.zxy+w*1.3));float gully=abs(snoise(s*7.5+o.yzx+w*2.));
    float deep=smoothstep(.15,.015,main_);
    deep=max(deep,.80*smoothstep(.12,.01,side)*smoothstep(.62,.05,main_));
    deep=max(deep,.50*smoothstep(.10,.0,gully)*smoothstep(.30,.02,min(main_,side)));
    float walls=deep*4.;walls=(floor(walls)+smoothstep(.25,.75,fract(walls)))/4.;
    h=.60+base*.15-.46*mix(deep,walls,.75);
    c*=.10;
  }else if(uLand==3){  // craters, from basins down to pockmarks
    c=craters(s*1.35+o,.55)*.85+craters(s*3.2+o,.62)*.42+craters(s*7.4+o,.66)*.20+craters(s*16.+o,.7)*.09;
    h=.5+base*.15+c*.55;
  }else if(uLand==4){  // volcanoes
    vec2 a=volcanoes(d,2.4*uDetail,.42);vec2 b=volcanoes(d,5.6*uDetail,.26);
    h=.42+base*.24+max(a.x*.62,b.x*.30);
    c=-max(a.y,b.y*.9);
  }else if(uLand==5){  // dunes
    h=.5+base*.16+(dunes(d,o,15.*uDetail)-.45)*.26;
    v=.5+(v-.5)*.35;
    c*=.05;
  }else if(uLand==6){  // islands
    float bits=fbm(s*3.1+o+w*.9,6);
    h=.47+base*.10+bits*.44+.12*smoothstep(.05,.35,bits);
    c*=.2;
  }
  vec3 cw=vec3(fbm(d*1.9+o.yzx,4),fbm(d*1.9+o+5.,4),fbm(d*1.9+o-5.,4));
  float cloud=.5+.62*fbm(d*vec3(2.1,3.5,2.1)+cw*1.25+o.yxz,6);
  gl_FragColor=vec4(h,v,c,cloud);
}
`;

/** Gas giants. R large swirls · G stretched streaks · B storms · A haze */
export const BAKE_GAS = /* glsl */ `
precision highp float;
varying vec3 vDir;uniform float uSeed;
${NOISE}
void main(){
  vec3 d=normalize(vDir);vec3 o=vec3(uSeed*.37,uSeed*.11,-uSeed*.23);
  float storm=0.;vec3 a=d;
  for(int i=0;i<9;i++){
    vec3 r=hash33(vec3(float(i)*3.7,uSeed,float(i)));
    float lat=(r.x-.5)*1.15;float lon=r.y*6.2831;float s=mix(.035,.16,pow(r.z,3.));
    if(i==0){lat=-.36;s=.2;}
    vec3 c=vec3(cos(lat)*cos(lon),sin(lat),cos(lat)*sin(lon));
    vec3 e=d-c;e.y*=1.9;float k=length(e)/s;
    storm+=exp(-k*k*1.6)-.55*exp(-pow((k-1.15)/.22,2.));
    // The clouds around a storm are wound up in it, less and less until there is nothing left to see where it stops.
    if(k<3.8){float t=(lat<0.?-3.4:3.4)*exp(-k*k*.55);a=a*cos(t)+cross(c,a)*sin(t)+c*dot(c,a)*(1.-cos(t));}
  }
  vec3 w=vec3(fbm(a*2.4+o,4),fbm(a*3.4+o+8.,4),fbm(a*2.4+o-8.,4));
  float swirl=fbm(a*vec3(3.,7.5,3.)+w*1.3+o,6);
  float streak=fbm(a*vec3(4.5,34.,4.5)+w*1.6+o,5);
  gl_FragColor=vec4(swirl,streak,storm,.5+.5*fbm(d*5.+o,4));
}
`;

export const BAKE_NEBULA = /* glsl */ `
precision highp float;
varying vec3 vDir;uniform float uSeed;
${NOISE}
void main(){
  vec3 d=normalize(vDir);
  vec3 w=vec3(fbm(d*1.3+4.,5),fbm(d*1.3-7.,5),fbm(d*1.3+13.,5));
  float a=fbm(d*1.5+w*1.1,7);
  float b=fbm(d*2.1-w*1.3+20.,7);
  float dust=fbm(d*4.2+w*2.2+40.,7);
  // A loose band across the sky, so the nebula has a direction.
  vec3 axis=normalize(vec3(.32,.88,-.34));
  float band=exp(-pow(dot(d,axis)*1.9+w.x*.5,2.));
  float cloud=smoothstep(-.12,.75,a)*band;
  float warm=smoothstep(.05,.7,b)*band;
  vec3 c=vec3(.0035,.0055,.0125);
  c+=vec3(.012,.026,.06)*band*.7;
  c+=vec3(.030,.066,.125)*cloud;
  c+=vec3(.115,.055,.062)*warm*cloud*1.5;
  c+=vec3(.12,.085,.045)*pow(warm,3.)*cloud*1.2;
  c*=mix(1.,.28,smoothstep(.02,.5,dust)*band);
  gl_FragColor=vec4(c*vec3(.86,.70,.62),1.);
}
`;
