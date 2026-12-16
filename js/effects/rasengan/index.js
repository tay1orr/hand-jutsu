// 라센간 · 구면 안에서 회전축이 다른 흐름을 겹치고, 밖으로는 바람의 고리를 뻗는다.
import { scene, follow, handOf, smooth, clamp, preload } from '../_shared/stage.js';
export {preload};

const back=/* glsl */ `
float current(vec3 n,float tilt,float spin,float count){
  n.yz=rot(tilt)*n.yz;
  n.xy=rot(spin)*n.xy;
  float theta=atan(n.y,n.x);
  float y=theta+3.8*n.z+.28*sin(theta*2.+spin);
  float b=sin(y*count);
  float str=beam(b,.095)+beam(b+.36,.031)*.72+beam(b,.37)*.33;
  return str*(.51+.48*cos(theta*2.+count*3.+n.z*3.));
}
vec3 world(vec2 p){
  float flight=max(0.,F), thrust=smoothstep(.0,.7,flight);
  float phase=T*4.2+flight*4.;
  vec2 center=U.xy+vec2(.18*(A*.5-U.x),-.12)*thrust;
  float radius=U.z*(1.+4.7*pow(thrust,2.));
  vec2 q=p-center,v=q/radius;
  float r=length(v),a=atan(v.y,v.x);
  float surge=step(0.,F)*beam(length(q)-flight*1.78,.031);
  float spiral=beam(r-1.15,.54)*.25+surge;
  vec3 c=grade(center+rot(spiral*.61)*q,vec3(.21,.77,1.),.89);
  vec3 turquoise=vec3(.009,.69,1.32),blue=vec3(.005,.17,.84);
  float noise=mist(rot(r*.9-phase*.83)*v*1.8);
  if(r<1.03){
    float z=sqrt(sat(1.-r*r));
    vec3 n=vec3(v,z);
    float f=current(n,.73+.3*sin(T*1.18),phase,4.);
    f+=current(n.yzx,1.23,-phase*.83,5.)*.82;
    if(Q>.5)f+=current(n.zxy,-.53,phase*1.18,3.)*.86;
    float core=beam(r,.19);
    float lines=beam(sin(a*5.+7.*r-phase*1.8+noise*1.4),.14);
    vec3 plasma=mix(blue,turquoise,noise*noise)*(.16+1.56*noise*noise+.7*core);
    plasma+=turquoise*(f*.55+lines*.22+core*1.5);
    plasma+=vec3(.81,1.,1.)*(sq(f)*.55+beam(r,.094)*1.9+.36*lines*core);
    plasma+=vec3(.14,.82,1.4)*pow(1.-z,3.);
    c=mix(c,plasma,1.-smoothstep(.97,1.02,r));
  }
  float rim=beam(r-.99,.012)+beam(r-1.04,.009)*.6;
  c+=turquoise*(.52*beam(r-1.,.16)+.28*beam(r,1.73));
  c+=vec3(.67,1.2,1.56)*rim;
  // 서로 다른 궤도의 앞쪽과 뒤쪽을 나눠 구체를 감싼다.
  for(int i=0;i<4;i++){
    if(i>1 && Q<.5)break;
    float j=float(i);
    vec2 e=rot(phase*.26+j*2.12)*v;
    e.y*=1.9+.64*cos(T+j);
    float ang=atan(e.y,e.x);
    float d=length(e)-1.38-j*.22-.06*sin(ang*4.-phase*3.);
    float streak=beam(d,.012)+.4*beam(d-.066,.007);
    float k=pow(.5+.5*sin(ang-phase*1.66+j*3.),2.);
    c+=vec3(.33,.93,1.33)*streak*k*smoothstep(.82,1.,r+step(0.,e.y))*.93;
  }
  float spiralWind=sin(a*6.+r*4.2-phase*1.74+noise*.55);
  c+=turquoise*beam(spiralWind,.067)*beam(r-1.46,.62)*noise*.62;
  c+=turquoise*(trails(rot(T*.65+r*.24)*q,84.,-1.42,.22,0.)+surge)*(.7*smoothstep(.05,.84,T)+thrust*2.);
  c+=vec3(.35,.94,1.2)*beam(q.y,.0016)*beam(q.x,.33)*.39;
  c=mix(c,vec3(.006,.09,.22)+turquoise*beam(r-.83,.041),smoothstep(.63,.94,flight));
  return c;
}`;
export default function create(env){
  let side,base,wind,push=0,automatic;
  function lower(s) {
    const hands=s.frame.hands;
    return hands.length===2 && hands[1].palm.y>hands[0].palm.y ? hands[1]:hands[0];
  }
  return scene(env,{back,end:1.33,fade:.46,look:{bloom:.52,vignette:.55,aberration:.14},
    start(s) {
      const h=lower(s);
      automatic=!h;side=h?.side;base=h ? h.hsS/s.h : .18;
      s.U.set(h?h.palm.x/s.h:s.a*.62,h?h.palm.y/s.h-base*.79:.55,.027,0);
      wind=s.audio.swirl({speed:3,gain:.39});
      s.audio.riser(1.08,{gain:.27,from:110,to:1690});
    },
    update(s) {
      if(s.fly>=0)return;
      const h=handOf(s.frame.hands,side);
      const {U,t,dt}=s;
      if(h) {
        const scale=h.hsS/s.h;
        const other=s.frame.hands.find(x=>x!==h);
        const lift=other?clamp((h.palm.y-other.palm.y)/s.h*.5,.085,.205):clamp(scale*.85,.08,.215);
        follow(U,{x:h.palm.x/s.h,y:h.palm.y/s.h-lift},dt);
        push=scale>base*1.205 ? push+dt:Math.max(0,push-dt*2);
        if(t<.32 && scale<base && scale>base*.68)base=scale;
      }
      const power=smooth(.06,1.13,t);
      U.z=.026+power*(clamp(base*.83,.105,.173)+.004*Math.sin(t*18))+.025*smooth(0,.16,push);
      wind.setSpeed(3+power*7);
      if(s.passed(.9))s.audio.shimmer({gain:.21,base:732,length:1.36});
      if((t>.61 && push>.077)||t>(automatic?1.96:3.72))s.fire();
    },
    fire(s) {
      wind.stop(.34);s.post.shake(13,.52);s.post.to({aberration:.67},.48);
      s.audio.whoosh(.72,{gain:.58,from:185,to:4700});
      s.audio.boom({gain:.74,pitch:.84,length:1.13});
    }
  });
}
