// 진안상애 · 노을 속에 층을 이룬 칼의 들판과 두 고리를 잇는 붉은 약속의 실
import {scene,paint,seed,preload as prepare} from '../_shared/stage.js';
let valley,foreground;
export function preload(){
  prepare(); if(valley)return;
  const rnd=seed(714);
  function sword(g,x,y,size,angle,light){
    g.save();g.translate(x,y);g.rotate(angle);g.scale(size,size);
    const ink=light?'#23132b':'#4a2d49';
    function poly(d,c,l,w=1.5){
      const p=new Path2D(d);
      if(c){g.fillStyle=c;g.fill(p);}
      if(l){g.strokeStyle=l;g.lineWidth=w;g.stroke(p);}
    }
    function rect(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h);}
    const gold='#e99a63';
    const blade=g.createLinearGradient(-15,-400,1,2);
    ['#724263','#ffeacc','#b67b92','#451936'].forEach((c,i)=>blade.addColorStop(i/3,c));
    poly('M-14 -388 Q-7 -194 -23 0 L-5 0 Q17 -209 14 -388Z',blade,ink,3);
    poly('M-10 -386 Q-6 -198 -20 -7 L-13 -2 Q5 -221 2 -386Z',ink);
    poly('M13 -381 Q16 -250 -5 -6',null,'#fff4db',3.6);
    rect(-18,-399,36,34,gold);rect(-13,-390,19,25,ink);
    poly('M-62 -408 Q0 -422 62 -408 L57 -393 Q0 -400 -60 -394Z',ink,gold,3);
    rect(-14,-572,28,159,ink);
    rect(-11,-558,20,135,'#bc4955');
    for(let i=0;i<7;i++){
      const h=-559+i*20;
      poly('M-14 '+h+' l26 18 0 6 -26 -16Z M14 '+h+' l-26 18 0 6 26 -16Z',ink);
    }
    rect(-16,-574,32,14,gold);rect(-13,-570,22,5,ink);
    rect(-16,-425,32,12,gold);
    if(light)poly('M12 -550 Q127 -601 159 -527 Q106 -558 88 -529 Q55 -502 12 -541Z','#9e1733','#e84748');
    g.restore();
  }
  function ground(g,y0,h,color,count) {
    g.beginPath();g.moveTo(0,1080);
    for(let x=0;x<=2304;x+=7)g.lineTo(x,y0+h*(Math.sin(x*.012)+.55*Math.sin(x*.023))+rnd()*10);
    g.lineTo(2304,1080);g.fillStyle=color;g.fill();
    for(let i=0;i<count;i++){
      const x=rnd()*2304,y=y0+rnd()*(1080-y0),l=15+rnd()*56;
      g.fillStyle=rnd()<.19?'#dc826d':color;
      g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+4,y-l*.45,x+l*.62,y-l);
      g.lineTo(x+4,y);g.fill();
    }
  }
  valley=paint(2304,1080,g=>{
    for(let j=0;j<3;j++){
      const y=572+j*67;
      for(let i=0;i<17-j*3;i++)sword(g,(i+rnd()*.6)*2304/(17-j*3),y+48,.21+j*.112+rnd()*.08,(rnd()-.5)*.86,false);
      ground(g,y,17,['#955974','#77415d','#572f51'][j],200);
    }
  });
  foreground=paint(2304,1080,g=>{
    for(const [x,y,s,a] of [[52,924,1.18,.22],[278,856,.93,-.35],[454,917,1.32,.22],[725,876,.63,-.15],[887,899,.77,.35],[1494,860,.7,-.27],[1641,851,.98,.23],[1842,952,1.42,-.24],[2126,891,.94,.29],[2261,827,.77,-.11]])
      sword(g,x,y,s,a,true);
    ground(g,817,20,'#331c35',1030);ground(g,912,23,'#1b142c',870);
  });
}
const back=/* glsl */ `
uniform sampler2D farField,nearField;
vec3 thread(vec3 c,float d,float shade,float w) {
  c=mix(c,vec3(.49,.001,.021)*shade,1.-smoothstep(w,w+.002,abs(d)));
  return c+vec3(.71,.03,.027)*beam(d+w*.48,.0016)*shade;
}
vec3 world(vec2 p) {
  float x=p.x-A*.34;
  vec2 sun=p-vec2(A*.294,.355);
  float r=length(sun);
  float z=mist(vec2(p.x*1.35+T*.032,p.y*4.));
  float u=mist(p*vec2(4.8,13.)+vec2(T*.09,0.)+z*.65);
  float n=z*.74+.39*u-.09;
  vec3 pink=vec3(1.25,.29,.226);
  vec3 c=mix(vec3(.092,.037,.193),vec3(1.03,.358,.24),smoothstep(-.06,.49,p.y));
  c+=pink*(.32+.32*u)*smoothstep(.32,.59,n);
  c+=vec3(1.48,.71,.37)*beam(n-.46,.066)*smoothstep(.0,.43,p.y);
  c=mix(c,c*vec3(.46,.31,.54),smoothstep(.56,.81,n));
  c+=vec3(1.16,.73,.31)*beam(r,.26)+vec3(1.63,1.22,.77)*(1.-smoothstep(.082,.084,r));
  c+=vec3(1.,.51,.3)*beam(p.y-.464,.14)*.58;
  float sway=sin(T*.41)*.016+(M.x-C.x)*.013;
  vec2 uv=vec2(p.x/A*.914+.043+sway*.32,1.-p.y+.39*exp(-T*3.81));
  vec4 hill=texture2D(farField,uv);
  c=mix(c,hill.rgb,hill.a);
  c+=pink*(.72+.28*z)*beam(p.y-.566,.068)*.41;
  // 양쪽 구름을 가로질러 한 매듭으로 돌아오는 실
  float line=.151+.095*sin(x*6.+T*1.4)*x+.091*x*x;
  c=thread(c,p.y-line,.85,.004);
  float a=p.y-.12+.22*x*x-.17*x*sin(x*6.-T*.96);
  c=thread(c,a,.72,.007+.003*cos(8.*x+T));
  vec2 knot=vec2(abs(x),p.y-.135);
  vec2 e=rot(-.21-.14*sin(T*1.4))*(knot-vec2(.117,.0));
  float d=length(e*vec2(.64,1.17))-.075;
  c=thread(c,d,1.16,.0074);
  c+=vec3(1.41,.76,.24)*beam(length(knot)-.034,.003);
  c+=vec3(.82,.46,.29)*beam(length(knot),.033);
  vec2 nearUV=vec2(p.x/A*.91+.045+sway,1.-p.y+.54*exp(-T*3.4));
  vec4 fg=texture2D(nearField,nearUV);
  vec3 metal=fg.rgb;
  float glint=beam(fract(p.x*.47-T*.39+p.y*.21)-.5,.021);
  metal+=vec3(1.64,1.19,.75)*glint*smoothstep(.19,.48,fg.r);
  c=mix(c,metal,fg.a);
  c+=pink*(beam(r,.17)*.39+beam(p.y-.789,.052)*z*.13);
  return c;
}`;
const front=/* glsl */ `
void main(){
  vec2 p=pos();
  float k=0.;
  for(int i=0;i<8;i++){
    if(i>=5 && Q<.5)break;
    float j=float(i);
    vec2 a=vec2(fract(j*.791+T*.098+.032*sin(T*2.+j))*A,
                fract(j*.461+T*.125+.088*sin(T+j*3.)));
    vec2 v=rot(j+T*1.45)*(p-a);
    v.y+=v.x*v.x*14.;
    k+=band(length(v*vec2(.75,2.+sin(j+T*2.))),.019+.005*sin(4.*j));
  }
  gl_FragColor=vec4(1.35,.38,.35,G*sat(k*1.85));
}`;
export default function create(env) {
  return scene(env,{back,front,textures:{farField:valley,nearField:foreground},
    edge:'1.,.54,.26',rim:'#ffb87d',light:{brightness:1.07,tintAmount:.14},
    look:{bloom:.52,threshold:.79,vignette:.46},wipe:'abs(p.y-.42)*1.43',
    start({audio}){
      audio.gong({freq:110,gain:.38});audio.whoosh(.91,{gain:.28,from:204,to:1820});
      audio.drone({freq:55,gain:.16,cutoff:248});
    },
    update(s) {
      if(s.beat(.22,3.6)){
        const i=Math.floor(s.t/3.6)%4;
        s.audio.shimmer({base:[440,554.37,659.25,493.88][i],gain:.2,pan:i%2 ? .41 : -.41,length:3.4});
      }
      if(s.beat(1.44,3.6))s.audio.tick({freq:1318.5,gain:.12,send:.7});
    },
    release({audio}){audio.shimmer({base:880,gain:.26});audio.whoosh(.73,{gain:.23});}
  });
}
