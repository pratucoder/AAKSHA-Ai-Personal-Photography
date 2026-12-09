export interface ProcessedImagePayload {
  id: string;
  label: string;
  mediaKind: 'image' | 'video';
  base64ForApi: string;
  thumbnailDataUrl: string;
  previewUrl: string;
  width: number;
  height: number;
}

const MAX_UPLOAD_BYTES = 18 * 1024 * 1024;
const MAX_DIMENSION = 1600;
const THUMB_MAX_DIMENSION = 320;

async function drawImageElementToPayloads(
  img: HTMLImageElement,
  label: string,
  mediaKind: 'image' | 'video' = 'image',
): Promise<ProcessedImagePayload> {
  const srcW = img.naturalWidth || 1200;
  const srcH = img.naturalHeight || 900;
  const scale = Math.min(1, MAX_DIMENSION / Math.max(srcW, srcH));
  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable in this browser.');
  ctx.drawImage(img, 0, 0, outW, outH);

  // Exporting via canvas strips all EXIF, GPS, and device metadata cleanly
  const apiDataUrl = canvas.toDataURL('image/jpeg', 0.86);

  const thumbScale = Math.min(1, THUMB_MAX_DIMENSION / Math.max(srcW, srcH));
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = Math.max(1, Math.round(srcW * thumbScale));
  thumbCanvas.height = Math.max(1, Math.round(srcH * thumbScale));
  const thumbCtx = thumbCanvas.getContext('2d');
  if (!thumbCtx) throw new Error('Canvas 2D context is unavailable.');
  thumbCtx.drawImage(img, 0, 0, thumbCanvas.width, thumbCanvas.height);
  const thumbnailDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.72);

  return {
    id: `frame_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    label,
    mediaKind,
    base64ForApi: apiDataUrl,
    thumbnailDataUrl,
    previewUrl: apiDataUrl,
    width: outW,
    height: outH,
  };
}

export async function processBlobForAnalysis(
  blob: Blob,
  label = 'Imported Photograph',
): Promise<ProcessedImagePayload> {
  if (blob.size > MAX_UPLOAD_BYTES) {
    throw new Error('File exceeds the 18 MB client processing limit.');
  }
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      el.src = objectUrl;
    });
    return await drawImageElementToPayloads(img, label, 'image');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function processFileForAnalysis(file: File): Promise<ProcessedImagePayload> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('File must be 18 MB or smaller.');
  }

  if (file.type.startsWith('video/')) {
    const frames = await extractKeyFrameFromVideoFile(file);
    if (frames.length === 0) {
      throw new Error('Could not read a clear video frame from that clip.');
    }
    return frames[0];
  }

  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a JPEG, PNG, WebP image or short MP4/WebM video.');
  }

  return processBlobForAnalysis(file, file.name);
}

async function extractKeyFrameFromVideoFile(file: File): Promise<ProcessedImagePayload[]> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.src = objectUrl;

    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error('Could not decode video file.'));
    });

    const targetTime = Math.min(Math.max(0.2, (video.duration || 1) * 0.35), 4);
    video.currentTime = targetTime;
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
      setTimeout(resolve, 500);
    });

    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;
    const scale = Math.min(1, MAX_DIMENSION / Math.max(vw, vh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vw * scale));
    canvas.height = Math.max(1, Math.round(vh * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable.');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const apiDataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const thumbScale = Math.min(1, THUMB_MAX_DIMENSION / Math.max(vw, vh));
    const tCanvas = document.createElement('canvas');
    tCanvas.width = Math.max(1, Math.round(vw * thumbScale));
    tCanvas.height = Math.max(1, Math.round(vh * thumbScale));
    tCanvas.getContext('2d')?.drawImage(video, 0, 0, tCanvas.width, tCanvas.height);

    return [
      {
        id: `vid_${Date.now()}`,
        label: `${file.name} (Video Keyframe)`,
        mediaKind: 'video',
        base64ForApi: apiDataUrl,
        thumbnailDataUrl: tCanvas.toDataURL('image/jpeg', 0.72),
        previewUrl: apiDataUrl,
        width: canvas.width,
        height: canvas.height,
      },
    ];
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function captureVideoFrameForLiveAngle(videoEl: HTMLVideoElement): {
  base64ForApi: string;
  previewPayload: ProcessedImagePayload;
} {
  const vw = videoEl.videoWidth || 1280;
  const vh = videoEl.videoHeight || 720;
  if (vw === 0 || vh === 0) {
    throw new Error('Camera stream is still warming up.');
  }

  const liveScale = Math.min(1, 960 / Math.max(vw, vh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(vw * liveScale));
  canvas.height = Math.max(1, Math.round(vh * liveScale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
  const liveDataUrl = canvas.toDataURL('image/jpeg', 0.8);

  const thumbScale = Math.min(1, THUMB_MAX_DIMENSION / Math.max(vw, vh));
  const tCanvas = document.createElement('canvas');
  tCanvas.width = Math.max(1, Math.round(vw * thumbScale));
  tCanvas.height = Math.max(1, Math.round(vh * thumbScale));
  tCanvas.getContext('2d')?.drawImage(videoEl, 0, 0, tCanvas.width, tCanvas.height);

  return {
    base64ForApi: liveDataUrl,
    previewPayload: {
      id: `live_${Date.now()}`,
      label: 'Live Viewfinder Frame',
      mediaKind: 'image',
      base64ForApi: liveDataUrl,
      thumbnailDataUrl: tCanvas.toDataURL('image/jpeg', 0.72),
      previewUrl: liveDataUrl,
      width: canvas.width,
      height: canvas.height,
    },
  };
}
