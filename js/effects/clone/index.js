// 그림자 분신술 · 지금 보이는 사람을 여러 깊이에서 다시 합성한다. 영상은 저장하지 않는다.
import {scene,preload} from '../_shared/stage.js';
export {preload};

const back=/* glsl */ `
vec3 smoke(vec3 c,vec2 p,vec2 center,float elapsed,float j,float scale) {
  if(elapsed<0. || elapsed>1.04)return c;
  float t=elapsed;
  float puff=1.-sq(1.-sat(t/.47));
  vec2 v=(p-center)/scale;
  v.y+=t*.26;
  v.x-=sin(t*3.1+j*17.)*.057;
  vec2 uv=v*vec2(5.,3.1)+vec2(j*2.,t*.69);
  vec2 n=flow(uv+vec2(0.,t*.57));
  float f=mist(uv*1.68+n*1.42);
  float f2=mist(uv*3.1+vec2(1.,t*.41));
  vec2 m=v*vec2(1.,.76)+n*.102;
  float r=length(m);
  float a=atan(m.y,m.x);
  float billow=sin(a*8.+sin(3.*a)+t*1.46)*.032+sin(a*13.-t*2.)*.012;
  float d=r-(.366+.146*t+billow)*puff+(f-.5)*.195+(f2-.5)*.054;
  d+=smoothstep(.47,1.02,t)*(.28+.55*f);
  float density=(1.-smoothstep(-.048,.032,d))*(1.-smoothstep(.56,1.01,t));
  float rim=beam(d+.012,.013);
  float lit=sat(.44-.85*m.y+.6*(f-.28)+.14*n.x);
  vec3 fog=mix(vec3(.27,.19,.215),vec3(1.22,.99,.68),lit);
  fog+=vec3(.47,.33,.16)*rim;
  fog*=1.-.19*beam(f-.49,.074);
  return mix(c,fog,density);
}
vec3 twin(vec3 c,vec2 p,float side,float depth){
  float wait=.13+.34*depth+.108*side;
  float t=T-wait;
  float vanish=T-2.81-.33*(1.-depth)-.11*side;
  float appear=smoothstep(.06,.34,t)*(1.-smoothstep(.12,.39,vanish));
  float sgn=side*2.-1.;
  float scale=.815-.19*depth;
  float space=side<.5 ? U.x : A-U.x;
  scale*=mix(.69,1.,smoothstep(.12,.42,space/A));
  float spacing=min((.235+.188*depth)*A,space*(.49+.39*depth));
  float target=clamp(U.x+sgn*spacing,.025*A,.975*A);
  float bob=sin(T*3.15+depth*1.42+side*2.)*.009;
  vec2 base=vec2(target+sgn*(bob-.19*(1.-appear)),1.+abs(bob));
  vec2 samplePoint=(p-base)/scale;
  samplePoint.x*=mix(-1.,1.,depth);
  samplePoint+=vec2(U.x,1.);
  vec2 uv=uvAt(samplePoint);
  if(appear>0. && all(greaterThanEqual(uv,vec2(0.))) && all(lessThanEqual(uv,vec2(1.)))) {
    vec2 delta=vec2(.004,.005);
    float mask=maskAt(uv);
    float halo=maskAt(uv+delta)+maskAt(uv-delta)+maskAt(uv+vec2(delta.x,-delta.y))+maskAt(uv+vec2(-delta.x,delta.y));
    vec3 person=cameraAt(uv);
    person*=mix(vec3(1.1,.89,.79),vec3(.81,.67,.71),depth);
    person+=vec3(.98,.42,.068)*abs(mask-halo*.25)*1.04;
    if(uHasMask<.5)mask=band(samplePoint.x-U.x,.36);
    float alpha=uHasMask<.5?mask:smoothstep(.3,.71,mask);
    c=mix(c,person,alpha*appear);
  }
  vec2 where=vec2(target,1.-.419*scale);
  c=smoke(c,p,where,t,side+depth*2.,scale);
  return smoke(c,p,where,vanish,side+depth*2.+5.,scale);
}
vec3 world(vec2 p){
  vec3 c=grade(p,vec3(1.,.76,.58),.79);
  float f=mist(vec2(p.x*2.+T*.29,p.y*3.2));
  c+=vec3(.31,.113,.034)*f*beam(p.y-.85,.32);
  vec2 q=p-vec2(U.x,.54);
  c+=vec3(.93,.46,.25)*trails(q,63.,1.17,.26,84.)*exp(-max(.0,T-.4)*2.)*.58;
  if(Q>.5){
    c=twin(c,p,0.,1.);
    c=twin(c,p,1.,1.);
  }
  c=twin(c,p,0.,0.);
  c=twin(c,p,1.,0.);
  float original=uHasMask>.5?smoothstep(.34,.68,maskAt(vUv)):band(p.x-U.x,.37);
  c=mix(c,cameraAt(vUv)*vec3(1.07,.98,.91),original);
  return c;
}`;
export default function create(env){
  return scene(env,{back,end:4.34,fade:.46,look:{vignette:.48,bloom:.58},
    start(s){
      s.fire();s.U.x=s.frame.face?s.frame.face.mouth.x/s.h:s.a*.5;
      s.audio.heartbeat({gain:.51});s.audio.whoosh(.44,{from:1574,to:105,gain:.32});
    },
    update(s){
      const x=s.frame.face?.mouth.x;
      if(Number.isFinite(x))s.U.x+=(x/s.h-s.U.x)*(1-Math.exp(-s.dt*11));
      for(const [at,pan] of [[.14,-.45],[.26,.45],[.47,-.87],[.58,.87],[2.84,-.77],[3.01,.77],[3.21,-.44],[3.32,.44]]) {
        if(!s.passed(at))continue;
        s.audio.poof({pan,gain:at<1 ? .53 : .34});
        if(at===.14||at===3.21)s.post.shake(8,.23);
      }
      if(s.passed(1.02))s.audio.gong({freq:123,gain:.29,length:2.4});
    }
  });
}
