// 감합암예정 · 수면에서 번갈아 몸을 드러내는 먹빛 늑대 두 마리
import {scene,seed,paint,preload as prepare} from '../_shared/stage.js';
let wolf,forest;
export function preload(){
  prepare();
  if(wolf)return;
  wolf=paint(768,768,g=>{
    const ink=g.createLinearGradient(0,200,550,640);
    ink.addColorStop(0,'#104049');ink.addColorStop(.42,'#081626');ink.addColorStop(1,'#030310');
    const shape=(d,c,w,l)=>{
      const p=new Path2D(d);g.fillStyle=c;g.fill(p);
      if(w){g.strokeStyle=l;g.lineWidth=w;g.stroke(p);}
    };
    shape('M341 236 L400 52 Q460 120 450 253Z','#080f1c',4,'#329895');
    shape('M9 764 Q74 595 113 526 L52 548 L167 403 L105 415 L231 286 Q180 177 191 30 Q271 82 345 197 L455 209 432 222 515 273 541 332 699 386 672 437 608 462 519 474 627 475 596 510 457 533 402 602 415 568 373 754Z',ink,5,'#419da4');
    shape('M198 52 L304 197 263 171 253 211Z','#19515c');
    shape('M237 279 L139 391 229 339 105 515 265 383 212 397Z','#11373f');
    shape('M380 234 L471 264 528 335 495 323 446 278Z','#235358');
    shape('M462 365 L539 385 610 420 560 408 612 435 475 457 528 439 408 438 440 411 303 470Z','#133741');
    shape('M287 397 L427 339 381 377 416 371 263 487 338 406Z','#0b232e');
    shape('M402 495 L471 470 387 586 340 677 368 554 335 577Z','#0b242c');
    shape('M656 374 L710 387 664 426 641 413Z','#030412');
    shape('M475 450 L517 473 550 465 531 485 454 471Z','#01040c');
    g.shadowColor='#3efffa';g.shadowBlur=30;
    shape('M386 294 L486 322 493 334 Q434 346 386 294Z','#a7fff3',6,'#25eadb');
    g.shadowBlur=0; shape('M436 311 L450 317 448 332Z','#00464b');
  });
  forest=paint(2048,512,g=>{
    const rnd=seed(2009);
    for(let j=0;j<3;j++){
      g.fillStyle=['#1d5363','#102f40','#081426'][j];
      for(let i=0;i<62;i++){
        const x=rnd()*2048, y=130+104*j+Math.sin(x*.007+j)*44+rnd()*54;
        g.beginPath();g.moveTo(x,y);
        for(let k=0;k<7;k++) {
          const h=24*k+25;
          g.lineTo(x+h*.24,y+h);g.lineTo(x+h*.14,y+h-5);
        }
        g.lineTo(x+32,512);g.lineTo(x-33,512);
        for(let k=6;k>=0;k--){
          const h=24*k+25;
          g.lineTo(x-h*.22,y+h);g.lineTo(x-h*.11,y+h-5);
        }
        g.fill();
      }
    }
  });
}
const back=/* glsl */ `
uniform sampler2D beast;
uniform sampler2D trees;
vec3 world(vec2 p){
  float horizon=.626+.009*sin(T*.68);
  float depth=max(0.,p.y-horizon);
  float left=step(A*.5,p.x);
  vec2 q=vec2(p.x,horizon-abs(p.y-horizon));
  float ripple=0.;
  float rise=smoothstep(.28+left*.43,1.28+left*.62,T);
  float bob=sin(T*1.28+left*3.14);
  float dive=.219*pow(.5+.5*sin(T*.94+left*3.14-2.1),6.);
  float location=(.184+.019*sin(T*.76+left*2.))*A;
  vec2 rel=vec2(abs(min(p.x,A-p.x)-location),depth*2.5);
  float rings=sin(length(rel)*51.-T*5.)*.5+.5;
  if(depth>0.){
    ripple=mist(vec2(p.x*5.,.89/(.048+depth)+T*1.4))-.5;
    q+=vec2(ripple*.059,depth*.27+(.034+.43*depth)*ripple+.012*rings);
  }
  vec2 n=flow(q*vec2(2.,4.)+T*.065);
  float vapor=mist(q*vec2(1.9,4.3)+n*.83-vec2(T*.075,0.));
  vec3 green=vec3(.016,.61,.63), dark=vec3(.003,.008,.027);
  vec2 moon=q-vec2(A*.727,.194);
  float r=length(moon);
  float haze=mist(vec2(q.x*1.8-T*.14,q.y*13.))*.79+.3*vapor;
  vec3 c=dark+green*(vapor*vapor*.38+.25*beam(q.y-.44,.18)+.62*beam(r,.23));
  c+=vec3(.49,1.27,1.09)*(1.-smoothstep(.125,.128,r))*(1.32-.56*mist(moon*19.));
  c+=green*beam(r-.137,.0014);
  c*=1.-.89*smoothstep(.34,.76,haze);
  vec4 woods=texture2D(trees,vec2(q.x/A*.91+.04+.023*sin(T*.32),(horizon-q.y)*1.82));
  c=mix(c,woods.rgb,woods.a);
  c+=green*.57*beam(q.y-.55,.132)*sq(haze+.23);
  float size=.523-.085*left+.027*sin(T*.9);
  vec2 uv=vec2((min(q.x,A-q.x)-location)/size+.43,
       (horizon-q.y+dive+.02*bob)/size+.085+(1.-rise)*.99);
  uv.y+=n.x*.027;
  uv.x+=n.y*.038;
  if(uv.x>0. && uv.x<1. && uv.y>0. && uv.y<1.){
    vec4 ink=texture2D(beast,uv);
    vec2 eye=uv-vec2(.58,.586);
    c=mix(c,ink.rgb,ink.a*smoothstep(.0,.11,uv.y));
    c+=green*(beam(eye.y,.004)*beam(eye.x,.24)+.42*beam(length(eye),.064))*rise;
    c+=green*beam(eye.y,.013)*beam(eye.x,.047)*1.6;
  }
  float f=mist(vec2(q.x*3.+T*.15,q.y*13.-T*.29)+n);
  c+=green*beam(q.y-horizon,.102)*pow(sat(f+.062),3.);
  if(depth>0.){
    c*=vec3(.42,.51,.52)*(.63+.54*ripple);
    c+=green*sq(rings)*beam(depth,.087)*(.08+.31*abs(ripple));
    c+=green*beam(length(rel)-fract(T*.37+left*.5)*1.1,.006)*beam(depth,.104)*.63;
  }
  return c;
}`;
const front=/* glsl */ `
void main(){
  vec2 p=pos();
  float ink=mist(p*vec2(3.,6.)+vec2(T*.11,T*.26));
  float y=p.y+.17*(ink-.5);
  float x=length(vec2((p.x-M.x)*.48,(p.y-.82)*1.7));
  float ring=beam(x-fract(T*.48)*.56,.005)*.41;
  float m=smoothstep(.7,.94,y);
  gl_FragColor=vec4(vec3(.001,.012,.026)+vec3(.016,.35,.34)*(ring+.16*ink),m*.91*G);
}`;
export default function create(env){
  return scene(env,{back,front,textures:{beast:wolf,trees:forest},rim:'#60ffed',edge:'.003,.34,.46',
    wipe:'1.-p.y',open:.94,look:{vignette:.61,bloom:.74},
    start({audio}){
      audio.drone({freq:42,gain:.31,cutoff:247});
      audio.whoosh(1.32,{from:1150,to:104,gain:.56});
    },
    update(s){
      if(s.beat(.95,6.68)||s.beat(1.61,6.68)) {
        s.audio.boom({gain:.43,pitch:.59,pan:Math.sin(s.t*4)*.61});
        s.audio.whoosh(.61,{gain:.31,from:104,to:960});
      }
      if(s.beat(4.13,6.68))s.audio.shimmer({gain:.13,base:294,length:3.5});
    },
    release({audio}){audio.whoosh(.8,{gain:.49,from:1690,to:74});}
  });
}
