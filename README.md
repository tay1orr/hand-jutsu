# 손끝 술식

**바로 하기: https://tay1orr.github.io/hand-jutsu/**

웹캠 앞에서 손 모양(인)을 맺으면 애니메이션의 술식이 화면 가득 펼쳐지는 수업용 웹앱.
미디어파이프가 손 관절 21점을 읽고, 손가락이 펴졌는지 · 두 손이 어떻게 놓였는지로 인을 가려 술식을 발동한다.

- 영상은 이 컴퓨터 안에서만 처리한다(어디에도 보내지 않음).
- 주술회전 영역전개 5개 · 허식 자 · 푸가, 나루토 라센간 · 치도리 · 그림자 분신술 · 화둔 호화구술 — 모두 11개.
- 그림과 효과음은 모두 코드로 만들었다(원작 그림 · 영상 · 음원 없음).
- 외침 음성(성우 목소리)은 저장소에 없다. 교실 컴퓨터에서 화면의 '외침 음성 폴더 고르기'로 한 번 넣으면 그 브라우저에 남는다.

## 쓰는 법

1. 카메라가 있는 컴퓨터에서 크롬이나 엣지로 위 주소를 연다.
2. 필요하면 '외침 음성 폴더 고르기'로 음성 폴더를 넣고, '시작하기'를 누르고 카메라를 허용한다.
3. 첫 화면에서는 손 모양과 기술 시범이 소리와 함께 저절로 돌고 순위가 함께 보인다(브라우저가 소리를 막고 있으면 화면을 한 번 눌러야 난다 — 사이트 설정에서 소리를 '허용'으로 바꿔 두면 열자마자 남). '시작하기'를 누르면 **연습 1분 30초** — 왼쪽에 따라 할 손 모양이 쉬운 것부터 한 장씩 나오고, 화면 위쪽 큰 글이 지금 무엇을 하면 되는지 알려 준다(틀린 손가락은 손 위에 빨갛게). 아래 안내 카드의 다른 손 모양을 해도 된다. 영역은 3초쯤 뒤 저절로 풀리고, 두 주먹(보이는 손 모두 주먹)으로 먼저 풀 수도 있다.
4. 시간이 끝나거나 '도전하기'를 누르면 **기록 도전** — 손 모양 5개가 한 장씩 나오고(쉬운 것 2 · 보통 2 · 어려운 것 1, 사람마다 다름), 맺는 데 걸린 시간만 더한다. 기술이 펼쳐지는 동안은 시계가 멈추고, 한 장에 20초까지다.
5. 별명을 적으면 순위에 올라간다. 기록은 이 브라우저에 남고, 점수 시트가 이어져 있으면 시트로도 보낸다(인터넷이 끊기면 담아 두었다가 다시 보냄).
6. 게이지가 차는 동안 시전자와 똑같이 움직이는 거대한 분신이 뒤에 나타난다. 파일 이름에 술식 이름이나 쓰는 사람 이름을 넣은 그림 폴더를 고르면(P) 그 그림이 대신 나온다.

| 키 | 하는 일 |
|---|---|
| Enter | 첫 화면에서 시작하기 · 연습에서 도전하기 |
| H | 처음 화면으로 |
| 1 ~ 9 · 0 · - · = | 술식 바로 발동(연습에서만 · 인이 잘 안 잡힐 때) · 안내 카드를 눌러도 됨 |
| Esc | 영역 풀기 |
| G | 안내 카드 보이기 · 숨기기(카드에 마우스를 올리면 설명) |
| D | 손 점 켜고 끄기(처음부터 켜져 있음 · 펴진 손가락은 초록 점) |
| Shift + D | 살펴보기용 숫자(손가락 펴진 정도 · 인 점수 · 인식 시간 · 해상도) |
| M · V · P · Q · F | 소리 · 음성 폴더 · 내 그림 폴더 · 화질 · 전체 화면 |

연습 시간과 도전 없이 자유롭게 쓰려면(교실 앞 시연) 주소 뒤에 `?free` 를 붙인다.
처음 켤 때 손 인식을 그래픽 카드와 CPU 가운데 빠른 쪽으로 고르고 기억한다(`?delegate=gpu|cpu` 로 정할 수 있음).
화면이 느리면 그리는 해상도를 저절로 조금씩 낮춘다.

## 로컬에서

