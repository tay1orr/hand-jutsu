# 이펙트 모듈 약속(엔진 ↔ 술식 이펙트)

술식 하나 = 폴더 하나: `js/effects/<id>/index.js` (그림 · 글꼴 같은 재료는 `js/effects/<id>/assets/`).
여러 술식이 함께 쓰는 도구 · 재료는 `js/effects/_shared/` 에 둔다. `_kit.js` 는 쓰면 편한 작은 도구 모음(안 써도 됨).

id: `void`(무량공처) · `shrine`(복마어주자) · `garden`(감합암예정) · `perfection`(자폐원돈과) · `love`(진안상애) ·
`purple`(허식 자) · `fuga`(푸가) · `rasengan`(라센간) · `chidori`(치도리) · `clone`(그림자 분신술) · `fireball`(화둔 호화구술) · `swell`(너울파 — 우리 앱에서 새로 만든 기술)

## 모듈 꼴

```js
// 선택: 처음 한 번(시작 단추를 누를 때) 무거운 재료를 미리 불러 둔다.
export async function preload(env) {}

// 필수: 술식이 쓰일 때마다 새로 부른다(인을 맺기 시작할 때). 가볍게 — 무거운 것은 preload 에서.
export default function create(env) {
  return {
    voice: 'auto',          // 'auto' = 발동하는 순간 엔진이 외침 음성 + 자막을 띄움 · 'manual' = env.voice.play() 를 이펙트가 직접
    charge(p, frame) {},    // 인을 맺는 중(발동 전). p = 0~1. 인을 풀면 바로 dispose() 가 불린다.
    start(frame) {},        // 발동
    update(dt, frame) {},   // 매 장면. 'done' 을 돌려주면 끝(공격 술식). 영역은 돌려주지 않는다.
    release() { return 0.8 },  // 풀기 시작(영역: 3.9초가 지나면 저절로 · 주먹 · Esc) — 끝맺는 연출을 시작하고 걸리는 초를 돌려준다
    dispose() {},           // 이 이펙트가 만든 것을 모두 치움(물체 · 단계 · 소리 · DOM)
  };
}
```

흐름: `create` → `charge` 여러 번 → `start` → `update` 여러 번 → (영역) `release` → `update` 몇 번 → `dispose`.
공격 술식은 `update` 가 `'done'` 을 돌려주면 바로 `dispose`. 엔진은 영역 3.9초(펼쳐지는 0.9초 + 3초) · 공격 16초에서 끊는다.
이펙트에서 오류가 나면 엔진은 그 이펙트를 치우고 다음으로 넘어간다(화면이 멈추지 않게).

## frame (매 장면 엔진이 주는 것)

- `frame.t` 엔진 시각(초) · `frame.dt` 이번 장면 길이(초) — **시간은 이것만 쓴다**(setTimeout · performance.now 금지: 프레임 찍기에서 시계를 멈추고 한 장면씩 넘기기 때문).
- `frame.size` `{w, h}` 화면 크기(px)
- `frame.hands` 보이는 손(0 ~ 2개, 화면 왼쪽 손부터). 좌표는 모두 **화면 px**(왼쪽 위 0,0 · 카메라는 거울로 보임).
  - `p[21]` 관절(부드럽게 한 것, 그리기용) · `raw[21]` 관절(그대로) · `palm` 손바닥 가운데 · `wrist` · `tip.{thumb,index,middle,ring,pinky}`
  - `hsS` 손 크기(px, 손목~중지 뿌리) — 손이 카메라에 가까워지면 커진다(앞으로 미는 동작을 이것으로 잴 수 있음)
  - `ext.{thumb,index,middle,ring,pinky}` 손가락이 펴진 정도 0~1 · `fist` 주먹 0~1 · `flat` 네 손가락이 다 펴짐 0~1 · `curl`
  - `pinch` 엄지 · 검지 끝이 맞닿음 0~1 · `pinchPoint` 그 자리 · `imTouch` 검지 · 중지 끝이 맞닿음
  - `dir.{index,middle,ring,pinky}` 손가락 방향(화면 단위 벡터) · `side` 'Left' · 'Right'(사람 기준)
- `frame.face` 얼굴이 보이면 `{ mouth: {x,y}, nose }`(화면 px) · 없으면 null
- `frame.sign` 인 판정 상태(`id` · `progress` · `scores`)

## env (도구 묶음)

- `env.THREE` three.js · `env.renderer` · `env.stage`(엔진 무대 — 직접 만질 일은 드묾)
- `env.scenes.back` 사람 뒤 무대 · `env.scenes.front` 사람 앞 무대 — 둘 다 `env.cameras.persp`(원근)로 그린다.
  z = 0 평면의 한 점은 화면 px 와 1:1 로 맞는다: `env.toWorld(px, py, z)` 가 화면 px → 무대 좌표(z 를 주면 그 깊이에서도 같은 화면 자리).
