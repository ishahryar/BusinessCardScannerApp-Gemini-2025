// Image normalisation for scan uploads.
//
// Two problems this solves:
//  1. Phone cameras produce 12MP+ images. Base64-encoding those and posting them
//     whole is slow on mobile data and costs materially more per scan.
//  2. `image/*` file pickers happily return HEIC (the iPhone default) and PNG,
//     but the extraction request has to declare a MIME type the model accepts.
//
// Everything is funnelled through a canvas, which decodes whatever the browser
// can read and re-encodes it as JPEG at a sane size. `createImageBitmap` applies
// EXIF orientation, so portrait photos stop arriving rotated.

/** Longest edge, in pixels, of an image sent for extraction. */
export const MAX_EDGE = 1600;

/** JPEG quality for re-encoded scans. High enough for OCR, small enough to upload. */
export const JPEG_QUALITY = 0.85;

export interface NormalisedImage {
  /** Base64 payload with no data-URL prefix. */
  base64: string;
  /** Always `image/jpeg` — the canvas re-encode guarantees it. */
  mimeType: 'image/jpeg';
  /** Data URL, for previewing the captured image. */
  dataUrl: string;
}

function scaledSize(width: number, height: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= MAX_EDGE) return { width, height };
  const ratio = MAX_EDGE / longest;
  return { width: Math.round(width * ratio), height: Math.round(height * ratio) };
}

function encode(source: CanvasImageSource, sourceWidth: number, sourceHeight: number): NormalisedImage {
  const { width, height } = scaledSize(sourceWidth, sourceHeight);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Could not prepare the image for scanning (canvas unavailable).');
  }
  context.drawImage(source, 0, 0, width, height);

  const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  return { base64: dataUrl.split(',')[1], mimeType: 'image/jpeg', dataUrl };
}

/**
 * Decode an arbitrary user-supplied image file and re-encode it as a
 * downscaled JPEG. Handles HEIC, PNG, and anything else the browser can decode.
 */
export async function normaliseFile(file: File): Promise<NormalisedImage> {
  let bitmap: ImageBitmap;
  try {
    // `imageOrientation: 'from-image'` honours the EXIF rotation flag that
    // phone cameras set instead of rotating the pixels themselves.
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    // Safari historically refuses HEIC here even though it can render it in an
    // <img>. Fall back to decoding via an object URL.
    bitmap = await decodeViaObjectUrl(file);
  }

  try {
    return encode(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

async function decodeViaObjectUrl(file: File): Promise<ImageBitmap> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return await createImageBitmap(image);
  } catch {
    throw new Error(
      "That image format could not be read. Try saving it as a JPEG or PNG and uploading again."
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Capture the current frame of a live video element as a downscaled JPEG. */
export function normaliseVideoFrame(video: HTMLVideoElement): NormalisedImage {
  if (!video.videoWidth || !video.videoHeight) {
    throw new Error('The camera is still starting up. Give it a moment and try again.');
  }
  return encode(video, video.videoWidth, video.videoHeight);
}