```
node tools/serve.mjs          # http://127.0.0.1:8642/   (?test 를 붙이면 카메라 없이 그린 방과 가상 손)
node --test "tests/*.test.mjs"   # 인 판정 · 안내 그림 · 도전 규칙 · 순위 시험
node tools/flow.mjs 폴더      # 첫 화면 → 연습 → 도전 → 결과 → 순위를 단추로 돌려 보고 장면 찍기
node tools/shots.mjs 폴더     # 술식마다 프레임 찍기
node tools/hands/real/1_film.mjs 0.2   # 손 모형으로 인을 맺는 장면을 찍어 진짜 손 인식기로 시험(1 · 2 · 3 차례로)
node tools/voice_test.mjs 음성폴더   # 음성 폴더 넣기 시험
node tools/perf.mjs high      # 초당 프레임 재기
```

## 짜임

- `js/flow.js` 화면 흐름(첫 화면 · 연습 · 도전 · 결과) · `js/challenge.js` 도전 규칙(나오는 기술 · 연습 시간 · 한 장의 시간은 여기서) · `js/records.js` 순위와 점수 시트 보내기
- `js/democam.js` 첫 화면 시범(카메라 대신 그림을 비추고 관절 자리를 넘겨 실제 이펙트를 돌림) — 큰 손 그림은 `node tools/hands/render.mjs img/hands --big`
- `css/flow.css` 그 화면들의 모양 · `vendor/fonts/` 글꼴
- `js/vision.js` · `js/vision.worker.js` 카메라와 손 · 사람 · 얼굴 읽기(그리기와 다른 줄에서)
- `js/tracker.js` 손 이어 따라가기(가려진 손 붙들기) · `js/handmath.js` 손 특징 · `js/signs.js` 인 판정(인을 바꾸려면 여기) · `js/handmodel.js` 가짜 손(시험)
- `img/signs/` 안내 카드의 손 그림 — `tools/hands/poses.js` 에서 자세를 고치고 `node tools/hands/render.mjs` 로 다시 뽑음
- `js/stage.js` 무대(three.js 세 겹 + 후처리) · `js/audio.js` 효과음 · `js/voices.js` 외침 음성 폴더
- `js/effects/swell/video.js` 너울파에 넣어 둔 이펙트 영상(검은 배경)을 손 자리에 트는 길 — 영상은 저장소에 없고 쓰는 컴퓨터에만 담김
- `js/coach.js` 지금 무엇을 하면 되는지(술식마다 무엇이 맞아야 하는지를 `signs.js` 와 같은 규칙으로 적어 둠 — `signs.js` 의 규칙을 고치면 여기도 함께) · 글을 고르는 차례는 `js/flow.js` 의 `direct`
- `js/ambient/sparks.js` 손에 반응하는 빛 입자(약속은 그 안의 README) · `js/aura.js` 거대한 분신
- `js/outline.js` 사람 윤곽 읽기(손 인식과 다른 작업자 · 윤곽을 뽑은 장면을 함께 돌려줌) · `js/mask.js` 윤곽 다듬기
- `js/techniques.js` 술식 이름 · 안내 글(`how` 화면에 크게 뜨는 한 줄 · `then` 기술이 나간 뒤 할 동작) · `js/effects/<id>/` 술식 이펙트(약속은 `js/effects/README.md`)

## 쓴 것과 이용 조건

- [three.js](https://threejs.org) r187(MIT) · [postprocessing](https://github.com/pmndrs/postprocessing) 6.39.6(Zlib) · [MediaPipe Tasks Vision](https://developers.google.com/edge/mediapipe) 1.4.0(Apache-2.0)과 손 · 사람 · 얼굴 모델(Google)
- 글꼴 [Black Han Sans](https://github.com/zesstype/Black-Han-Sans) · [Pretendard](https://github.com/orioncactus/pretendard)(모두 OFL 1.1 · `vendor/fonts/` 에 원문)
- 안내 카드의 손 그림은 [WebXR Input Profiles](https://github.com/immersive-web/webxr-input-profiles) generic-hand 손 모형(MIT)으로 그림(`tools/hands/`)
- 술식 이름과 설정은 만화 · 애니메이션 주술회전(아쿠타미 게게)과 나루토(키시모토 마사시)의 것이고, 이 앱은 학교 수업을 위해 만든 비영리 팬 작업이다.