- `env.scenes.top` 맨 위 무대(정사영 · 화면 px 좌표, 가운데가 0,0 · 위가 +y): `env.toTop(px, py)`
- `env.person` 카메라 영상(사람) 층
  - `set({...})` · `to({...}, 초, 'inOut'|'in'|'out'|'linear')` · `reset(초)` · `hasMask`
  - `mode: 'camera'`(카메라 전체 · 기본) · `'cutout'`(사람만 — 사람 뒤는 back 무대가 보임) · `'hidden'`
  - `opacity · saturation · brightness · contrast · tint('#hex') · tintAmount · rim(0~) · rimColor · maskLo · maskHi`
- `env.post` 화면 전체 후처리
  - `set({...})` · `to({...}, 초, ease)` · `reset(초)` · `flash(색, 세기, 초)` · `shake(px, 초, 빠르기)`
  - 값: `bloom`(빛 번짐 세기) · `threshold` · `aberration`(색 번짐) · `saturation` · `contrast` · `exposure` · `tint` · `tintAmount` · `invert` · `zoom` · `rotate` · `vignette` · `noise`
  - `addPass(pass)`(pmndrs `postprocessing` 단계 — 빛 번짐 앞에 들어감) · `removePass(pass)` · `composer`
- `env.audio` 소리(이 술식 것만 묶임 — 끝나면 엔진이 긴 소리를 멈춤)
  - 코드로 만드는 효과음: `riser · boom · whoosh · shimmer · drone · crackle · chirp · slash · fire · swirl · poof · heartbeat · tick · gong · glass`(인자는 `js/audio.js`)
  - 직접 짜기: `env.audio.ctx`(AudioContext) · `env.audio.out(send, pan)`(이어 붙일 자리) · `env.audio.track(nodes, gainNode)`(끝날 때 멈춤)
- `env.voice.has()` · `env.voice.play({gain, when})` → 외침 길이(초). 자막도 함께 뜬다. 음성 파일이 없으면 0(효과음만으로도 완성돼 있어야 함).
  - 모으기 · 나가기 두 단계로 쓰는 술식: `env.voice.has('charge')` · `env.voice.play({part: 'charge'})` 로 모으는 음성을 틀고, 손을 떠날 때 `env.voice.play()`. 본보기 `swell/index.js`.
- `env.launch()` 손을 떠나는 순간(그림이 나가는 것으로 바뀌고, 화면의 「앞으로 쭉 내밀어요!」 같은 할 동작 안내가 걷힘). `_shared/stage.js` 의 `s.fire()` 가 대신 부르므로, 그것을 안 쓰는 이펙트만 직접 부른다.
- `env.ui.layer` 화면 위 DOM 층(글자 연출을 DOM 으로 할 때) · `env.ui.subtitle(큰 글, 작은 글, 초)`
- `env.loadTexture('assets/x.png')` 이 이펙트 폴더 기준 그림 · `env.rand()` 씨앗 있는 난수 · `env.quality` 'high' · 'medium' · 'low'
- `env.accent` 이 술식 색 · `env.tech` 술식 정보(이름 · 한자 · 안내 글 — `js/techniques.js`)

엔진이 끝에 한 번 더 치우는 것: 이펙트가 무대에 올린 물체 · `addPass` 로 넣은 단계 · `env.audio` 소리 · `env.ui.layer` 안 DOM · 후처리와 사람 층 값.

## 시험

```
node tools/serve.mjs 8642                 # http://127.0.0.1:8642/?test  (카메라 없이 그린 방 · 가상 손)
node tools/shots.mjs 내보낼폴더 void purple  # 인 맺기 → 발동 → 시각마다 찍기 → (영역) 풀기
node --test "tests/*.test.mjs"            # 인 판정 · 안내 그림 시험
```

시험 화면 키: `1`~`9` · `0` · `-` 바로 발동 · `Shift`+같은 키 = 그 인의 가상 손 · `Shift+R` 두 주먹(풀기) · `Shift+N` 손 없음 · `Esc` 풀기 · `D` 손 점 · `G` 안내.
자동 조종: `window.__jutsu` — `start()` · `trigger(id)` · `release()` · `freeze()` · `step(ms, n)` · `scene(이름, {dx, dy, size})` · `hands(손 목록)` · `state()`.
가상 손 장면 이름은 `js/handmodel.js` 의 `SIGN_SCENES`(술식 id 와 같음 + `fireballRing` · `release` · `idle…`).
