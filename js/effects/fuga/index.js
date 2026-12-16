// 푸가 · 두 손이 만드는 축을 따라 휘어지는 불의 곡선과 발사 뒤에 남는 열기
import { scene,follow,dist,clamp,smooth,preload } from '../_shared/stage.js';
import { fire } from '../_shared/fire.js';
export {preload};

const back=fire+/* glsl */ `
vec3 world(vec2 p){
  float f=max(0.,F), ready=smoothstep(.0,.76,T);
  vec2 axis=U.xy-U.zw;
  float len=max(.01,length(axis));
  axis/=len;
  vec2 pp=p-U.xy;
  vec2 q=vec2(dot(pp,axis),dot(pp,vec2(-axis.y,axis.x)));
  vec2 a=vec2(q.x,abs(q.y));
  float ry=.16+.245*ready+.036*V.x;
  float u=a.y/ry;
  float w=.05*sin(u*4.2)-(.08+.065*V.x)*u*u+.096*smoothstep(.82,1.07,u);
  float edge=a.x-w;
  float fade=1.-smoothstep(.05,.64,f);
  vec2 n=flow(vec2(q.x*4.-T*1.34,q.y*6.+T*.9));
  float flame=mist(vec2(q.x*7.-T*2.9,q.y*8.+T*1.55)+n*.86);
  float turbulence=flame+.45*mist(q*20.-T*2.6);
  float glow=beam(edge,.18)*band(a.y,.62);
  vec3 c=grade(p+n*.016*glow,vec3(1.,.36,.12),.94)*.74;
  float bow=beam(edge,.013)*1.18+beam(edge,.058)*.62;
  float tongue=beam(edge-.028*n.x,.012+pow(turbulence,3.)*.047);
  float k=(bow+tongue*turbulence+.11*glow)*(1.-smoothstep(.87,1.11,u));
  k+=beam(edge+.021,.0035)*.61*band(u,.96);
  float stringD=stroke(a,vec2(-len*fade,0.),vec2(-.08-.057*V.x,ry*.94));
  k+=beam(stringD,.0021)*1.21+.25*beam(stringD,.013);
  c+=heat(k)*ready*fade;
  c+=vec3(1.,.137,.003)*(.44*glow+.11*beam(length(pp),.28))*fade;
  // 불화살은 앞으로 갈수록 주변 공기를 달구고 긴 잔상을 남긴다.
  float fly=f*1.6+sq(f)*3.2;
  vec2 v=vec2(q.x-fly,q.y/(1.+5.7*sq(f)));
  float arrowLength=.29+.16*ready;
  float nose=arrowLength-v.x;
  float trail=step(0.,F)*smoothstep(-.25,0.,q.x+len)*smoothstep(.0,.22,nose);
  float rail=stroke(v,vec2(-len,0.),vec2(arrowLength,0.));
  float wing=stroke(vec2(v.x,abs(v.y)),vec2(arrowLength-.16,.061),vec2(arrowLength,0.));
  float plume=beam(rail,.048)*(.22+turbulence);
  plume+=beam(wing,.018)*.89+beam(wing,.004)*1.1;
  plume+=beam(rail,.006)*1.78+beam(rail,.112)*.26;
  plume+=trail*beam(v.y,.045)*(.64+turbulence);
  c+=heat(plume)*smoothstep(.09,.61,T);
  c+=vec3(1.06,.084,.006)*beam(rail,.15)*.29;
  c+=heat(embers(p,T))*ready*(Q<.5 ? .32 : .77);
  c+=heat((beam(q.y,.165)+.24)*turbulence*2.)*smoothstep(.13,.49,f);
  c=mix(c,vec3(.04,.002,.001)+heat(embers(p,T)),smoothstep(.48,.86,f));
  return c;
}`;
// 시위를 잡은 손: 주먹이거나 집게
const grip=h=>Math.max(h.pinch,h.fist), hold=h=>h.fist>h.pinch?h.palm:h.pinchPoint;
export default function create(env) {
  let side,minimum,held=false,drawn=false,released=false,auto,flames;
  const a={},b={};
  function points(s){
    const hands=s.frame.hands, pinch=hands.find(h=>h.side===side);
    const other=hands.find(h=>h!==pinch);
    const D=h=>({x:h.x/s.h,y:h.y/s.h});
    if(other)follow(a,D(other.palm),s.dt,23);
    if(pinch && grip(pinch)>.46) {
      held=true;follow(b,D(hold(pinch)),s.dt,23);
      if(s.t>.5 || dist(a,b)>minimum+Math.max(.09,pinch.hsS/s.h*.56))drawn=true;
    } else if(held && drawn && pinch && grip(pinch)<.3)released=true;
  }
  return scene(env,{back,end:1.21,fade:.44,look:{bloom:.56,vignette:.63,aberration:.15},
    start(s){
      const hands=s.frame.hands;
      const p=hands.slice().sort((l,r)=>grip(r)-grip(l))[0],g=hands.find(h=>h!==p);
      auto=!g || grip(p)<.5;
      side=p?.side;
      Object.assign(a,auto?{x:s.a*.403,y:.512}:{x:g.palm.x/s.h,y:g.palm.y/s.h});
      Object.assign(b,auto?{x:s.a*.59,y:.54}:{x:hold(p).x/s.h,y:hold(p).y/s.h});
      minimum=dist(a,b);held=!auto;
      flames=s.audio.fire({gain:.32});s.audio.whoosh(.83,{gain:.38,from:85,to:1560});
    },
    update(s) {
      if(s.fly>=0)return;
      if(!auto)points(s);
      const timeout=smooth(auto ? .51:2.21,auto?1.73:3.54,s.t);
      const length=dist(a,b);
      const x=length<.07?1:(b.x-a.x)/length,y=length<.07 ? .07:(b.y-a.y)/length;
      const tension=clamp((length-minimum)/.36);
      const span=Math.max(.133,length,.69*timeout);
      s.U.set(a.x,a.y,a.x+x*span,a.y+y*span);
      s.V.x=Math.max(tension,timeout);
      if(s.passed(.51))s.audio.riser(.84,{gain:.24,from:137,to:1087});
      if((released&&s.t>.61)||s.t>(auto?2.03:3.88))s.fire();
    },
    fire(s){
      flames.stop(.64);s.audio.slash({gain:.51});s.audio.whoosh(.54,{gain:.68,from:683,to:3900});
      s.audio.boom({pitch:.74,gain:.72,when:.22});s.post.shake(14,.54);
    }
  });
}
