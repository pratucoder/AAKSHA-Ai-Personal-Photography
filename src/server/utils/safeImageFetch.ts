import dns from 'node:dns/promises';
import net from 'node:net';
import {
  detectImageMimeFromMagicBytes,
  type DecodedValidatedImage,
} from './magicBytes.ts';

const MAX_REMOTE_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 3;

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true;
  if (a === 10) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase();
  const ver = net.isIP(normalized);
  if (ver === 4) {
    return isPrivateOrReservedIpv4(normalized);
  }
  if (ver === 6) {
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('::ffff:')) {
      const mappedV4 = normalized.slice(7);
      if (net.isIP(mappedV4) === 4) {
        return isPrivateOrReservedIpv4(mappedV4);
      }
    }
    if (
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe8') ||
      normalized.startsWith('fe9') ||
      normalized.startsWith('fea') ||
      normalized.startsWith('feb')
    ) {
      return true;
    }
    return false;
  }
  return true;
}

async function assertPublicHttpsUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('INVALID_IMAGE_URL');
  }

  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    throw new Error('UNSAFE_IMAGE_URL');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('UNSAFE_IMAGE_HOST');
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('UNSAFE_IMAGE_HOST');
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true });
  if (!records || records.length === 0) {
    throw new Error('IMAGE_HOST_RESOLUTION_FAILED');
  }

  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('UNSAFE_IMAGE_HOST');
    }
  }

  return parsed;
}

export async function fetchSafeExternalImage(rawUrl: string): Promise<DecodedValidatedImage> {
  let currentUrl = await assertPublicHttpsUrl(rawUrl);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await fetch(currentUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent': 'AAKSHA-Photography-Coach/1.0',
        Accept: 'image/jpeg,image/png,image/webp,image/*;q=0.8',
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location || hop === MAX_REDIRECTS) {
        throw new Error('IMAGE_REDIRECT_BLOCKED');
      }
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = await assertPublicHttpsUrl(nextUrl);
      continue;
    }

    if (!res.ok) {
      throw new Error('IMAGE_FETCH_FAILED');
    }

    const contentLengthHeader = res.headers.get('content-length');
    if (contentLengthHeader && Number(contentLengthHeader) > MAX_REMOTE_IMAGE_BYTES) {
      throw new Error('IMAGE_SIZE_OUT_OF_BOUNDS');
    }

    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    if (buf.length === 0 || buf.length > MAX_REMOTE_IMAGE_BYTES) {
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

  throw new Error('IMAGE_FETCH_FAILED');
}
