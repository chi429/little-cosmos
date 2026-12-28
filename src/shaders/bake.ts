import { NOISE } from './noise';

export const BAKE_VERTEX = /* glsl */ `
varying vec3 vDir;
void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;

/** What land is made with. Needs uSeed. */
const LAND_TOOLS = /* glsl */ `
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
`;
const CLOUDS = /* glsl */ `
  vec3 cw=vec3(fbm(d*1.9+o.yzx,4),fbm(d*1.9+o+5.,4),fbm(d*1.9+o-5.,4));
  float cloud=.5+.62*fbm(d*vec3(2.1,3.5,2.1)+cw*1.25+o.yxz,6);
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
${NOISE}${LAND_TOOLS}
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
  ${CLOUDS}
  gl_FragColor=vec4(h,v,c,cloud);
}
`;

/** As many places as a real world can have picked out on it, and as many valleys. */
export const MARKS = 44;
export const RIFTS = 8;
/**
 * The same fields for land laid out like that of a real world; see likeness.ts. Its best known places are where they
 * really are, and everything smaller is made up. Here G goes further than usual: ground above 1 is as pale as frost,
 * and below 0 it is stained.
 */
export const BAKE_REAL = /* glsl */ `
precision highp float;
varying vec3 vDir;uniform float uSeed,uDetail;uniform int uLand;
/** Where each place is, and its size plus ten times its sort. Then how high it stands and what shade it is. */
uniform vec4 uMarks[${MARKS}];uniform vec2 uLook[${MARKS}];uniform int uMany;
/** Where valleys run from and to, with how wide they are, and how deep. */
uniform vec4 uFrom[${RIFTS}],uTo[${RIFTS}];uniform int uDeep;
/** The Earth: land, mountains, deserts, and how far it is to the shore. */
uniform sampler2D uChart;
${NOISE}${LAND_TOOLS}
/** Narrow bands that run right round, or most of the way: how much of one is here, and which side of its middle this is. */
float bands(vec3 d,vec3 w,float many,float wide){
  float s=0.;
  for(float i=0.;i<many;i++){
    vec3 r=hash33(vec3(i*3.1+2.,uSeed*.13+i,7.7))*2.-1.;vec3 r2=hash33(vec3(i,uSeed*.31,i*1.9+3.));
    vec3 n=normalize(r+1e-3);float bend=(r2.x-.5)*1.1;
    float x=abs(dot(d,n)-bend+w.x*.035+.012*sin(dot(d,n.yzx)*22.+i));
    // Most of them stop somewhere.
    float along=smoothstep(-.55,-.15,dot(d,normalize(cross(n,r2+.1))));
    float width=wide*(.35+1.1*r2.y*r2.y);
    s=max(s,(smoothstep(width,width*.25,x)-.55*smoothstep(width*.32,.0,x))*along*(.5+.5*r2.z));
  }
  return s;
}
void main(){
  vec3 d=normalize(vDir);vec3 s=d*uDetail;
  vec3 o=vec3(uSeed*.37,uSeed*.11,-uSeed*.23);
  vec3 w=vec3(fbm(s*2.3+o+3.1,4),fbm(s*2.3+o+17.7,4),fbm(s*2.3+o-9.2,4));
  float base=fbm(s*1.7+o+w*.7,7),fine=fbm(s*7.+o.zxy+w*.8,6),lat=d.y;
  float h=.5+base*.16,v=.42+.30*fine,c=0.;
  if(uLand==0){        // Mercury: battered all over, with smoother plains between
    float plain=smoothstep(.0,.35,fbm(s*1.5+o.yzx,4));
    c=craters(s*2.1+o,.6)*.62+craters(s*4.6+o,.66)*.36+craters(s*10.+o,.72)*.19+craters(s*22.+o,.74)*.09;
    c*=1.-.55*plain;h=.52+base*.13+c*.42;v=.38+.24*fine-.10*plain;
  }else if(uLand==1){  // Venus: rolling plains, wrinkled highlands
    h=.42+base*.17+fine*.025;v=.30+.55*fine+.9*base;c=0.;
  }else if(uLand==2){  // Earth
    vec2 at=vec2(atan(-d.z,d.x)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.14159265+.5);
    // Coasts are only drawn roughly, and the sea has had its way with the rest.
    float rough_=fbm(d*15.*uDetail+o,5);
    vec4 chart=texture2D(uChart,at+vec2(rough_,fbm(d*15.*uDetail-o,5))*vec2(.0035/max(.25,sqrt(1.-lat*lat)),.007));
    float land=(chart.r-.5)*2.+rough_*.22;
    float shelf=smoothstep(.05,.5,chart.a);
    h=land>0.?.5+.035*smoothstep(0.,.3,land)+.05*smoothstep(.2,1.,chart.a)+(fine*.05+base*.05)*smoothstep(.1,.8,land)
      :.5+.05*max(land,-1.)*(1.+.4*fine)-.20*(1.-shelf)+base*.05*(1.-shelf);
    float range=chart.g*smoothstep(-.1,.4,land);
    h+=range*(.05+.52*ridges(s*4.2+o+w*.4)*(.55+.45*chart.g));
    v=mix(.62+.45*fine,-.85+.5*fine,smoothstep(.25,.75,chart.b+fine*.25))-.25*range;
    c=0.;
  }else if(uLand==3){  // the Moon
    c=craters(s*2.4+o,.58)*.58+craters(s*5.2+o,.64)*.35+craters(s*11.+o,.70)*.19+craters(s*24.+o,.72)*.09;
    h=.56+base*.12+c*.40;v=.50+.16*fine;
  }else if(uLand==4){  // Mars: old high ground in the south, smooth low ground in the north
    float north=smoothstep(-.06,.30,lat-.16+w.x*.34+.10*sin(atan(d.z,d.x)+1.1));
    c=(craters(s*2.8+o,.5)*.5+craters(s*6.4+o,.56)*.30+craters(s*14.+o,.6)*.14)*(1.-.85*north);
    h=mix(.56+base*.14,.40+base*.05,north)+c*.36+fine*.02;v=.60+.34*fine;
  }else if(uLand==5){  // Io: no craters at all, for it never stops painting itself afresh
    vec2 a=volcanoes(d,6.4*uDetail,.34);
    float pits=0.,halo=0.,lit_=0.;vec3 p=d*7.;vec3 i=floor(p);
    for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
      vec3 r=hash33(i+vec3(x,y,z)+uSeed+3.);if(r.z>.36)continue;
      vec3 e=normalize(i+vec3(x,y,z)+.2+.6*r)-d;float size=.014+.040*r.x*r.x,k=length(e)/size*(1.+.20*snoise(d*24.)+.10*snoise(d*61.));
      pits=max(pits,smoothstep(1.1,.8,k));lit_=max(lit_,smoothstep(.7,.3,k)*step(.80,fract(r.x*17.3+r.y*5.)));halo=max(halo,exp(-k*k*.14)*step(.45,r.y));
    }
    h=.52+base*.10+fine*.03+a.x*.10-pits*.16;
    v=.50+.55*fbm(s*3.1+o+w,5)-1.25*pits;
    v=mix(v,1.45+.4*fine,smoothstep(.28,.62,fbm(s*2.4+o.yxz+w*1.3,5)+.14+halo*.32)*(1.-pits)*(1.-smoothstep(.62,.8,abs(lat))));
    v=mix(v,-.30+.3*fine,smoothstep(.66,.95,abs(lat)+w.y*.2)*.8);
    c=-lit_*smoothstep(.0,.45,fbm(d*31.+o,3)+.30);
  }else if(uLand==6){  // Europa: ice as smooth as anything out there, cracked and healed again
    float lines=max(bands(d,w,26.,.019),.8*bands(d.yzx,w.yzx,30.,.0085));
    float broken=smoothstep(.10,.34,fbm(s*2.6+o+w*1.5,5));
    h=.60+base*.03+lines*.035+broken*fine*.05;
    v=.92+.35*fine-1.75*lines-broken*(.95+.7*fine);
    c=craters(s*9.+o,.10)*.06;
  }else if(uLand==7){  // Titan: dunes round its middle, and lakes near its poles
    float sands=smoothstep(.50,.28,abs(lat)+w.x*.16);
    h=.50+base*.13+fine*.05;
    h+=(dunes(d,o,34.*uDetail)-.45)*.03*sands;
    v=.66+.34*fine-.35*sands;
    float pole=smoothstep(.80,.95,abs(lat));
    h-=pole*smoothstep(.12,.30,fbm(d*13.+o,4)+.08)*.12;
  }else{               // Pluto
    c=(craters(s*3.6+o,.42)*.42+craters(s*8.4+o,.5)*.24+craters(s*18.+o,.55)*.11);
    h=.50+base*.15+fine*.05+c*.3;v=.52+.40*fine+.5*smoothstep(.55,.95,lat+w.y*.2);
    float east=radians(175.);vec3 mid=vec3(cos(east),0.,-sin(east));
    vec2 p=vec2(dot(d,vec3(-sin(east),0.,-cos(east))),d.y-.18)*2.35+vec2(w.x,w.z)*.09+vec2(0.,.05);
    float a=dot(p,p)-1.;float heart=smoothstep(.06,-.05,a*a*a-p.x*p.x*p.y*p.y*p.y)*step(0.,dot(d,mid));
    // Its left half is a plain of soft nitrogen ice that turns over like porridge on a stove.
    float left=heart*smoothstep(.10,-.12,p.x+w.y*.2);
    h=mix(h,.47,left)-.02*heart;c*=1.-heart*.9;
    vec3 q=d*17.+w*.6;vec3 cell=floor(q);float n1=9.,n2=9.;
    for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=cell+vec3(x,y,z);float e=length(g+hash33(g+5.)-q);if(e<n1){n2=n1;n1=e;}else n2=min(n2,e);}
    h-=left*.012*smoothstep(.14,.0,n2-n1);
    v=mix(v,1.55+.25*fine+.35*left,heart);
    // Mountains of water ice stand along its western shore.
    float shore=(1.-heart)*smoothstep(.62,.10,abs(a))*smoothstep(-.15,-.60,p.x)*step(0.,dot(d,mid));
    h+=shore*ridges(s*9.+o)*.26;c*=1.-shore;
  }

  // The places that everybody knows.
  for(int i=0;i<${MARKS};i++){
    if(i>=uMany)break;
    int sort=int(uMarks[i].w*.1);float size=uMarks[i].w-float(sort)*10.;
    vec3 e=d-uMarks[i].xyz;float q=length(e)/size;if(q>1.7)continue;
    float high=uLook[i].x,shade=uLook[i].y;
    float stray=snoise(d*(2.2/size)+4.+float(i))*.62+snoise(d*(5.4/size)-9.)*.28+snoise(d*(13./size))*.14;
    if(sort==0){             // a rise or a hollow, with no edge to it
      float k=clamp(1.-q*q*.8,0.,1.);k*=k;h+=high*k;v+=shade*k;
    }else if(sort==1){       // a basin, flooded long ago and smooth since
      float r=q*(1.+.20*stray+.26*snoise(d*3.4+o)),in_=1.-smoothstep(.82,1.03,r);
      h=mix(h,h*.25+(.5+high)*.75,in_);c*=1.-.86*in_;v=mix(v,shade+fine*.30+base*.35,in_*.92);
      h+=exp(-pow((r-1.10)/.13,2.))*abs(high)*.14;
    }else if(sort==2){       // a great volcano that slopes as gently as a shield
      float r=q*(1.+.05*stray);
      if(r<1.){float k=pow(1.-r,1.25);h+=high*(k*.80+.20*k*smoothstep(1.,.93,r)+max(high-.4,0.)*2.*smoothstep(1.,.93,r)-.30*smoothstep(.15,.10,r));c*=smoothstep(.7,1.,r);v=mix(v,shade+fine*.2,smoothstep(1.,.7,r)*.8);}
    }else if(sort==3){       // a young crater, with what it threw out lying in rays all round it
      vec3 at=uMarks[i].xyz,t=normalize(cross(at,abs(at.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.))),b=cross(at,t);
      vec2 way=normalize(vec2(dot(e,t),dot(e,b))+1e-5);
      float ray=smoothstep(.12,.75,snoise(vec3(way*3.1,float(i)*7.))+.45*snoise(vec3(way*8.5,float(i)*3.+q*1.4)))*pow(max(1.-q,0.),1.15);
      ray=max(ray*(.72+.6*fine),exp(-q*q*46.));
      v=mix(v,shade,clamp(ray*1.25,0.,1.));
      float r=length(e)/max(size*.075,.016);
      if(r<1.6)h+=(-(1.-smoothstep(.0,.86,r))*.85+exp(-pow((r-.93)/.15,2.))*.6)*high;
    }else if(sort==4){       // a stain or a dusting, that is no higher or lower than the rest
      float in_=1.-smoothstep(.62,1.12,q*(1.+.42*stray));
      v=mix(v,shade+fine*.42,in_*.88);h+=high*in_;
    }else{                   // a ring of something that fell back down
      float r=q*(1.+.10*stray);v=mix(v,shade,exp(-pow((r-.80)/.17,2.))*.9);h+=high*smoothstep(.2,.1,r);
      c=min(c,-smoothstep(.11,.05,r));
    }
  }
  for(int i=0;i<${RIFTS};i++){
    if(i>=uDeep)break;
    vec3 a=uFrom[i].xyz,b=uTo[i].xyz-a;vec3 p=d+w*.018+vec3(snoise(d*21.),snoise(d*21.+9.),snoise(d*21.-9.))*.007;
    float off=length(p-a-b*clamp(dot(p-a,b)/dot(b,b),0.,1.))/uFrom[i].w;
    float deep=1.-smoothstep(.35,1.05,off);deep=mix(deep,(floor(deep*4.)+smoothstep(.2,.8,fract(deep*4.)))/4.,.7);
    h-=deep*uTo[i].w;c*=1.-deep;v-=deep*.35;
  }
  // The highlands of Venus are folded like a tablecloth that somebody has pushed.
  if(uLand==1){float up=smoothstep(.50,.60,h);h+=up*(ridges(s*6.4+o+w*1.6)-.42)*.11;v=mix(v,.72+.3*fine,up*.8);}
  // Frost lies on the poles of Mars, and spirals away at the edges.
  if(uLand==4)v=mix(v,1.9,smoothstep(.0,.012,max(lat-.972,-lat-.985)+w.x*.020+fine*.006));
  ${CLOUDS}
  gl_FragColor=vec4(h,v,c,cloud);
}
`;

/**
 * Gas giants. R large swirls · G stretched streaks · B storms · A haze
 * uStorms is how stormy it is: at 1 it has the nine it formed with, and at 2 as many again, all of them larger.
 */
export const BAKE_GAS = /* glsl */ `
precision highp float;
varying vec3 vDir;uniform float uSeed,uStorms;
${NOISE}
void main(){
  vec3 d=normalize(vDir);vec3 o=vec3(uSeed*.37,uSeed*.11,-uSeed*.23);
  float storm=0.;vec3 a=d;
  // Past what it formed with, the new storms are no longer nearly all small ones, and every one has grown.
  float more=clamp(uStorms-1.,0.,1.);
  for(int i=0;i<18;i++){
    // With fewer of them, each fades out in its turn. The greatest is the last to go.
    float here=clamp(uStorms*9.-float(i),0.,1.);
    if(here<=0.)break;
    vec3 r=hash33(vec3(float(i)*3.7,uSeed,float(i)));
    float lat=(r.x-.5)*1.15;float lon=r.y*6.2831;float s=mix(.035,.16,pow(r.z,mix(3.,1.15,more)))*(1.+.45*more);
    if(i==0){lat=-.36;s=.2*(1.+.2*more);}
    vec3 c=vec3(cos(lat)*cos(lon),sin(lat),cos(lat)*sin(lon));
    vec3 e=d-c;e.y*=1.9;float k=length(e)/s;
    storm+=(exp(-k*k*1.6)-.55*exp(-pow((k-1.15)/.22,2.)))*here;
    // The clouds around a storm are wound up in it, less and less until there is nothing left to see where it stops.
    if(k<3.8){float t=(lat<0.?-3.4:3.4)*exp(-k*k*.55)*here;a=a*cos(t)+cross(c,a)*sin(t)+c*dot(c,a)*(1.-cos(t));}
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
