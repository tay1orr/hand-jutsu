// 복마어주자 · 처마와 공포, 등롱, 회랑을 따로 그린 반사 원판
import { scene, paint, preload as prepare } from '../_shared/stage.js';
let shrine;
export function preload() {
  prepare();
  if(shrine)return;
  shrine=paint(2048,1024,g=>{
    g.translate(1024,0);
    function path(d,fill,line,w=2){
      const p=new Path2D(d);
      if(fill){g.fillStyle=fill;g.fill(p);}
      if(line){g.strokeStyle=line;g.lineWidth=w;g.stroke(p);}
    }
    function rect(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h);}
    function dot(x,y,r,c){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();}
    function beam(x,y,w,h){
      rect(x-w/2,y,w,h,'#160812');
      rect(x-w*.32,y,w*.22,h,'#76151a');
      rect(x+w*.35,y,w*.1,h,'#dd5032');
      for(const k of [y+8,y+24,y+h-19])rect(x-w*.6,k,w*1.2,5,'#ca6738');
    }
    function lantern(x,y,s){
      g.save();g.translate(x,y);g.scale(s,s);
      rect(-2,-77,4,62,'#170913');
      rect(-20,-43,40,9,'#250a14');
      g.shadowColor='#ff3911';g.shadowBlur=35;
      path('M-14 -34 Q-36 0 -14 35 L14 35 Q36 0 14 -34Z','#ff6918','#ffb141');
      g.shadowBlur=0;
      rect(-6,-32,12,63,'#ffe596');
      for(let k=-3;k<=3;k++)rect(-23,k*9,46,2,'#ac2410');
      rect(-17,33,34,9,'#0f0816');rect(-3,42,6,33,'#c93115');
      g.restore();
    }
    function roof(x,y,w,h) {
      g.save();g.translate(x,y);g.scale(w/600,h/210);
      for(const sign of [-1,1]){
        g.save();g.scale(sign,1);
        path('M-1 1 L285 1 Q470 161 616 118 Q592 193 490 205 Q265 225 -1 215Z','#110811');
        for(let i=0;i<37;i++){
          const u=i/36;
          path('M'+(u*276)+' 2 Q'+(u*416)+' 137 '+(u*594)+' '+(204-u**4*49),null,i%4?'#45121a':'#73201d',3);
        }
        path('M0 202 Q504 216 620 118 Q586 184 549 199 Q428 241 0 227Z','#2a0913','#da4924',5);
        path('M0 221 Q510 231 596 165',null,'#ffad4c',3);
        path('M0 -3 L273 -3 Q357 -7 374 -73 Q400 -6 280 25 L0 23Z','#1c0910','#ff672a',4);
        path('M493 183 Q635 123 642 40 Q671 160 565 191Z','#11070e','#f75024',4);
        for(let i=0;i<=17;i++){
          const X=i*31,Y=214-(i/17)**5*22;
          rect(X,Y,13,19,'#100710');dot(X+6,Y+7,4,'#f59a43');
        }
        lantern(528,268,.84);g.restore();
      }
      g.restore();
    }
    function wall(x,y,w,h) {
      g.save();g.translate(x,y);
      rect(-w,0,2*w,h,'#210911');
      for(let i=-4;i<=4;i++) {
        const u=i*w*.232;
        const c=g.createLinearGradient(0,0,0,h);
        c.addColorStop(0,'#590d11');c.addColorStop(.65,'#f24319');c.addColorStop(1,'#812017');
        rect(u-w*.09,0,w*.18,h,c);
        for(let j=-3;j<=3;j++)rect(u+j*w*.023,0,6,h,'#350b10');
        for(let j=0;j<7;j++)rect(u,j*h/7,w*.2,5,'#210811');
        beam(u+w*.103,-12,w*.049,h+30);
      }
      for(const k of [12,32,h-15]){rect(-w-35,k,2*w+70,13,'#170713');rect(-w-35,k,2*w+70,3,'#b73f1d');}
      g.restore();
    }
    for(const s of [-1,1]) {
      wall(s*812,635,264,158);roof(s*812,500,330,140);
    }
    wall(0,277,383,410);
    roof(0,100,517,189);
    wall(0,499,539,322);
    roof(0,248,739,258);
    path('M-366 520 Q0 630 366 520',null,'#1b0810',16);
    path('M-366 526 Q0 636 366 526',null,'#ee9440',4);
    for(const s of [-1,1]) {
      g.save();g.scale(s,1);
      for(let j=0;j<3;j++) {
        const x=156+j*87;
        path('M'+x+' '+(568-j*11)+' l8 35 -10 -4 18 45 -33 -32 6 -4 -11 -39Z','#ffd0a1');
      }
      for(const x of [306,458]){beam(x,523,57,276);rect(x-46,538,92,21,'#1b0911');}
      lantern(385,618,1.36);
      for(let i=0;i<10;i++)beam(194+i*82,712,22,106);
      g.restore();
    }
    for(let y of [733,775,810]) {
      rect(-1024,y,2048,24,'#150813');rect(-1024,y,2048,4,'#ed551f');
    }
    for(let k=0;k<7;k++){
      rect(-595-k*42,834+k*24,1190+k*84,24,'#210712');
      rect(-595-k*42,834+k*24,1190+k*84,3,'#bf3314');
    }
  });
}
const back=/* glsl */ `
uniform sampler2D palace;
vec3 world(vec2 p){
  float tide=.697+.005*sin(T*1.2);
  float depth=max(0.,p.y-tide);
  vec2 q=vec2(p.x-A*.5,tide-abs(p.y-tide));
  float ripple=0.;
  if(depth>0.){
    vec2 w=vec2(q.x*5.,3./(.14+depth)+T*1.5);
    ripple=mist(w+T*.18)-.5;
    q+=vec2(ripple*.069,depth*.32+ripple*(.026+depth*.42));
  }
  float cloud=mist(q*vec2(1.57,3.28)+vec2(T*.065,0.));
  cloud+=.42*mist(q*vec2(4.,14.)+vec2(-T*.13,1.));
  float moon=length(q-vec2(-.51,.226));
  vec3 fire=vec3(1.,.082,.011);
  vec3 c=vec3(.034,.001,.008)+fire*pow(sat(cloud*.84+q.y*.43),3.)*.89;
  c+=fire*beam(moon,.24)*.62;
  c+=vec3(1.7,.66,.17)*(1.-smoothstep(.158,.161,moon))*(1.-.65*smoothstep(.6,1.1,cloud));
  c+=vec3(1.5,.12,.014)*beam(moon-.172,.0018);
  float scale=.704+.014*sin(T*.66)+.15*exp(-2.2*T);
  vec2 uv=vec2(.5+q.x/(scale*2.31)+(M.x-C.x)*.014, .052+(tide-q.y)/scale-.61*exp(-T*4.));
  vec4 temple=texture2D(palace,uv);
  float lamps=1.+.14*sin(T*5.)+.11*sin(T*8.2);
  c=mix(c,temple.rgb*vec3(1.62,1.18,.81)*lamps,temple.a*step(.0,uv.y));
  c+=fire*.54*beam(q.y-.626,.055)*sq(mist(vec2(q.x*4.+T*.21,q.y*17.))+.28);
  if(depth>0.) c=c*vec3(.52,.27,.49)+fire*sq(ripple)*.55;
  c+=fire*beam(depth-.023,.002)*.19;
  return c;
}`;
const front=/* glsl */ `
float cut(vec2 p,float t,float a,float off){
  vec2 q=rot(a)*p;
  float force=smoothstep(.0,.085,t)*(1.-smoothstep(.12,.64,t));
  float y=q.y+off+q.x*q.x*.042;
  return (beam(y,.0017)+beam(y+.006,.009)*.33)*force*(1.-smoothstep(t*13.-1.75,t*13.-1.,q.x));
}
void main(){
  vec2 p=pos()-vec2(A*.5,.43);
  float t=mod(T+.0,4.7);
  float k=cut(p,t-.72,.42,.035)+cut(p,t-1.04,-.74,-.05);
  float f=t-2.74;
  if(f>0.) {
    for(int i=0;i<4;i++) {
      float j=float(i);
      k+=cut(p,f-j*.071,-.22,.33-j*.26)+cut(p,f-.26-j*.061,1.08,.43-j*.34);
    }
  }
  gl_FragColor=vec4(mix(vec3(1.7,.013,.005),vec3(2.,1.37,.94),smoothstep(.16,.93,k)),G*sat(k*2.));
}`;
export default function create(env) {
  return scene(env,{back,front,textures:{palace:shrine},rim:'#ff4520',edge:'1.,.035,.004',
    wipe:'abs(p.y-C.y)*.76+abs(p.x-C.x)*.25',look:{vignette:.58,aberration:.185,bloom:.75},
    start({post,audio}){
      post.shake(13,.64);
      audio.gong({freq:68,gain:.51});audio.boom({pitch:.74,gain:.73});
      audio.drone({freq:38,gain:.22});
    },
    update(s) {
      for(const [at,pan] of [[.74,-.64],[1.07,.64],[2.8,.5],[3.02,-.38],[3.22,.17]]) {
        if(!s.beat(at,4.7))continue;
        s.audio.slash({pan,gain:at<2 ? .45 : .31});
        s.post.shake(6,.17);
      }
      if(s.beat(3.41,4.7))s.audio.boom({pitch:1.32,gain:.35});
      if(s.beat(4.24,9.4))s.audio.gong({freq:87,gain:.29});
    },
    release({audio}) {audio.slash({gain:.54});audio.gong({gain:.25,freq:62});}
  });
}
