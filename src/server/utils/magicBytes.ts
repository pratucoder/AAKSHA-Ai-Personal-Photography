export type SupportedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export interface DecodedValidatedImage {
  mimeType: SupportedImageMime;
  base64Data: string;
  byteLength: number;
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function detectImageMimeFromMagicBytes(buf: Buffer): SupportedImageMime | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

export function validateAndDecodeImage(rawDataUrlOrBase64: string): DecodedValidatedImage {
  const cleaned = rawDataUrlOrBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
  if (!cleaned) {
    throw new Error('INVALID_IMAGE');
  }

  const buf = Buffer.from(cleaned, 'base64');
  if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) {
    throw new Error('IMAGE_SIZE_OUT_OF_BOUNDS');
  }

  const mimeType = detectImageMimeFromMagicBytes(buf);
  if (!mimeType) {
    throw new Error('UNSUPPORTED_IMAGE_MAGIC_BYTES');
  }

  return {
    mimeType,
    base64Data: buf.toString('base64'),
    byteLength: buf.length,
  };
}
