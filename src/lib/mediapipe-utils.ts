import { useViewerStore } from '@/store/useViewerStore';

declare global {
  interface Window {
    FaceMesh: any;
    Camera: any;
  }
}

let faceMesh: any = null;
let cameraUtils: any = null;

// Hide internal spammy MediaPipe and WebGL logs to keep console clean
const originalInfo = console.info;
const originalWarn = console.warn;
const originalError = console.error;

console.info = (...args) => {
  const msg = typeof args[0] === 'string' ? args[0] : '';
  if (msg.includes('XNNPACK') || msg.includes('face_mesh') || msg.includes('WebGL context') || msg.includes('gl_context')) return;
  originalInfo(...args);
};
console.warn = (...args) => {
  const msg = typeof args[0] === 'string' ? args[0] : '';
  if (msg.includes('OpenGL error checking') || msg.includes('face_mesh_solution') || msg.includes('gl_context')) return;
  originalWarn(...args);
};
console.error = (...args) => {
  const msg = typeof args[0] === 'string' ? args[0] : '';
  // Ignore chrome extension message channel errors
  if (msg.includes('message channel closed before a response was received')) return;
  originalError(...args);
};

export async function initMediaPipe(
  videoElement: HTMLVideoElement,
  previewCanvas: HTMLCanvasElement
) {
  if (faceMesh) return; // Already initialized

  const pCtx = previewCanvas.getContext('2d');
  if (!pCtx) return;

  function onResults(results: any) {
    if (!pCtx) return;
    const w = previewCanvas.width;
    const h = previewCanvas.height;
    
    pCtx.clearRect(0, 0, w, h);
    pCtx.save();
    pCtx.globalAlpha = 0.3;
    if (results.image) {
      // NOTE: Original code scales horizontally to mirror (-1) via CSS.
      pCtx.drawImage(results.image, 0, 0, w, h);
    }
    pCtx.restore();

    if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
      const landmarks = results.multiFaceLandmarks[0];
      const leftEye = landmarks[33];
      const rightEye = landmarks[263];
      const dist = Math.sqrt(
        Math.pow(leftEye.x - rightEye.x, 2) + Math.pow(leftEye.y - rightEye.y, 2)
      );
      
      const normalized = Math.max(0, Math.min(1, (dist - 0.2) / 0.2));
      const targetZoomPercent = 50 + normalized * 150;
      
      // Zustand 스토어에 줌 타겟값 업데이트
      useViewerStore.getState().setTargetZoom(targetZoomPercent);
    }
  }

  faceMesh = new window.FaceMesh({
    locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`,
  });
  
  faceMesh.setOptions({
    maxNumFaces: 1,
    minDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  
  faceMesh.onResults(onResults);

  cameraUtils = new window.Camera(videoElement, {
    onFrame: async () => {
      if (faceMesh) {
        await faceMesh.send({ image: videoElement });
      }
    },
    width: 320,
    height: 240,
  });
}

export async function startMediaPipe() {
  if (cameraUtils) {
    try {
      await cameraUtils.start();
    } catch (e) {
      console.warn("Camera start failed", e);
    }
  }
}

export async function stopMediaPipe() {
  if (cameraUtils) {
    try {
      await cameraUtils.stop();
    } catch (e) {
      console.warn("Camera stop failed", e);
    }
  }
}
