// 너울파 · 손바닥 사이로 모이는 물마루 세 겹과 물속에서 올려다보는 교실.
import createVideo from './video.js';
import { scene, preload as prepareStage, seed, follow, clamp, smooth } from '../_shared/stage.js';

// 물비늘, 포말의 얇은 막, 흩날린 물방울을 한 장에 굽는다. 발동마다 새로 만들지 않는다.
let water;
export function preload(env) {
  prepareStage();
  if (water) return;
  const { THREE } = env;
  const size = 512, data = new Uint8Array(size * size * 4), random = seed(315);
  for (const n of [8, 26]) {
    const sites = Float32Array.from({ length: n*n*3 }, random);
    for (let y = 0, k = 0; y < size; y++) {
      const v = y*n/size, iy = Math.floor(v);
      for (let x = 0; x < size; x++, k += 4) {
        const u = x*n/size, ix = Math.floor(u);
        let near = 9, next = 9, weight = 0;
        for (let j = iy-1; j <= iy+1; j++) {
          const row = ((j+n)%n)*n;
          for (let i = ix-1; i <= ix+1; i++) {
            const p = (row+(i+n)%n)*3;
            const dx = i+.09+.82*sites[p]-u, dy = j+.09+.82*sites[p+1]-v;
            const d = dx*dx+dy*dy;
            if (d < near) {
              next = near; near = d; weight = sites[p+2];
            } else if (d < next) next = d;
          }
        }
        const r = Math.sqrt(near), d = Math.sqrt(next)-r;
        if (n === 8) {
          data[k] = 255 * (.74/(1+390*d*d) + .26/(1+22*d*d));
        } else {
          data[k+1] = 255 * (1-smooth(.02,.24,d)) * (.6+.4*weight);
          data[k+2] = 255 * (1-smooth(.015,.06+weight*weight*.115,r)) * weight;
          data[k+3] = 255 * (1-smooth(0,.45,r)) * weight;
        }
      }
    }
  }
  water = new THREE.DataTexture(data, size, size);
  water.wrapS = water.wrapT = THREE.RepeatWrapping;
  water.minFilter = THREE.LinearMipmapLinearFilter;
  water.magFilter = THREE.LinearFilter;
  water.generateMipmaps = true;
  water.needsUpdate = true;
}

