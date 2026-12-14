// Camera + MindAR image tracking for the AR mode.
// Hand-written replacement for the chunk the app lazy-loads as
// `import('./ar-tracker-9y0Z8drs.js')` → `new ImageTracker(container, scene, events)`.
// It feeds the scene (the app's AR scene class) through its public API:
//   scene.setProjection(fov, near, far, width, height)
//   scene.setTargetMatrix(matrix | null)
// and reports progress with events.onStatus('camera' | 'tracker' | 'scanning'),
// events.onFound() and events.onLost().
import {
  i as loadImageTargets, // (url) → ArrayBuffer of a compiled .mind file
  n as openCamera, // () → MediaStream from the rear camera (throws a typed camera error)
  r as stopStream, // (stream) → stops every track
  t as createVideo, // (stream) → playing <video class="ar-video">
  o as config, // app config: imageTargetSrc, tracking filters
  s as Matrix4,
  l as Vector3,
  c as Quaternion,
} from './main-NsAr2Kx9.js';

export class ImageTracker {
  constructor(container, scene, events = {}) {
    this.container = container;
    this.scene = scene;
    this.events = events;
    this.stopped = false;
    this.stream = null;
    this.video = null;
    this.frame = null;
    this.frameRequest = 0;
    this.controller = null;
    this.postMatrices = [];
    this.activeTarget = -1;
    this.layout = this.layout.bind(this);
  }

  async start() {
    const { imageTargetSrc, tracking } = config;

    this.events.onStatus?.('camera');
    this.stream = await openCamera();
    if (this.stopped) return stopStream(this.stream);
    this.video = await createVideo(this.stream);
    if (this.stopped) return this.stop();
    // behind the transparent WebGL canvas (.ar-canvas is z-index 1)
    this.container.prepend(this.video);

    this.events.onStatus?.('tracker');
    const [{ Controller }, targets] = await Promise.all([
      import('./mindar-image.prod-BKKAPGWV.js'),
      loadImageTargets(imageTargetSrc),
    ]);
    if (this.stopped) return;

    this.controller = new Controller({
      inputWidth: this.video.videoWidth,
      inputHeight: this.video.videoHeight,
      maxTrack: 1,
      filterMinCF: tracking.filterMinCF,
      filterBeta: tracking.filterBeta,
      warmupTolerance: tracking.warmupTolerance,
      missTolerance: tracking.missTolerance,
      onUpdate: (data) => this.onUpdate(data),
    });
    const { dimensions } = this.controller.addImageTargetsFromBuffer(targets);
    // MindAR reports poses in target-image pixels with the origin at a corner;
    // move it to the card centre and make 1 unit = the card's width.
    this.postMatrices = dimensions.map(([w, h]) =>
      new Matrix4().compose(new Vector3(w / 2, w / 2 + (h - w) / 2, 0), new Quaternion(), new Vector3(w, w, w)),
    );

    this.layout();
    window.addEventListener('resize', this.layout);

    // Feed MindAR a 2D canvas copy of each camera frame instead of the <video>:
    // some WebGL implementations upload video frames as empty textures, which
    // leaves the detector with nothing to find.
    this.frame = document.createElement('canvas');
    this.frame.width = this.video.videoWidth;
    this.frame.height = this.video.videoHeight;
    const ctx = this.frame.getContext('2d');
    const copyFrame = () => {
      if (this.stopped) return;
      ctx.drawImage(this.video, 0, 0, this.frame.width, this.frame.height);
      this.frameRequest = requestAnimationFrame(copyFrame);
    };
    copyFrame();

    await this.controller.dummyRun(this.frame);
    if (this.stopped) return;
    this.events.onStatus?.('scanning');
    this.controller.processVideo(this.frame);
  }

  onUpdate({ type, targetIndex, worldMatrix }) {
    if (type !== 'updateMatrix' || this.stopped) return;
    if (worldMatrix) {
      const matrix = new Matrix4();
      matrix.elements = [...worldMatrix];
      matrix.multiply(this.postMatrices[targetIndex]);
      this.scene.setTargetMatrix(matrix);
      if (this.activeTarget === -1) this.events.onFound?.();
      this.activeTarget = targetIndex;
    } else if (targetIndex === this.activeTarget) {
      this.activeTarget = -1;
      this.scene.setTargetMatrix(null);
      this.events.onLost?.();
    }
  }

  // Cover-fit the video in the container and match the 3D camera to the
  // tracker's projection, as MindAR's own three.js wrapper does.
  layout() {
    if (!this.controller || !this.video) return;
    const cw = this.container.clientWidth;
    const ch = this.container.clientHeight;
    const videoRatio = this.video.videoWidth / this.video.videoHeight;
    let vw, vh;
    if (videoRatio > cw / ch) {
      vh = ch;
      vw = vh * videoRatio;
    } else {
      vw = cw;
      vh = vw / videoRatio;
    }
    Object.assign(this.video.style, {
      top: `${-(vh - ch) / 2}px`,
      left: `${-(vw - cw) / 2}px`,
      width: `${vw}px`,
      height: `${vh}px`,
    });

    const proj = this.controller.getProjectionMatrix();
    const fov = (2 * Math.atan(1 / proj[5] / vh * ch) * 180) / Math.PI;
    const near = proj[14] / (proj[10] - 1);
    const far = proj[14] / (proj[10] + 1);
    this.scene.setProjection(fov, near, far, cw, ch);
  }

  stop() {
    this.stopped = true;
    window.removeEventListener('resize', this.layout);
    cancelAnimationFrame(this.frameRequest);
    this.controller?.stopProcessVideo();
    this.controller?.dispose?.();
    this.controller = null;
    stopStream(this.stream);
    this.stream = null;
    this.video?.remove();
    this.video = null;
  }
}
