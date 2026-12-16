// 허식 자 · 검지마다 반대 방향의 흐름. 두 광원이 포개진 다음 손바닥을 펴면 발사된다.
import {scene,dist,mid,follow,smooth,preload} from '../_shared/stage.js';
export {preload};

const back=/* glsl */ `
vec3 orb(vec2 p,float radius,vec3 hue,float signV,float seed){
  vec2 v=p/max(.001,radius);
  float r=length(v), a=atan(v.y,v.x), t=T*signV;
  float n=mist(rot(-t*1.7+r*2.)*v*1.8+seed);
  float b=mist(vec2(r*3.-t*2.,sin(a*3.+t)*.68+a*.3+seed));
  float d=r-.87+(n-.5)*.18;
  float u=sin(a*4.+r*6.-t*5.+n*2.);
  float w=beam(r-1.15-.16*u,.024);
  float haze=(.21+n*.92)*beam(d,.35)+.25*beam(d,.85);
  vec3 c=hue*(haze+w+beam(d,.044)*1.64);
  c+=mix(hue,vec3(1.),.65)*beam(d,.016)*2.;
  c+=hue*(.4+2.*b*b+1.1*sq(u))*band(r,.98);
  c+=vec3(1.1,.98,1.)*beam(r,.24)*1.6;
  c+=hue*beam(v.y,.019)*beam(v.x,2.5)*1.7;
  c+=hue*trails(rot(T*.47)*v,51.,signV*1.8,.25,seed)*beam(r-1.6,1.4)*2.;
  return c;
}
vec3 world(vec2 p){
  vec2 left=U.xy, right=U.zw, q=p-V.xy;
  float f=max(0.,F), k=V.z;
  float growth=.05+.06*smoothstep(.0,.85,T);
  float radius=(.123+.027*sin(k*PI)+.011*sin(13.*T))*(.72+.52*k+5.8*sq(f));
  float r=length(q);
  float shock=beam(r-f*1.67,.067)*step(0.,F);
  vec2 lens=(1.-k)*((p-left)*beam(length(p-left),.21)-(p-right)*beam(length(p-right),.21));
  vec2 offset=lens*.62+q*(.17*beam(r-radius,.08)*k+.42*shock);
  vec3 c=grade(p+offset,vec3(.66,.31,1.),.89);
  c+=vec3(.023,.007,.064)*beam(r,.72);
  if(k<1.) {
    vec3 blue=orb(p-left,growth,vec3(.002,.18,1.87),-1.,7.);
    vec3 red=orb(p-right,growth,vec3(1.72,.004,.015),1.,13.);
    c=c*(.83-.59*band(min(length(p-left),length(p-right)),growth*1.6))+(red+blue)*(1.-k);
  }
  if(k>0.){
    vec2 v=q/radius;
    vec3 hue=vec3(.62,.044,1.64);
    float n=mist(rot(T*1.4)*v*1.3);
    float d=length(v)-.82+.2*(n-.5);
    float a=atan(v.y,v.x);
    float arc=beam(d-.41-.15*sin(a*5.+T*4.)-.08*sin(a*12.-T*12.),.014);
    vec3 light=orb(q,radius,hue,1.,18.);
    light+=vec3(.86,.19,1.4)*arc*2.;
    float h=mist(v*3.+vec2(T*1.75,.9));
    light=mix(light,hue*(.028+h*h*.39)+vec3(.48,.14,.8)*beam(d+.32,.013),.91*(1.-smoothstep(-.22,-.024,d)));
    light+=vec3(.63,.24,1.5)*beam(q.y,.0024)*beam(q.x,.49)*1.4;
    light+=vec3(.81,.42,1.2)*beam(d,.044)*1.45;
    light+=hue*trails(q,128.,-2.1,.23,77.)*(1.3+f*2.);
    c=mix(c*(.84-.83*band(r,radius*1.6))+light,vec3(.72,.53,1.1)*(.18+2.*h),smoothstep(.32,.65,f))*k+c*(1.-k);
    c+=hue*(shock+beam(r-f*1.8,.005)*step(0.,F));
    c=mix(c,vec3(.012,.003,.029)+hue*trails(q,80.,1.3,.24,2.)*.9,smoothstep(.66,.96,f));
  }
  return c;
}`;

export default function create(env) {
  let join=-1,open=false,auto=false,swirl;
  const tips=[{},{}];
  function target(s,i) {
    const p=s.frame.hands[i]?.tip.index;
    return p?{x:p.x/s.h,y:p.y/s.h}:{x:s.a*(i ? .71 : .29),y:.41};
  }
  return scene(env,{back,look:{bloom:.63,aberration:.25,vignette:.58},end:1.52,fade:.54,
    start(s){
      auto=s.frame.hands.length!==2;
      for(let i=0;i<2;i++)Object.assign(tips[i],target(s,i));
      s.audio.whoosh(.82,{from:1380,to:86,pan:-.6,gain:.44});
      s.audio.riser(.88,{from:97,to:1480,pan:.6,gain:.3});
      swirl=s.audio.swirl({gain:.24,speed:3.8});
    },
    update(s){
      if(s.fly>=0)return;
      const {frame:{hands},U,V,dt,t}=s;
      const [l,r]=tips;
      if(hands.length===2)for(let i=0;i<2;i++)follow(tips[i],target(s,i),dt);
      const close=hands.length===2 && dist(l,r)<.48*(hands[0].hsS+hands[1].hsS)/s.h;
      if(join<0 && (close || t>(auto?1.03:2.65))){
        join=t;
        s.audio.gong({freq:147,gain:.36});s.audio.boom({gain:.54,pitch:1.42});
        s.post.shake(6,.25);
      }
      const since=join<0?0:t-join;
      const k=smooth(0,.52,since);
      const m=mid(l,r);
      if(k>0 && hands.length===1) {
        const p=hands[0].palm;
        const shift={x:p.x/s.h,y:p.y/s.h};
        follow(l,shift,dt,7);follow(r,shift,dt,7);
      }
      U.set(l.x+(m.x-l.x)*k,l.y+(m.y-l.y)*k,r.x+(m.x-r.x)*k,r.y+(m.y-r.y)*k);
      V.set(m.x,m.y,smooth(.23,.6,since),0);
      if(join>=0 && hands.some(h=>h.flat>.66))open=true;
      if(since>.69 && (open||since>(auto?1.28:2.03)))s.fire();
    },
    fire({post,audio}){
      swirl.stop(.16);
      audio.boom({pitch:.57,length:1.55,gain:.92});audio.glass({gain:.35});
      audio.whoosh(.74,{from:120,to:3640,gain:.52});
      post.shake(17,.62);post.to({aberration:.78,zoom:1.04},.27,'out');
    }
  });
}
