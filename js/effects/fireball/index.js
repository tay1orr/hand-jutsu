// 화둔 호화구술 · 입에서 흘러 나온 불길이 회전하는 화염구와 합쳐져 화면 앞으로 쇄도한다.
import {scene,clamp,mid,follow,preload} from '../_shared/stage.js';
import {fire} from '../_shared/fire.js';
export {preload};

const back=fire+/* glsl */ `
vec3 world(vec2 p){
  float f=max(0.,F);
  float breath=smoothstep(0.,.64,f);
  float rush=smoothstep(.89,1.93,f);
  vec2 start=U.xy;
  vec2 end=mix(start+vec2(U.z*.487,.048)*breath,vec2(A*.5,.48),rush*.81);
  vec2 q=p-end;
  float radius=.022+.028*smoothstep(.0,.57,T)+.202*breath+.051*f+.86*rush;
  vec2 v=q/radius;
  vec2 wind=vec2(-U.z*f*.87,T*.73);
  vec2 flow1=flow(v*.77+wind);
  float angle=atan(v.y,v.x);
  float r=length(v);
  float h=mist(v*1.62+flow1*.85+wind);
  vec2 displacement=flow(p*5.+wind);
  float nearHeat=beam(r-1.,.42);
  vec2 hotAir=displacement*.059*nearHeat;
  vec3 c=grade(p+hotAir,vec3(1.,.36,.12),.87)*(.91-.47*breath);
  float warm=beam(length(p-start),.28)*smoothstep(.05,.55,T);
  c+=vec3(.54,.11,.016)*(warm+.21*nearHeat);
  // 흩어진 잔불이 입가로 빨려 든다.
  c+=heat(trails(p-start,46.,-2.2,.137,4.))*(1.-breath);
  float flame=0.;
  if(F>=0. && f<1.68){
    vec2 b=p-start;
    float x=b.x*U.z;
    float span=max(.02,abs(end.x-start.x));
    float u=sat(x/span);
    vec2 jets=vec2(x*4.6-T*3.83,b.y*11.+T*.33);
    float turbulence=mist(jets+flow(jets*.69)*.84);
    float w=.021+.124*pow(u,1.35);
    float d=b.y-(end.y-start.y)*u+.035*u*sin(u*5.-T*10.)+.045*u*(turbulence-.5);
    float tube=length(vec2(x-clamp(x,0.,span),d))/w;
    float fireJet=sat(1.4-tube*1.12+turbulence*.85);
    flame+=fireJet*(.54+turbulence*1.1)*smoothstep(0.,.23,f)*(1.-smoothstep(1.07,1.68,f));
    c+=vec3(.97,.19,.009)*beam(tube,1.89)*.38*smoothstep(.02,.32,f);
  }
  if(r<1.96) {
    // 구면 좌표를 난류에 태워 흰 불씨와 검붉은 골이 함께 말려 들어가게 한다.
    float z=sqrt(sat(1.-r*r));
    vec2 ball=rot(.68*T*U.z+z*.68)*v;
    vec2 uv=ball*(1.67-.38*z)+flow1*.57+vec2(-.22*T,.57*T);
    float f1=mist(uv);
    float f2=mist(uv*2.41+flow(uv*1.69)*.73+wind*.72);
    float f3=Q<.5?h:mist(uv*5.81+flow1*1.63);
    float gases=.49*f1+.34*f2+.17*f3;
    float ridge=1.-sat(abs(gases-.51)*9.);
    float d=r-.96+.41*(h-.5)+.32*(f2-.5)+.061*sin(5.*angle+T*3.);
    float shell=1.-smoothstep(-.12,.19,d);
    // 넓게 번진 빛 사이로 어두운 불결이 보이도록 뜨거운 능선만 강조한다.
    float molten=(.12+gases*gases*1.75+sq(ridge)*.49+.12*z)*shell;
    float fringe=beam(d,.049)*(.66+.48*h);
    float eddy=beam(d-.096-.045*sin(angle*5.-T*7.),.012)*h;
    float core=beam(r,.21)*.46;
    float k=molten+fringe+.68*eddy+core;
    c*=1.-shell*.96;
    flame=max(flame,k);
    c+=vec3(.97,.069,.003)*beam(d,.33)*.37;
  }
  c+=heat(flame);
  c+=vec3(1.,.24,.015)*beam(q.y,.002)*beam(q.x,.23)*.47;
  float sparks=embers(p+wind*.17,T*1.52);
  if(Q>1.)sparks+=embers(p*1.54-wind*.22+2.,T*.76)*.87;
  vec2 smoke=flow(p*1.6+vec2(0.,T*.48));
  float soot=mist(p*2.31+smoke*1.63+vec2(0.,T*.44));
  vec3 coal=vec3(.024,.006,.016)+vec3(.83,.082,.003)*pow(soot,4.);
  c=mix(c,coal,smoothstep(1.61,2.26,f+.5*(soot-.45)));
  c+=heat(sparks)*smoothstep(.22,.76,T);
  return c;
}`;

function mouth(s){
  const {face,hands}=s.frame;
  const sign=hands.find(h=>h.pinch>.65);
  const p=face?.mouth||sign?.pinchPoint||(hands.length===2?mid(hands[0].tip.index,hands[1].tip.index):null);
  return p?{x:clamp(p.x/s.h,.06,s.a-.06),y:clamp(p.y/s.h,.07,.87)}:null;
}
export default function create(env) {
  let roar;
  return scene(env,{back,end:2.98,fade:.7,look:{bloom:.34,threshold:.87,vignette:.62,aberration:.13},
    start(s){
      const p=mouth(s)||{x:s.a*.5,y:.377};
      s.U.set(p.x,p.y,p.x>s.a*.54?-1:1,0);
      s.audio.whoosh(.52,{from:2400,to:186,gain:.44});
      s.audio.crackle({gain:.16,rate:33,dur:1.4});
    },
    update(s){
      const p=mouth(s);
      if(p&&s.fly<.91)follow(s.U,p,s.dt,22);
      if(s.t>.51 && s.fly<0)s.fire();
      if(s.passed(1.82)){
        s.audio.boom({pitch:.56,gain:.86,length:1.59});
        s.post.shake(15,.66);
        roar?.stop(.93);
      }
    },
    fire(s){
      roar=s.audio.fire({gain:.56});
      s.audio.whoosh(1.09,{gain:.61,from:120,to:2680});
      s.audio.boom({pitch:1.23,gain:.45});s.post.shake(5,.25);
    }
  });
}
