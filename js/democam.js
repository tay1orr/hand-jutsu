// 첫 화면 시범: 카메라 대신 손 모양을 한 학생 그림(img/demo)이나 안내 그림의 손(img/hands)을 비춘다.
// 그림 속 관절 자리(points.json)를 진짜 손처럼 넘겨 주므로 손 모양 읽기 · 게이지 · 이펙트가 실제와 똑같이 돈다
// (영상을 따로 만들지 않아 이펙트를 고치면 시범도 함께 바뀜).
import { accentOf } from './ui.js';

const PEOPLE = new URL('../img/demo/', import.meta.url), HANDS = new URL('../img/hands/', import.meta.url);
const H = 720, MASK = 256;
const IDS = ['void', 'rasengan', 'shrine', 'clone', 'purple', 'garden']; // 보여 주는 차례
const FLOAT = ['garden', 'rasengan', 'perfection']; // 소매가 다 그려져 있어 가운데에 띄울 수 있는 그림(나머지는 화면 아래에서 올라옴)
const CUT = ['rasengan', 'clone']; // 소매가 그림 옆에서 잘려 있어 그쪽을 어둠 속으로 흐리는 그림

const PERSON = 0.88; // 학생의 키(화면 높이에 대해)
const AT = { rasengan: 0.63 }, RIGHT_FREE = 0.45; // 학생의 가로 자리: 캐릭터 그림이 설 오른쪽을 남김(라센간은 캐릭터가 왼쪽에 섬)

// 미리 풀어 둔다(그리는 순간에 풀면 화면이 멈칫함)
async function loadImage(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('그림을 열지 못함: ' + url);
  return createImageBitmap(await r.blob());
}

export class DemoCam {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.height = H;
    this.pic = document.createElement('canvas');
    this.mini = Object.assign(document.createElement('canvas'), { width: MASK, height: MASK });
    this.images = new Map();
    this.n = -1;
    this.id = null;
    this.hands = [];
    this.face = null;
    this.mask = null;
    this.light = 0; // 손이 어둠에서 떠오른 정도 0~1
  }

  async load() {
    const [people, hands] = await Promise.all([PEOPLE, HANDS].map(async (dir) => (await fetch(new URL('points.json', dir))).json()));
    const points = {};
    await Promise.all(
      IDS.map(async (id) => {
        const person = !!people[id]; // 학생 그림이 있으면 학생이, 없으면 손만
        points[id] = { ...(person ? people : hands)[id], person };
        this.images.set(id, await loadImage(new URL(id + '.webp', person ? PEOPLE : HANDS).href));
      }),
    );
    this.points = points;
  }

  /** 화면 비율에 맞춤(그려 둔 것은 다시 그림) */
  fit({ w, h }) {
    const width = Math.round((H * w) / h);
    if (width === this.canvas.width) return;
    this.canvas.width = this.pic.width = width;
    this.pic.height = H;
    this.draw();
  }

  next() {
    this.n = (this.n + 1) % IDS.length;
    this.id = IDS[this.n];
    this.light = 0;
    this.draw();
  }

  hide() {
    this.id = null;
    this.hands = [];
    this.face = null;
  }

  // 카메라 영상과 같은 꼴(거울 안 한 것)로 그린다 — 화면이 뒤집어 보여 주면 안내 카드와 같은 그림이 된다
  draw() {
    const W = this.canvas.width, g = this.canvas.getContext('2d'), id = this.id;
    g.fillStyle = '#050608';
    g.fillRect(0, 0, W, H);
    this.canvas.dirty = true;
    if (!id) return;
    const im = this.images.get(id), { hands, mouth, person, view: [cx, cy, hw, hh] } = this.points[id];
    const iw = person ? (H * PERSON * im.width) / im.height : Math.min(W * 0.94, H * 1.12), ih = (iw * im.height) / im.width;
    const x = W * (person ? 1 - (AT[id] ?? RIGHT_FREE) : 0.485) - iw / 2, y = !person && FLOAT.includes(id) ? (H - ih) * 0.58 : H - ih; // 영상은 좌우가 반대
    const glow = g.createRadialGradient(x + iw / 2, y + ih * 0.45, 0, x + iw / 2, y + ih * 0.45, H * 0.8);
    glow.addColorStop(0, accentOf(id) + '4a');
    glow.addColorStop(1, accentOf(id) + '00');
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);
    // 그림을 뒤집어(카드 그림은 거울에 비친 모습) 제자리에
    const p = this.pic, c = p.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, W, H);
    c.setTransform(-1, 0, 0, 1, x + iw, y);
    c.drawImage(im, 0, 0, iw, ih);
    if (!person && CUT.includes(id)) {
      const fade = c.createLinearGradient(0, 0, iw, 0);
      for (const [at, a] of [[0, 0], [0.14, 1], [0.86, 1], [1, 0]]) fade.addColorStop(at, `rgba(0,0,0,${a})`);
      c.globalCompositeOperation = 'destination-in';
      c.fillStyle = fade;
      c.fillRect(0, 0, iw, ih);
      c.globalCompositeOperation = 'source-over';
    }
    g.drawImage(p, 0, 0);
    // 사람 윤곽 자리에는 손 그림의 윤곽을
    const m = this.mini.getContext('2d', { willReadFrequently: true });
    m.clearRect(0, 0, MASK, MASK);
    m.drawImage(p, 0, 0, MASK, MASK);
    const px = m.getImageData(0, 0, MASK, MASK).data, data = new Uint8Array(MASK * MASK);
    for (let i = 0; i < data.length; i++) data[i] = px[i * 4 + 3];
    this.mask = { data, w: MASK, h: MASK };
    // 관절: 모형 좌표 → 영상 좌표(0~1)
    const k = iw / (2 * hw), at = ([a, b, d]) => ({ x: (x + ((a - cx) / hw + 1) * 0.5 * iw) / W, y: (y + (1 - (b - cy) / hh) * 0.5 * ih) / H, z: (-d * k) / W });
    this.hands = hands.map((h) => ({ side: h.side, score: 0.97, n: h.pts.map(at), w: h.pts.map(([a, b, d]) => ({ x: a * 0.085, y: -b * 0.085, z: -d * 0.085 })) }));
    this.face = mouth ? { mouth: at(mouth) } : null;
  }

  update(dt) {
    this.light = Math.max(0, Math.min(1, this.light + (this.id ? dt / 0.45 : -dt / 0.3)));
  }

  detect() {
    const mask = this.mask;
    this.mask = null; // 윤곽은 바뀐 때만 넘김
    return { hands: this.light > 0.5 ? this.hands : [], face: this.face, mask, fresh: true };
  }
}