// U.xy 손바닥 사이, U.z 모인 힘, U.w 내민 정도. V.xy 수면 크기,
// V.z 발사 뒤 잦아드는 시계, V.w 물에 잠긴 정도. Q는 공용 무대가 화질 변경마다 갱신한다.
const back = /* glsl */ `
uniform sampler2D water;
const vec3 jade = vec3(.114,.745,.479); // #5fe0b8 (선형 색)
const vec3 deep = vec3(.002,.055,.061);
const vec3 pearl = vec3(.88,1.,.934);

// 사방에서 안으로 좁아지는 긴 물결. 손에 가까울수록 간격과 속도가 함께 줄어든다.
vec3 gather(vec2 p, vec2 q, float f) {
  vec2 wind = flow(q*2.8+vec2(.19*T,-.27*T));
  vec2 a = vec2(q.x*.64,q.y+.045*sin(q.x*7.+T*1.7));
  float r = length(a);
  float pull = 1.-smoothstep(.0,.43,f);
  float along = sqrt(r+.02)*4.55+1.37*T;
  float curl = .23*sin(q.x*5.6+q.y*3.7+T*1.5)+.32*wind.x;
  float roll = along+curl;
  float d = fract(roll)-.5;
  float light = mist(vec2(q.x*3.1+T*.4,roll*1.45-T*.66)+wind);
  float sheet = smoothstep(-.48,-.1,d)*(1.-smoothstep(-.03,.07,d));
  float strands = .73*beam(d+.036,.10)+.46*beam(d+.18*light,.032)+.54*sheet;
  float wake = smoothstep(.045,.30,r) * (.18+1.65*light*light) * pull;
  float sheen = wake*(.56+.44*sin(q.x*6.-q.y*4.+T*1.7));
  float ridge = beam(d+wind.y*.065,.024)*smoothstep(.35,.77,light);
  vec2 offset = (a/(.12+r)+wind)*(.016*strands+.015*ridge)*wake;
  offset += smoothstep(.17,.65,f)*(.043*wind+.021*sin(q.yx*16.-f*8.));
  vec3 c = room(p+offset);
  float lit = band(q.y,.35)*band(q.x,.66);
  c *= mix(vec3(.27,.40,.37),vec3(.68,.82,.72),lit);
  c += jade*(.052*lit+.037*sheen+strands*sheen*.44);
  c += pearl*ridge*sheen*.83;
  if (Q>.5) {
    vec4 lace = texture2D(water,vec2(q.x*.72,roll*.33-T*.11)+.09*wind);
    c += (jade*(lace.r*.49+lace.g*.12)+pearl*lace.b*1.18)*sheen*band(d,.29);
  }
  return c;
}

// 각 마루는 바람을 받는 쪽으로 꼭대기가 먼저 넘어간다. 윗면의 빛은 짧고
// 가파른 앞사면의 포말은 물을 따라 아래로 늘어진다.
vec3 breaker(vec3 c, vec2 p, float j, float base, float amp, float dir, float peak,
             float strength, float f) {
  float y = (p.y-base)/amp;
  if (y < -1.93 || y > 3.3 || abs(p.x)>1.31 || strength<.001) return c;
  float phase = 1.34*T+j*3.77+f*1.6;
  float x = p.x*dir;
  // 파도가 부서지는 부분만 회전시켜 마루 끝이 앞사면으로 말려 들어가게 한다.
  peak += .11*sin(phase*.77);
  vec2 arc = vec2((x-peak-.34)*2.9,y+.38);
  float turn = (1.-smoothstep(.18,1.10,length(arc)))*(1.72+.34*sin(phase));
  arc = rot(-turn)*arc;
  float hy = arc.y-.38;
  float u = arc.x/2.9+peak+.34-.19*smoothstep(-.02,.83,-hy);
  float a = u-peak;
  float crown = beam(a,.179+.14*smoothstep(-.03,.50,-a));
  float slope = .16*sin(5.9*u+phase)+.092*sin(10.6*u-phase*.87)+.054*sin(17.*u+phase);
  float level = .12-crown*1.08+slope*(1.-.78*crown)-.21*beam(u-.63,.23);
  float dist = hy-level;
  if (dist < -.58) return c;
  float width = 1.-smoothstep(.57,1.28,abs(p.x)+.13*sin(y*2.3+j));
  float fill = smoothstep(.18,.67,f);
  float depth = 1.-smoothstep(.25+1.86*fill,3.29,y);
  float mask = strength*width*depth*smoothstep(-.57,-.30,dist);
  vec2 uv = vec2(u*2.15+.17*T+j, hy*.72-.43*T+j*.31);
  vec2 n = flow(uv*2.5);
  vec2 wave = uv+.23*n;
  float chop = mist(wave*8.+T*.29);
  float d = dist+n.x*.23+(chop-.5)*.124;
  float edge = .073+.14*crown+.16*sq(chop);
  float thick = max(d,0.);
  vec4 cells = texture2D(water,wave*vec2(.61,.46));
  float lift = .5+.5*sin(uv.x*2.5+phase);
  float scatter = sat(.69+n.y*.62+lift*.2);
  float top = beam(thick,.43);
  float fold = beam(d-.15*n.y,.12);
  vec3 body = deep+vec3(.003,.043,.039)*scatter;
  body += jade*(.66*sq(top)+.29*top*lift+.16*fold)*scatter;
  body += vec3(.002,.14,.115)*beam(d-.48,.38)*(.7+n.x);
  float thread = cells.r;
  if (Q>.5) {
    vec2 stream = vec2((u-.21*thick)*1.92+phase*.08,dist*.18-T*.21)+.09*n;
    vec4 sheet = texture2D(water,stream);
    thread += sheet.r*.63+sheet.g*.31;
    float hair = beam(d-.32-.14*n.x,.024)+.54*beam(d-.54+.27*n.y,.012);
    body += jade*hair*chop*.72;
  }
  body += jade*thread*(.04+.31*top+.28*fold)*(.47+chop);
  float surf = smoothstep(-.04,.015,d);
  c = mix(c,body,mask*surf*(.69+.14*fill+(.27-.14*fill)*top));
  // 파도가 부서지는 곳에만 하얀 거품과 빛을 등진 물방울을 남긴다.
  float froth = 1.-smoothstep(.0,edge,abs(d-.014));
  float foam = froth*(.28+.88*chop+.64*cells.g);
  foam += beam(d,.024)*(.62+.44*lift);
  if (Q>1.5) {
    vec4 drops = texture2D(water,vec2(x*1.6-T*.32,y*.57+T*.51)+n*.025);
    float spray = band(d+.11,.34+.16*crown)*smoothstep(.26,.75,chop);
    foam += spray*(drops.b*1.8+.42*drops.a);
    foam += cells.g*beam(d-.12,.135)*smoothstep(.41,.82,chop);
  }
  c += mask*(pearl*foam*.94+jade*beam(d,.25)*(.11+.21*crown));
  return c;
}

// 카메라를 덮은 뒤에는 물의 굴절을 먼저 줄이고 교실에 비친 빛을 남긴다.
vec3 below(vec2 p, float f) {
  float calm = V.z;
  float tide = 1.-smoothstep(.02,.83,calm);
  float t = 2.3*f;
  vec2 n = flow(p*3.1+vec2(.27*t,-.51*t));
  vec2 s = vec2(sin(14.*p.y-2.3*t+1.2*n.x),sin(11.*p.x-1.8*t+.95*n.y));
  vec2 offset = (s*vec2(.023,.012)+.033*n)*tide;
  vec3 c = room(p+offset);
  vec2 z = p+offset;
  float y = max(.0,z.y);
  float light = 1.-smoothstep(-.27,1.2,y);
  float depth = 1.-smoothstep(.24,1.,calm);
  float x = (p.x-.44*A)/(.48+p.y*.78);
  float ray = mist(vec2(6.7*x+n.x*.15,.35*y-t*.24));
  float sun = beam(x+.18,.51)*light;
  vec2 sky = vec2(x*.33,y*1.54/(y+.14)-f*.21)+.117*n;
  float net = texture2D(water,sky).r;
  if (Q>.5) {
    net += .47*texture2D(water,sky*1.32+n*.16+vec2(.04*t,0.)).r;
    ray *= .37+mist(vec2(x*22.-t*.19,y*.53));
  }
  vec3 tint = mix(vec3(.026,.21,.228),vec3(.22,.61,.52),light);
  vec3 sea = c*tint+deep*.38+jade*(.025+.13*light);
  sea += mix(jade,pearl,.43*sun)*sq(ray)*light*(.63+.76*sun);
  sea += jade*(.23*sun+.45*net*beam(y,.096));
  c = mix(c, sea,depth);
  c += mix(jade,pearl,light*.73)*net*(.019+.21*sq(light))*(.56+.74*ray);
  return c;
}

vec3 world(vec2 p) {
  float f = max(0.,F), surge = smoothstep(0.,.64,f);
  vec3 under = V.w>0. ? below(p,f) : vec3(0.);
  if (V.w>=1.) return under;
  vec2 center = mix(U.xy,vec2(.5*A,.53),surge);
  vec2 q = p-center;
  vec3 c = gather(p,q,f);
  vec2 w = q/V.xy;
  float power = U.z;
  float first = smoothstep(.19,.95,f);
  float second = smoothstep(.32,1.08,f);
  float last = smoothstep(.52,1.27,f);
  float draw = .18+.82*power;
  if (Q>.5) c = breaker(c,w*vec2(.92,1.),0.,-.39-2.3*first,.62,-1.,-.74,
                         (.39+.48*power)*smoothstep(0.,.46,T),f);
  c = breaker(c,w,1.,.09-2.6*second,.88,1.,-.55,.98*draw,f);
  c = breaker(c,w*vec2(1.06,1.),2.,.67+.24*surge-3.42*last,.71,-1.,-.77,
              smoothstep(.22,.81,power),f);
  return mix(c,under,V.w);
}`;

