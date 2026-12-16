# 첫 화면의 빛(ambient) 약속

기다리는 화면에 흐르다가, 손이 보이면 손으로 모이고, 술식이 펼쳐지면 사라지는 빛. 파일 하나가 시안 하나다.

```js
import * as THREE from 'three';
import { CAMERA_GLSL, cameraUniforms } from '../effects/_kit.js';

export const name = '흐르는 빛';           // 화면에 보일 한글 이름
export default function create(stage) {
  // stage.top   맨 위 무대. 화면 가운데가 (0,0)인 px 좌표(오른쪽 +x, 위 +y). 카메라 그림 위에 겹쳐진다.
  // stage.size  { w, h } 화면 크기(px) · stage.quality 'high' | 'medium' | 'low'
  return {
    update(dt, f) {},   // 장면마다 한 번(dt 초)
    dispose() {},       // 올린 것을 모두 치움
  };
}
```

`f` 에 들어 있는 것
- `mode` `'idle'`(기다림 · 맺는 중) · `'casting'`(술식이 펼쳐짐) · `'releasing'` · `'cooldown'`(막 끝남)
- `hands` 보이는 손 0~2개. 하나마다 `palm {x,y}`(손바닥 가운데) · `p[21] {x,y}`(관절) · `covered`(가려져서 앞 자리를 붙들고 있는 손) · `hsS`(손 크기 px) — 모두 **왼쪽 위가 (0,0)인 화면 px**. `stage.top` 좌표로는 `stage.toTop(x, y)`
- `face` 없으면 null · `face.mouth {x,y}` 화면 px
- `charge` 게이지 0~1 · `color` 맺는 중인 술식의 색('#rrggbb', 맺는 중이 아니면 null)

지킬 것
- 시간은 `dt` 로만(setTimeout · performance.now 금지 — 프레임 찍기에서 시계를 멈추고 한 장면씩 넘김).
- `maskAt(화면uv)` 는 사람 = 1. 빛을 사람 뒤로 지나가게 할 때 쓴다. 손이 없을 때 얼굴을 가리지 않게.
- 손은 1초에 4~25번만 새로 읽힌다. 자리를 부드럽게 따라가게 할 것.
- `mode` 가 `'casting'` 이면 0.5초 안에 사라지고, 사라진 동안은 그리지 않는다(`visible = false`).
