// 손끝 술식 1판. 무대의 좌표는 위에서 아래로, 길이는 화면 높이 1을 기준으로 한다.
import * as THREE from 'three';
import { CAMERA_GLSL, cameraUniforms, screenQuad, clamp, smoothstep, handsCenter,
         makeGlow, disposeDeep } from '../_kit.js';
export { clamp, smoothstep as smooth };
export const mix = (a,b,k) => a+(b-a)*k;
export const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
export const mid = (a,b) => ({x:(a.x+b.x)/2, y:(a.y+b.y)/2});
export const follow = (p,q,dt,speed=24) => {
  const k = 1-Math.exp(-dt*speed);
  p.x=mix(p.x,q.x,k); p.y=mix(p.y,q.y,k);
  return p;
};
export function handOf(hands,side) {
  return hands.find(h=>h.side===side) || (hands.length===1 ? hands[0] : null);
}
export function seed(n) {
  return () => ((n = (Math.imul(1664525,n) + 1013904223) >>> 0) / 4294967296);
}

// 여러 겹의 구름과 매끄러운 난류를 한 번만 굽는다. 매 화소에서 반복 계산할 필요가 없다.
let field;
export function preload() {
  if(field) return;
  const S=512, data=new Uint8Array(S*S*4), rnd=seed(811);
  const sum=new Float32Array(S*S);
  for(let layer=0; layer<7; layer++) {
    const n=8<<layer, v=Float32Array.from({length:n*n},()=>rnd()-.5);
    for(let y=0;y<S;y++) {
      const b=y*n/S, i=Math.floor(b)*n, j=(i+n)%(n*n), fy=smoothstep(0,1,b%1);
      for(let x=0;x<S;x++) {
        const a=x*n/S, l=Math.floor(a), r=(l+1)%n, fx=smoothstep(0,1,a%1);
        const f=mix(mix(v[i+l],v[i+r],fx),mix(v[j+l],v[j+r],fx),fy);
        const k=y*S+x;
        sum[k]+=f*.68**layer;
        if(layer===2) data[k*4+1]=(f+.5)*255;
        if(layer===6) {
          data[k*4]=clamp(.5+.54*sum[k])*255;
          data[k*4+2]=clamp(.5+.54*sum[(x*S+y)])*255;
          data[k*4+3]=rnd()*255;
        }
      }
    }
  }
  field=new THREE.DataTexture(data,S,S);
  field.wrapS=field.wrapT=THREE.RepeatWrapping;
  field.minFilter=THREE.LinearMipmapLinearFilter; field.magFilter=THREE.LinearFilter;
  field.generateMipmaps=true; field.needsUpdate=true;
}

// 정지 그림 재료도 별도 파일 없이 시작할 때 한 번만 만든다.
export function paint(w,h,fn) {
  const c=document.createElement('canvas');
  c.width=w; c.height=h;
  fn(c.getContext('2d'),w,h);
  const tx=new THREE.CanvasTexture(c);
  tx.colorSpace=THREE.SRGBColorSpace;
  return tx;
}

