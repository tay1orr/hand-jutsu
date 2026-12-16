// 자폐원돈과 · 금박을 두른 조각상 손바닥 여덟 개가 호흡하듯 안으로 들어온다.
import { scene, paint, preload as prepare, clamp, dist } from '../_shared/stage.js';
let palm;
export function preload(){
  prepare();if(palm)return;
  palm=paint(512,900,g=>{
    const fill=(d,c,stroke,w=3)=>{
      const path=new Path2D(d);
      if(c){g.fillStyle=c;g.fill(path);}
      if(stroke){g.lineWidth=w;g.strokeStyle=stroke;g.stroke(path);}
    };
    const gold='#ffbf73',shine='#ffedc4';
    const d='M174 908 Q203 688 172 596 L112 507 Q86 446 30 414 Q10 398 32 384 Q65 362 111 399 L153 428 Q181 443 169 375 L111 122 Q102 76 133 75 Q157 74 167 113 L228 310 Q239 324 242 295 L228 54 Q229 18 256 22 Q278 21 284 59 L299 298 Q305 318 312 297 L344 103 Q352 72 375 79 Q401 85 393 121 L363 336 Q361 359 377 346 L446 209 Q462 182 483 196 Q498 207 488 233 L417 402 C384 498 384 547 334 602 Q320 653 378 909Z';
    const gradient=g.createLinearGradient(118,90,366,757);
    ['#fff1cd','#f6ccad','#c593ae','#7b4a82','#372151','#160f33'].forEach((c,i)=>gradient.addColorStop(i/5,c));
    fill(d,gradient,gold,6);
    g.save();g.clip(new Path2D(d));
    const edge=g.createLinearGradient(65,420,449,432);
    edge.addColorStop(0,'#49124878');edge.addColorStop(.43,'#dd8fc400');edge.addColorStop(.74,'#93539d11');edge.addColorStop(1,'#321137ec');
    g.fillStyle=edge;g.fillRect(0,0,512,900);
    fill('M93 387 Q131 489 206 521 Q279 544 309 423 Q282 527 226 544 Q168 567 208 706 L93 653Z','#54215770');
    fill('M328 634 Q269 571 303 484 Q370 422 394 388 L453 459 408 698Z','#36133f78');
    fill('M104 406 C195 401 240 494 221 542 M188 394 Q247 348 380 381 M230 345 Q332 375 378 328 M255 524 Q273 559 249 588',null,'#632753aa',4);
    fill('M124 417 C192 412 236 485 218 522 M203 395 Q251 359 346 380 M234 347 Q333 377 378 332',null,'#ffc591',2);
    for(const [x,y,a] of [[145,152,-.28],[166,231,-.28],[257,121,-.056],[264,219,-.04],[360,167,.15],[345,246,.15],[444,267,.46],[417,326,.46]]) {
      g.save();g.translate(x,y);g.rotate(a);
      fill('M-17 0 Q-7 5 14 2 M-13 9 Q0 13 8 11',null,'#8130558a',3);
      g.restore();
    }
    for(const y of [606,618,663,681,767,774]){
      fill('M128 '+y+' q119 49 241 -4',null,gold,y===663?9:3);
    }
    fill('M248 614 L277 647 250 684 222 649Z','#512049',gold);
    fill('M248 631 L259 648 249 666 239 648Z',shine);
    fill('M163 685 Q242 739 368 677 L419 907 106 908Z','#1f1138');
    for(let i=0;i<5;i++)fill('M'+(181+36*i)+' 692 q35 131 9 242',null,'#824373',7);
    g.restore();
    fill(d,null,shine,2.7);
    g.translate(274,451);
    for(let i=0;i<4;i++){
      g.rotate(Math.PI*.5);
      fill('M0 -65 Q27 -26 0 -12 Q-26 -27 0 -65Z','#511d4b9e',gold,2.5);
    }
    g.strokeStyle=gold;g.lineWidth=4;
    g.beginPath();g.arc(0,0,47,0,Math.PI*2);g.stroke();
  });
}
const back=/* glsl */ `
uniform sampler2D statue;
vec3 gild(vec3 c,vec2 p,vec2 origin,float angle,float size,float j) {
  vec2 r=rot(-angle)*((p-origin)/size);
  float curl=.065*sin(T*1.4+j)+.08*(1.-U.x);
  r.x+=curl*smoothstep(.09,.43,-r.y);
  vec2 uv=vec2(.5+1.758*r.x,.5-r.y);
  if(uv.x<=0.||uv.x>=1.||uv.y<=0.||uv.y>=1.)return c;
  vec4 s=texture2D(statue,uv);
  float shadow=texture2D(statue,uv+vec2(-.026,.02)).a;
  vec2 m=uv-vec2(.535,.496);
  float r2=length(m*vec2(.56,1.));
  vec3 light=vec3(1.,.42,.12);
  vec3 hand=s.rgb*(.74+.25*cos(j-T*.9));
  hand+=light*beam(r2-.064,.002)*.67;
  hand+=vec3(1.,.6,.28)*beam(r2,.018)*(.3+U.y)*1.65;
  return mix(c*(1.-.78*shadow),hand,s.a);
}
vec3 world(vec2 p) {
  vec2 q=p-vec2(A*.5,.447),h=vec2(min(p.x,A-p.x),p.y);
  float side=step(A*.5,p.x);
  float a=atan(q.y,q.x),r=length(q);
  vec3 plum=vec3(.47,.073,.43), gold=vec3(1.18,.51,.18);
  float silk=mist(vec2(sin(a*3.+T*.3)+T*.05,r*7.-T*.28)+flow(q*2.6)*.88);
  float breathe=U.y;
  vec3 c=vec3(.014,.002,.038)+plum*(silk*silk*.54+beam(r-.36,.14)*.42);
  float petals=.335+.065*cos(8.*a-T*.42);
  c+=gold*(beam(r-petals,.002)+beam(r-petals-.018,.0014))*.53;
  c+=plum*(beam(r-.335,.052)+beam(r-.23,.012))*(.44+breathe*.78);
  c+=gold*beam(r-.26-breathe*.035,.0022);
  c+=plum*beam(sin(16.*a+T*.52),.009)*.46;
  float wave=sin(T*1.24+side*.82);
  float enter=exp(-T*2.65);
  float x=.04*wave+.058*(1.-U.x)-enter*.47;
  if(Q>.5)c=gild(c,h,vec2(A*.33,.028+.043*wave-enter*.5),2.87+.2*wave,.47,1.);
  c=gild(c,h,vec2(A*.144+x,.187+.02*wave),1.93-.17*wave,.72,2.);
  c=gild(c,h,vec2(A*.117-x*.41-enter*.7,.50),1.31+.226*wave,.68,3.);
  c=gild(c,h,vec2(A*.251+x*.56,.824-.034*wave+enter*.32),.52+.17*wave,.72,4.);
  c+=plum*beam(q.y-.43,.087)*silk*.5;
  return c;
}`;
export default function create(env){
  return scene(env,{back,textures:{statue:palm},rim:'#edaae4',edge:'.83,.31,.56',look:{bloom:.77,vignette:.59},
    wipe:'min(p.x,A-p.x)*2./A',
    start(s){
      s.U.x=.82;s.audio.drone({freq:73.4,gain:.23,cutoff:390});
      s.audio.gong({freq:146.8,gain:.41});
    },
    update(s){
      const [a,b]=s.frame.hands;
      const spread=b?clamp(dist(a.palm,b.palm)/s.w*1.53):.63;
      s.U.x+=(spread-s.U.x)*(1-Math.exp(-s.dt*6));
      s.U.y=Math.exp(-(s.t%1.64)*4.6)+.5*Math.exp(-((s.t+1.39)%1.64)*9);
      if(s.beat(.04,1.64))s.audio.heartbeat({gain:.47});
      if(s.beat(.48,4.92))s.audio.shimmer({gain:.19,base:587.33,length:2.75});
    },
    release({audio}){audio.heartbeat({gain:.6});audio.glass({gain:.27});}
  });
}
