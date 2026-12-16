// 치도리 · 번개의 중심과 가지를 한 번에 그린다. 각 줄기 끝으로 갈수록 가늘어진다.
import * as THREE from 'three';
import { scene, seed, follow, handOf, dist, smooth, clamp, preload } from '../_shared/stage.js';
import { disposeDeep } from '../_kit.js';
export {preload};

function discharge(s) {
  const positions=new Float32Array(5200*3),edges=new Float32Array(5200);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('edge',new THREE.BufferAttribute(edges,1).setUsage(THREE.DynamicDrawUsage));
  const uniforms={aspect:{value:s.a},power:{value:0}};
  const mat=new THREE.ShaderMaterial({
    uniforms,side:THREE.DoubleSide,forceSinglePass:true,depthTest:false,depthWrite:false,transparent:true,blending:THREE.AdditiveBlending,
    vertexShader:`attribute float edge;uniform float aspect;varying float side;
      void main(){side=edge;gl_Position=vec4(position.x*2./aspect-1.,1.-2.*position.y,0.,1.);}`,
    fragmentShader:`varying float side;uniform float power;void main(){
      float d=abs(side);
      vec3 c=vec3(.09,.35,1.)*pow(1.-d,3.)*.91;
      c+=vec3(.43,1.,1.64)*(1.-smoothstep(.08,.196,d));
      c+=vec3(1.)*(1.-smoothstep(.031,.11,d));
      gl_FragColor=vec4(c,power);
    }`
  });
  const mesh=new THREE.Mesh(geo,mat);
  mesh.frustumCulled=false; s.env.scenes.front.add(mesh);
  let k,random;
  function vertex(x,y,d) {
    positions[k*3]=x;positions[k*3+1]=y;edges[k++]=d;
  }
  function bolt(x,y,angle,len,width,n,branch){
    const dx=Math.cos(angle),dy=Math.sin(angle);
    let x1=x,y1=y,w1=width;
    let offset=0;
    for(let i=1;i<=n;i++){
      const t=i/n;
      offset=offset*.61+(random()-.5)*len*.155;
      const ahead=len*(t+(random()-.5)*.74/n);
      const x2=x+dx*ahead-dy*offset, y2=y+dy*ahead+dx*offset;
      const w2=width*(1-t*.96)*(.79+random()*.33);
      vertex(x1-dy*w1,y1+dx*w1,1);vertex(x1+dy*w1,y1-dx*w1,-1);vertex(x2-dy*w2,y2+dx*w2,1);
      vertex(x2-dy*w2,y2+dx*w2,1);vertex(x1+dy*w1,y1-dx*w1,-1);vertex(x2+dy*w2,y2-dx*w2,-1);
      if(branch && (i===6||i===14))bolt(x2,y2,angle+(i===6?1:-1)*(.53+random()),len*.33,w1*.54,11,false);
      x1=x2;y1=y2;w1=w2;
    }
  }
  return {
    update(s){
      k=0;
      const {U,t,fly}=s, power=U.z;
      const count=s.env.stage.quality==='high'?8:s.env.stage.quality==='medium'?6:4;
      for(let i=0;i<count;i++){
        random=seed(11271*i+Math.floor(t*13+i*.38)*941);
        const a=(i+random()*.8)*Math.PI*2/count+t*.6;
        bolt(U.x,U.y,a,(.22+random()*.43+Math.max(0,fly))*power,.018+random()*.014,23,true);
      }
      geo.setDrawRange(0,k);
      geo.attributes.position.needsUpdate=geo.attributes.edge.needsUpdate=true;
      uniforms.aspect.value=s.a;
      uniforms.power.value=power*(.91+.09*Math.sin(27*t))*(1-smooth(.29,.65,fly));
    },
    dispose(){disposeDeep(mesh);}
  };
}
const back=/* glsl */ `
vec3 world(vec2 p) {
  float f=max(F,0.), rPower=U.z;
  vec2 q=p-U.xy;
  float rush=smoothstep(.0,.39,f);
  float r=length(q);
  vec3 c=grade(p+q*beam(r-.8*f,.039)*rush*.48,vec3(.2,.49,1.),.98)*(.87-.46*rPower);
  vec3 cyan=vec3(.014,.55,1.63);
  vec2 v=rot(U.w)*q;
  float size=(.04+.085*rPower)*(.94+.08*sin(T*42.));
  float n=mist(v*13.-T*2.);
  float core=length(v*vec2(.86,1.2))+.066*(n-.5);
  float h=beam(core,size*.74);
  float hot=beam(core,size*.33);
  c+=cyan*(h*1.38+.15*beam(r,.34))+vec3(1.25,1.6,2.)*hot*1.4;
  c+=vec3(.48,1.,1.65)*beam(v.y,.0025)*beam(v.x,.29)*rPower;
  c+=cyan*beam(q.x+.26*q.y,.0019)*beam(q.y,.25)*rPower;
  c+=cyan*trails(q,59.,2.8,.14,3.)*rPower*.54;
  if(F>=0.) {
    vec2 l=p-V.xy;
    float y=l.y+.24*l.x;
    float light=beam(y,.022+.12*rush)*2.+beam(y,.004)*3.;
    float flash=1.-smoothstep(.27,.64,f);
    c+=mix(cyan,vec3(1.2),beam(y,.034))*light*flash*sat(f*12.);
    c+=vec3(.67,1.15,1.77)*beam(length(l)-f*1.72,.01)*flash;
    c=mix(c,vec3(.002,.009,.04)+cyan*.22*beam(y,.009),smoothstep(.37,.63,f));
  }
  return c;
}`;
export default function create(env) {
  let side,base,crackle,chirp,mesh,lift=false,drive=0,auto,anchor;
  return scene(env,{back,end:1.19,fade:.46,look:{bloom:.77,threshold:.48,aberration:.21},
    start(s){
      const h=s.frame.hands.slice().sort((a,b)=>a.fist-b.fist)[0];
      side=h?.side; auto=!h;
      base=h?h.hsS/s.h:.17;
      anchor=h?{...h.palm}:{x:s.w*.62,y:s.h*.57};
      s.U.set(anchor.x/s.h,anchor.y/s.h,.3,-.48);
      mesh=discharge(s);
      crackle=s.audio.crackle({gain:.28,rate:57});chirp=s.audio.chirp({gain:.19});
      s.audio.slash({gain:.32,pan:.47});
    },
    update(s){
      const {U,t,frame,dt}=s;
      if(s.fly<0){
        const h=handOf(frame.hands,side),grip=frame.hands.find(g=>g!==h);
        if(h) {
          const spread=!grip || grip.fist<.41 || dist(grip.palm,h.wrist)>h.hsS*1.57;
          if(spread && t>.09)lift=true;
          const thrust=h.hsS/s.h>base*1.17 || (dist(h.palm,anchor)>s.h*base*.94 && h.ext.index>.61);
          if(lift && thrust)drive+=dt;
          else drive=Math.max(0,drive-dt);
          const p=h.palm;
          follow(U,{x:p.x/s.h,y:p.y/s.h},dt,33);
          U.w=-.41+clamp(h.dir.middle.y,-1,1)*.16;
        }
        U.z=.34+.66*smooth(.03,.91,t);
        if(s.passed(.69))s.audio.boom({pitch:1.6,gain:.37});
        if((t>.48&&drive>.064)||t>(auto?1.93:3.91))s.fire();
      } else {
        U.x=s.V.x+(s.a*.5-s.V.x)*smooth(0,.39,s.fly);
        U.y=s.V.y-.07*smooth(0,.39,s.fly);
      }
      mesh.update(s);
    },
    fire(s){
      s.V.copy(s.U);
      chirp.stop(.14);crackle.stop(.24);
      s.audio.slash({gain:.6,pan:-.42});s.audio.boom({gain:.81,pitch:1.27});
      s.audio.glass({gain:.27,pan:.52});s.post.shake(15,.32);
    },
    dispose(){mesh?.dispose();}
  });
}