const library=/* glsl */ `
${CAMERA_GLSL}
varying vec2 vUv;
uniform sampler2D field;
uniform float T,A,H,Q,G,F;
uniform vec2 C,M;
uniform vec4 U,V,W;
const float PI=3.14159265, TAU=6.2831853;
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float beam(float x,float w){return 1./(1.+sq(x/w));}
float band(float x,float w){return 1.-smoothstep(0.,w,abs(x));}
float hash(vec2 p){
  vec3 p3=fract(p.xyx*vec3(.1031,.103,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
mat2 rot(float a){float c=cos(a),s=sin(a); return mat2(c,s,-s,c);}
vec2 polar(float a){return vec2(cos(a),sin(a));}
float mist(vec2 p){return texture2D(field,p*.125).r;}
float noise2(vec2 p){return texture2D(field,p*.03125).g;}
vec2 flow(vec2 p){return texture2D(field,p*.125).rb-.5;}
float stroke(vec2 p,vec2 a,vec2 b){
  vec2 d=b-a; return length(p-a-d*sat(dot(p-a,d)/max(.000001,dot(d,d))));
}
vec2 pos(){return vec2(vUv.x*A,1.-vUv.y);}
vec2 uvAt(vec2 p){return vec2(p.x/A,1.-p.y);}
vec3 room(vec2 p){return cameraAt(clamp(uvAt(p),.001,.999));}
vec3 grade(vec2 p, vec3 tint, float depth) {
  vec3 c=room(p);
  float m=smoothstep(.25,.75,maskAt(uvAt(p)));
  float l=dot(c,vec3(.24,.62,.14));
  return mix(c,(c*.55+l*tint*.65)*(.32+.55*m),depth);
}
// 길게 흐르는 유선. 극좌표 이음매에서는 정수 개의 칸이 맞닿는다.
float trails(vec2 p,float count,float speed,float span,float phase) {
  float a=atan(p.y,p.x)/TAU+.5, r=length(p);
  vec2 q=vec2(a*count,log(.003+r)*1.3-T*speed+phase);
  q.y+=hash(vec2(floor(q.x),phase))*7.;
  float k=hash(floor(q));
  return band(fract(q.x)-.5,.028+k*.055)*band(fract(q.y)-.5,span*(.4+k))*
         smoothstep(.45,.95,k)*smoothstep(.08,.24,r);
}
`;

function charging(env) {
  const sprites=[];
  return {
    draw(p,f) {
      for(const s of sprites) s.visible=false;
      f.hands.forEach((h,i)=>{
        if(!sprites[i]) {
          const tint=env.tech.id==='purple' ? ['#228fff','#ff2031'][i] : env.accent;
          const s=makeGlow(tint);
          env.scenes.front.add(s);
          sprites[i]=s;
        }
        const s=sprites[i], at=['purple','void'].includes(env.tech.id)?h.tip.index:h.palm;
        s.visible=true;
        s.position.copy(env.toWorld(at.x,at.y));
        const d=(.12+.38*p)*f.size.h;
        s.scale.set(d,d,1);
        s.material.opacity=p*(.6+.16*Math.sin(f.t*13));
      });
    },
    clear(){ for(const s of sprites)disposeDeep(s); sprites.length=0; }
  };
}

