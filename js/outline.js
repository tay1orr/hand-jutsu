// 사람 윤곽 읽기. 손 인식과 다른 작업자에서 돌려, 손 인식이 오래 걸려도 윤곽은 기다리지 않는다.
// 보낸 장면을 들고 있다가 윤곽과 함께 돌려준다 — 둘을 같이 걸면 몸과 윤곽이 같은 순간의 것이라 어긋나지 않는다.

const SIZE = 256; // 모델이 보는 크기(미리 줄여 보내면 빠름)

export class Outline {
  constructor({ delegate = 'GPU' } = {}) {
    this.delegate = delegate;
    this.ms = 0;
    this.on = '-';
    this.sentAt = -1e9;
    this.lastVideoTime = -1;
    this.busy = false;
    this.out = null;
  }

  /** 못 불러와도 앱은 돌아간다(사람을 오려 내지 않을 뿐) */
  load() {
    return new Promise((res) => {
      const w = new Worker(new URL('./vision.worker.js', import.meta.url), { type: 'module' });
      const fail = (why) => (console.warn('사람 오려 내기 없이 진행:', why), w.terminate(), res(false));
      w.onerror = (e) => fail(e.message || '');
      w.onmessage = ({ data: m }) => {
        if (m.type === 'ready') m.on.seg ? ((this.worker = w), (this.on = m.on.seg), res(true)) : fail('모델 없음');
        else if (m.type === 'error') this.worker ? this.drop(m.text) : fail(m.text);
        else if (m.type === 'result') {
          this.busy = false;
          this.ms = this.ms * 0.9 + (performance.now() - this.sentAt) * 0.1;
          this.out?.frame?.close(); // 아직 안 쓴 앞 장면은 버림
          this.out = m.mask ? { ...m.mask, frame: this.frame } : (this.frame?.close(), null);
          this.frame = null;
        }
      };
      w.postMessage({ type: 'load', delegate: this.delegate, tasks: ['seg'] });
    });
  }

  drop(why) {
    console.warn('윤곽 읽기 오류', why);
    this.frame?.close();
    this.frame = null;
    this.busy = false;
  }

  /** 새 장면이 있고 작업자가 쉬고 있으면 보낸다. gap: 적어도 이만큼(ms) 띄움 */
  send(video, gap = 0) {
    const now = performance.now();
    if (!this.worker || this.busy || now - this.sentAt < gap || video.readyState < 2 || video.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = video.currentTime;
    this.sentAt = now;
    this.busy = true;
    this.frame = typeof VideoFrame === 'function' ? new VideoFrame(video) : null;
    createImageBitmap(this.frame || video, { resizeWidth: SIZE, resizeHeight: SIZE, resizeQuality: 'medium' })
      .then((bitmap) => this.worker.postMessage({ type: 'frame', bitmap, ts: now, seg: true }, [bitmap]))
      .catch((e) => this.drop(e));
  }

  /** 방금 온 윤곽(없으면 null): { data, w, h, frame } */
  take() {
    const o = this.out;
    this.out = null;
    return o;
  }
}
