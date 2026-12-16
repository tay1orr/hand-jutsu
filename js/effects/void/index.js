// 무량공처 · 휘어진 광대, 사건의 지평선, 손의 움직임에 따라 쏟아지는 별빛
import { scene, follow, preload } from '../_shared/stage.js';
export { preload };

const back=/* glsl */ `
vec3 stars(vec2 p,float seed){
  vec2 k=floor(p);
  vec2 d=fract(p)-.12-.76*vec2(hash(k),hash(k+17.));
  float s=hash(k+seed);
  float e=dot(d,d);
  float light=(.62+.38*sin(s*170.+T*2.)) * smoothstep(.78,.99,s);
  float r=.003+s*s*.017;
  float a=r*r/(r*r+e);
  if(s>.991)a+=.45*beam(d.x,.009)*beam(d.y,.11)+.48*beam(d.y,.008)*beam(d.x,.13);
  return mix(vec3(.24,.6,1.),vec3(.98,.82,1.),s)*light*a*2.2;
}
vec3 world(vec2 p){
  float fall=exp(-T*2.);
  vec2 hub=vec2(A*.265,.345)+.043*(U.xy-vec2(A*.5,.5))+vec2(.028*sin(T*.32),.017*cos(T*.57));
  vec2 v=(p-mix(hub,C,fall)) / (.218+.012*sin(T*1.25)-.135*fall);
  vec2 q=rot(.185+.065*sin(T*.48))*v;
  float r=length(q)+.0001, a=atan(q.y,q.x);
  vec2 bend=q*(1.-.72/(r*r+.16))*.37;
  vec2 uv=rot(.18*sin(T*.14)-.34/(r+.1))*bend;
  vec2 n=flow(uv*1.8+T*.036);
  float dust=mist(uv*3.1+n*.82+vec2(-T*.038,T*.018));
  float smoke=mist(uv*1.5+vec2(4.,T*.04))*.7+.3*mist(uv*7.-T*.026);
  vec3 ice=vec3(.036,.52,1.4), violet=vec3(.36,.055,1.);
  vec3 neb=mix(ice,violet,smoothstep(.26,.74,smoke+.12*sin(a*3.)));
  vec3 c=vec3(.001,.002,.012)+neb*(.016+dust*dust*dust*smoke)*(.32+.68*smoke);
  c+=neb*sq(sat(1.-abs(dust+smoke-1.29)*5.))*.25;
  c+=stars(uv*22.+T*.08,36.);
  if(Q>.5)c+=stars(uv*61.-T*.14,9.)*.62;
  float wind=trails(uv,191.,.55,.091,8.)+trails(uv,93.,1.13,.154,3.);
  c+=wind*neb*(.68+fall*7.)*smoothstep(.95,2.,r);
  // 명암이 반대인 광대 두 줄을 중력 렌즈처럼 휘게 한다.
  float y=q.y-.13+.21/(.86+q.x*q.x);
  float w=.055+.055*abs(q.x);
  float d=y/(w+.023);
  float plasma=mist(vec2(q.x*.64-T*.55,d*1.9+T*.12));
  float lane=beam(d+.33*(plasma-.5),.22+plasma*.59);
  float ripple=mist(vec2(q.x*.26+T*.44,d*4.9));
  c+=mix(ice,vec3(.61,.22,1.1),sat(.5+q.x*.23))*lane*(.3+3.*plasma*plasma+1.2*ripple);
  c+=vec3(.65,.9,1.)*beam(d,.092)*(2.+ripple)*beam(q.x,3.6);
  float fil=mist(rot(T*.54+r*2.)*q*1.8);
  float dr=r-1.+.024*(fil-.5);
  float ring=beam(dr,.037+fil*.04);
  float halo=beam(dr,.28)*(.15+fil);
  vec3 tint=mix(ice,violet,.5+.42*sin(a*2.-.6));
  c+=tint*(ring*2.5+halo);
  c+=vec3(.6,1.,1.)*beam(dr,.014)*3.;
  c+=tint*(beam(r-1.11,.011)+beam(r-1.19-.016*fil,.005))*fil;
  c*=smoothstep(.96,1.006,r);
  c+=tint*beam(r-.942,.007)*.5;
  c+=vec3(.025,.22,.58)*beam(y-.2,.035)*beam(length(vec2(q.x,q.y*3.)),1.25);
  float gleam=beam(r-1.035,.13)*beam(y,.135);
  c+=vec3(.9,1.5,2.)*gleam*1.3;
  c+=ice*beam(q.y-.2,.008)*beam(q.x+1.,1.4)*.41;
  return c;
}`;

const front=/* glsl */ `
void main(){
  vec2 p=pos()-U.xy;
  float r=length(p);
  float h=trails(rot(.08*T)*p,84.,1.2,.2,7.)*(.25+U.z);
  float l=beam(r-.14-.015*sin(T*2.),.0017)*(.5+.5*cos(atan(p.y,p.x)*3.-T*1.7));
  float k=G*(.64*h+.27*l+beam(r,.047)*.64);
  gl_FragColor=vec4(.18,.72,1.8,sat(k));
}`;

export default function create(env) {
  return scene(env,{
    back,front,edge:'.24,.65,1.',rim:'#69dfff', look:{aberration:.28,vignette:.54,bloom:.8},
    start({C,U,audio,post}){
      U.set(C.x,C.y,0,0);
      audio.boom({pitch:.63,gain:.69,length:2.1});
      audio.drone({freq:49,gain:.24,cutoff:295});
      audio.whoosh(.93,{from:2900,to:89,gain:.45});
      post.shake(8,.5);
    },
    update(s) {
      const {frame,U,dt,audio}=s, tip=frame.hands[0]?.tip.index;
      const dst=tip?{x:tip.x/s.h,y:tip.y/s.h}:s.C;
      U.z+= (Math.min(1,Math.hypot(U.x-dst.x,U.y-dst.y)*9)-U.z)*(1-Math.exp(-6*dt));
      follow(U,dst,dt,8);
      if(s.beat(.54,5.8))audio.shimmer({base:660,gain:.19,length:4,pan:Math.sin(s.t)*.56});
      if(s.beat(2.4,5.8))audio.shimmer({base:493.88,gain:.12,length:3.7,pan:-.6});
    },
    release({audio}){audio.glass({gain:.33});audio.whoosh(.8,{from:1220,to:95,gain:.31});}
  });
}
