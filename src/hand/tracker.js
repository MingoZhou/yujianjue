import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

// 摄像头 + MediaPipe 手部关键点。每来一帧新画面就立刻推理（requestVideoFrameCallback），把延迟压到最低。
export class HandTracker {
  constructor(video) {
    this.video = video;
    this.landmarker = null;
    this.running = false;
    this.onResult = null;
    this.inferMs = 0; this.fps = 0;
    this._lastTs = 0; this._frames = 0; this._fpsT = performance.now();
  }

  async start() {
    const base = new URL('.', location.href).href;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60, min: 24 } },
    });
    this.stream = stream;
    this.video.srcObject = stream;
    await this.video.play();
    if (!this.landmarker) {
      const fileset = await FilesetResolver.forVisionTasks(base + 'mediapipe/wasm');
      const opts = (delegate) => ({
        baseOptions: { modelAssetPath: base + 'models/hand_landmarker.task', delegate },
        runningMode: 'VIDEO', numHands: 1,
        minHandDetectionConfidence: 0.6, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
      });
      try { this.landmarker = await HandLandmarker.createFromOptions(fileset, opts('GPU')); this.delegate = 'GPU'; }
      catch (e) { console.warn('GPU delegate 不可用，回退 CPU', e); this.landmarker = await HandLandmarker.createFromOptions(fileset, opts('CPU')); this.delegate = 'CPU'; }
    }
    this.running = true;
    this._schedule();
  }

  stop() {
    this.running = false;
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }

  _schedule() {
    if (!this.running) return;
    const v = this.video;
    if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback(() => this._tick());
    else requestAnimationFrame(() => this._tick());
  }

  _tick() {
    if (!this.running) return;
    const v = this.video;
    if (v.readyState >= 2) {
      let ts = performance.now();
      if (ts <= this._lastTs) ts = this._lastTs + 1;
      this._lastTs = ts;
      const t0 = performance.now();
      const res = this.landmarker.detectForVideo(v, ts);
      const t1 = performance.now();
      this.inferMs = this.inferMs * 0.9 + (t1 - t0) * 0.1;
      this._frames++;
      if (t1 - this._fpsT > 500) { this.fps = (this._frames * 1000) / (t1 - this._fpsT); this._frames = 0; this._fpsT = t1; }
      if (this.onResult) this.onResult(res, t1);
    }
    this._schedule();
  }
}