// 양쪽 물소리가 합쳐졌다가, 마루가 덮일 때 쏴 하고 터지고, 물속에서는 저음만 남는다.
// 재생 위치를 보지 않고 매 프레임의 수면 상태로 대역과 음량을 정한다.
let surfNoise;
function surfSound(audio) {
  const ctx = audio.ctx;
  if (!ctx) return;
  if (!surfNoise) {
    const rnd = seed(1769);
    surfNoise = ctx.createBuffer(2,44100,22050);
    for (let side = 0; side < 2; side++) {
      const ch = surfNoise.getChannelData(side);
      let low = 0;
      for (let i=0; i<ch.length; i++) {
        const white = rnd()*2-1;
        low += (white-low)*.027;
        ch[i] = (.40*white+1.86*low)*Math.min(1,i/96,(ch.length-i)/96);
      }
    }
  }
  const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
  const out = audio.out(.19);
  source.buffer = surfNoise;
  source.loop = true;
  filter.type = 'lowpass';
  filter.Q.value = -.5;
  filter.frequency.value = 170;
  out.gain.value = 0;
  source.connect(filter).connect(out);
  audio.track([source],out);
  source.start();
  return ({t,fly,U,V}) => {
    const f = Math.max(0,fly);
    const foam = smooth(.0,.25,f)*(1-smooth(.75,1.19,f));
    const swell = .5+.5*Math.sin(8.61*t);
    const crest = .79+.21*Math.sin(f*18-2);
    filter.frequency.value = 160+(1-V.w)*(U.z*(560+610*swell)+foam*4150*crest);
    out.gain.value = smooth(0,.28,t)*(.16+.14*U.z+.08*swell+.57*foam*crest)
                     *(1-smooth(.08,.97,V.z));
  };
}