// G  영역이 열린 정도 / 공격이 남은 정도, F  발사 후 초(-1은 준비 중).
// C  시작점, M  손 위치. U,V,W는 각 술식이 정한다.
export function scene(env,spec) {
  const domain=env.tech.kind==='domain', charge=charging(env);
  const {audio,post,person}=env, meshes=[];
  const u={...cameraUniforms(env.stage)};
  const z={env,audio,post,person,t:0,fly:-1,gate:0,dt:0,
    C:new THREE.Vector2(),M:new THREE.Vector2(),U:new THREE.Vector4(0,0,0,0),
    V:new THREE.Vector4(0,0,0,0),W:new THREE.Vector4(0,0,0,0),
    fire(){
      if(z.fly>=0)return;
      z.fly=0;
      env.launch();
      spec.fire?.(z);
    },
    passed(at){return z.t>=at && z.t-z.dt<at;},
    beat(at,period){return z.t>=at && Math.floor((z.t-at)/period)!==Math.floor((z.t-z.dt-at)/period);},
  };
  let off=-1,stopAt=0,masked=false;
  function cutout(){
    masked=true;
    person.set({mode:'cutout',brightness:1,contrast:1,saturation:1,rim:0,rimColor:spec.rim||env.accent,tint:spec.rim||env.accent,tintAmount:0});
    person.to({rim:.27,tintAmount:.18,brightness:.9,...spec.light},.8);
  }
  function uniforms(f){
    z.frame=f; z.h=f.size.h; z.w=f.size.w; z.a=z.w/z.h;
    const c=handsCenter(f.hands,f.size);
    if(!z.t || f.hands.length)z.M.set(c.x/z.h,c.y/z.h);
    if(!z.t)z.C.copy(z.M);
    const values={A:z.a,H:z.h,Q:env.stage.quality==='high'?2:env.stage.quality==='low'?0:1,
      T:z.t,F:z.fly,G:z.gate};
    for(const k in values)u[k].value=values[k];
  }
  function add(fs,front){
    const mat=new THREE.ShaderMaterial({uniforms:u,vertexShader:'',fragmentShader:library+fs,
      transparent:front,depthTest:false,depthWrite:false});
    const o=screenQuad(mat);
    (front ? env.scenes.front : env.scenes.back).add(o); meshes.push(o);
  }
  return {
    voice:'auto',
    charge:charge.draw,
    start(f) {
      charge.clear(); preload();
      for(const k of ['A','H','Q','T','F','G','C','M','U','V','W'])u[k]={value:z[k]};
      u.field={value:field};
      for(const [k,v] of Object.entries(spec.textures||{}))u[k]={value:v};
      uniforms(f);
      if(domain && person.hasMask)cutout();
      else person.set({mode:'hidden'});
      post.set({bloom:.85,threshold:.6,vignette:.42,zoom:1,aberration:0,noise:0,
        tintAmount:0,exposure:1,contrast:1,saturation:1});
      post.to({vignette:.55,bloom:.9,...spec.look},.65);
      spec.start?.(z);
      add(domain ? domainShader(spec) : attackShader(spec),false);
      if(spec.front)add(spec.front,true);
      u.F.value=z.fly;
    },
    update(dt,f) {
      z.dt=dt; z.t+=dt;
      if(z.fly>=0)z.fly+=dt;
      z.gate=domain?smoothstep(0,spec.open||.88,z.t):1;
      if(off>=0) z.gate*=1-smoothstep(off,stopAt,z.t);
      uniforms(f);
      if(domain && !masked && person.hasMask && off<0)cutout();
      if(off<0)spec.update?.(z);
      if(!domain && z.fly>=0) {
        const end=spec.end||1.35;
        z.gate*=1-smoothstep(end-(spec.fade||.5),end,z.fly);
        if(z.fly>=end)return 'done';
      }
      u.F.value=z.fly; u.G.value=z.gate;
    },
    release() {
      const d=domain ? .94 : .48;
      off=z.t; stopAt=off+d;
      audio.stopAll(d*.72); post.reset(d);
      if(domain) {
        person.to({rim:0,brightness:1,tintAmount:0,saturation:1},d);
        spec.release?.(z);
      }
      return d;
    },
    dispose(){
      charge.clear();
      for(const o of meshes)disposeDeep(o);
      spec.dispose?.(z);
    }
  };
}
function domainShader(s){
  return s.back+`
void main(){
  vec2 p=pos();
  float x=${s.wipe||'length(p-C)/length(vec2(max(C.x,A-C.x),max(C.y,1.-C.y)))'};
  float d=G*1.32-.16-x+.19*(mist(p*3.+T*.22)-.5);
  vec3 c=world(p);
  if(uHasMask<.5)c=mix(c,cameraAt(vUv),.63*band((p.x-A*.5)/A,.36));
  if(d<.12)c=mix(cameraAt(vUv),c,smoothstep(-.055,.05,d));
  c+=vec3(${s.edge})*(beam(d,.007)*1.3+beam(d,.052)*.25);
  gl_FragColor=vec4(c,1.);
}`;
}
function attackShader(s) {
  return s.back+`
void main(){
  vec2 p=pos();
  vec3 c=world(p);
  gl_FragColor=vec4(mix(cameraAt(vUv),c,G*smoothstep(0.,.18,T)),1.);
}`;
}