// 안 내밀어도 나가는 시각 · 끝. 모으는 음성이 있으면 그 음성이 끝날 때까지 계속 모을 수 있다(내밀면 그때 바로 나감).
const AUTO = 1.3, TAIL = 2.5;

// 화면에서 좌우 순서가 자주 바뀌는 자세라 두 손의 크기를 작은 쪽부터 짝짓는다.
function sizes(s) {
  const [a,b] = s.frame.hands;
  if (!b || a.covered || b.covered || !(a.hsS>1 && b.hsS>1)) return null;
  return [Math.min(a.hsS,b.hsS)/s.h,Math.max(a.hsS,b.hsS)/s.h];
}

function surface(s) {
  const {U,V,t} = s, f = Math.max(0,s.fly);
  const approach = smooth(0,.67,f);
  U.z = Math.max(smooth(-.05,1.15,t),smooth(0,.33,f));
  const size = .95+.05*Math.sin(t*3.4)+.12*U.w;
  V.x = (.23+.32*U.z)*size+approach*(.34+.32*s.a);
  V.y = (.069+.105*U.z)*size+approach*.36;
  V.z = clamp((f-1.21)/Math.max(.1,s.stop-t+f-1.21));
  V.w = smooth(.88,1.32,f);
}

export default function create(env) {
  const media = env.media(); // 선생님이 넣은 이펙트 영상이 있으면 그것으로
  if (media) return createVideo(env, media);
  if (!water) preload(env);
  let initial, held = 0, sound, auto = AUTO;
  // 모으는 음성은 게이지가 찰 때부터(키보드로 바로 펼치면 발동할 때부터) 한 번만
  let chant = null;
  const speak = (now) => {
    if (chant || !env.voice.has('charge')) return;
    chant = { at: now, d: env.voice.play({ part: 'charge' }) };
  };
  const spec = {
    back, textures: { water }, fade: .65,
    look: { bloom: env.quality==='low' ? .34 : .43, vignette: .52, threshold: .69 },
    start(s) {
      initial = sizes(s);
      s.U.set(s.M.x,s.M.y,0,0);
      s.stop = AUTO+TAIL;
      speak(s.frame.t);
      if (chant) auto = Math.max(.4, chant.at+chant.d-s.frame.t-.08);
      surface(s);
      sound = surfSound(s.audio);
      s.audio.whoosh(.91,{gain:.29,from:120,to:1380,pan:-.55});
      s.audio.whoosh(1.19,{gain:.26,from:165,to:1510,pan:.55});
    },
    update(s) {
      if (s.fly<0) {
        const pair = sizes(s);
        if (pair) {
          initial ??= pair;
          follow(s.U,s.M,s.dt,21);
          const ratio = (pair[0]+pair[1])/(initial[0]+initial[1]);
          // 한 손만 갑자기 크게 잡히거나 한 프레임 흔들린 경우는 넘긴다.
          const both = pair[0]>=initial[0]*1.06 && pair[1]>=initial[1]*1.06;
          held = both && ratio>=1.14-1e-6 ? held+Math.min(s.dt,1/30) : 0;
          s.U.w += (smooth(1.01,1.14,ratio)-s.U.w)*(1-Math.exp(-s.dt*15));
        } else held = 0;
        if (held>=.065 || s.t>=auto-1e-6) s.fire();
      }
      surface(s);
      sound?.(s);
      if (s.fly>=1.25 && s.fly-s.dt<1.25)
        s.audio.shimmer({base:493,gain:.065,send:.53,length:1.24});
      if (s.passed(s.stop-.85)) s.post.to({bloom:.9,threshold:.62,vignette:.42},.82);
    },
    fire(s) {
      // 빨리 밀어도 파도가 덮이는 속도는 같다. 남은 시간은 잔물결에 쓴다.
      s.stop = s.t+TAIL;
      chant = null;
      spec.end = s.stop-s.t;
      env.launch();
      env.voice.play();
      s.audio.boom({pitch:.65,gain:.37,length:1.07});
      s.audio.whoosh(.87,{gain:.41,from:370,to:2750,pan:-.32});
      s.audio.whoosh(.84,{gain:.34,from:1760,to:150,pan:.32,when:.36});
      s.post.shake(5,.46,13);
    }
  };
  const fx = scene(env,spec), { charge, dispose } = fx;
  return Object.assign(fx, {
    voice: 'manual', // 외침은 손을 떠날 때
    charge(p, f) { if (p > .2) speak(f.t); charge?.(p, f); },
    dispose() { if (chant) env.voice.stop(.15); dispose?.call(fx); }, // 맺다가 풀면 외침도 멈춤
  });
}
