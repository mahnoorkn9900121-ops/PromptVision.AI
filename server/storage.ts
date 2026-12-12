import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import net from 'net';
import { db, UPLOADS_DIR } from './db.ts';

export interface ValidatedImageBuffer {
  buffer: Buffer;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  ext: 'jpg' | 'png' | 'webp';
  sha256: string;
  sizeBytes: number;
  width: number;
  height: number;
  aspectRatio: string;
}

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB default

function computeAspectRatio(w: number, h: number): string {
  if (!w || !h) return '1:1';
  const ratio = w / h;
  if (Math.abs(ratio - 1) < 0.08) return '1:1';
  if (Math.abs(ratio - 16 / 9) < 0.12) return '16:9';
  if (Math.abs(ratio - 9 / 16) < 0.08) return '9:16';
  if (Math.abs(ratio - 4 / 3) < 0.1) return '4:3';
  if (Math.abs(ratio - 3 / 4) < 0.1) return '3:4';
  if (Math.abs(ratio - 3 / 2) < 0.1) return '3:2';
  if (Math.abs(ratio - 2 / 3) < 0.1) return '2:3';
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(w, h);
  const rw = Math.round(w / d);
  const rh = Math.round(h / d);
  if (rw <= 21 && rh <= 21) return `${rw}:${rh}`;
  return `${ratio.toFixed(2)}:1`;
}

function parseImageDimensions(buf: Buffer, mimeType: string): { width: number; height: number } {
  try {
    if (mimeType === 'image/png' && buf.length >= 24) {
      return {
        width: buf.readUInt32BE(16),
        height: buf.readUInt32BE(20),
      };
    }
    if (mimeType === 'image/jpeg') {
      let offset = 2;
      while (offset + 9 < buf.length) {
        if (buf[offset] !== 0xff) break;
        const marker = buf[offset + 1];
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          return {
            height: buf.readUInt16BE(offset + 5),
            width: buf.readUInt16BE(offset + 7),
          };
        }
        const len = buf.readUInt16BE(offset + 2);
        offset += 2 + len;
      }
    }
    if (mimeType === 'image/webp' && buf.length >= 30) {
      const chunk = buf.toString('ascii', 12, 16);
      if (chunk === 'VP8X') {
        const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
        const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
        return { width: w, height: h };
      }
      if (chunk === 'VP8 ' && buf.length >= 30) {
        return {
          width: buf.readUInt16LE(26) & 0x3fff,
          height: buf.readUInt16LE(28) & 0x3fff,
        };
      }
      if (chunk === 'VP8L' && buf.length >= 25) {
        const bits = buf.readUInt32LE(21);
        return {
          width: (bits & 0x3fff) + 1,
          height: ((bits >> 14) & 0x3fff) + 1,
        };
      }
    }
  } catch {
    // Fallback if header parsing hits non-standard segment
  }
  return { width: 0, height: 0 };
}

export function validateAndDecodeImage(input: string, maxBytes = MAX_UPLOAD_BYTES): ValidatedImageBuffer {
  let base64 = input;
  const dataUriMatch = input.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (dataUriMatch) {
    base64 = dataUriMatch[2];
  }

  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length === 0) {
    throw new Error('Empty image payload');
  }
  if (buffer.length > maxBytes) {
    throw new Error(`Image exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB)`);
  }

  // Magic-byte verification
  let mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | null = null;
  let ext: 'jpg' | 'png' | 'webp' | null = null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    mimeType = 'image/jpeg';
    ext = 'jpg';
  } else if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    mimeType = 'image/png';
    ext = 'png';
  } else if (
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    mimeType = 'image/webp';
    ext = 'webp';
  }

  if (!mimeType || !ext) {
    throw new Error('Unsupported file format. Only valid JPG, PNG, and WEBP images are permitted.');
  }

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const { width, height } = parseImageDimensions(buffer, mimeType);
  const aspectRatio = computeAspectRatio(width, height);

  return {
    buffer,
    mimeType,
    ext,
    sha256,
    sizeBytes: buffer.length,
    width,
    height,
    aspectRatio,
  };
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }

  if (net.isIP(lower)) {
    if (lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
    const parts = lower.split('.').map(Number);
    if (parts.length === 4) {
      if (parts[0] === 127 || parts[0] === 10 || parts[0] === 0) return true;
      if (parts[0] === 169 && parts[1] === 254) return true;
      if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
      if (parts[0] === 192 && parts[1] === 168) return true;
    }
  }
  return false;
}

export async function fetchSafeExternalImage(rawUrl: string): Promise<ValidatedImageBuffer> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid image URL format.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http and https image URLs are supported.');
  }
  if (isPrivateOrBlockedHost(parsed.hostname)) {
    throw new Error('Private, loopback, or internal network URLs are not permitted.');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const res = await fetch(parsed.toString(), {
      signal: controller.signal,
      headers: { 'User-Agent': 'PromptVisionAI-Fetcher/1.0' },
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch external image (HTTP ${res.status})`);
    }
    const arrBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrBuf);
    const base64 = buf.toString('base64');
    return validateAndDecodeImage(base64);
  } finally {
    clearTimeout(timeout);
  }
}

export function storePrivateImage(
  userId: string,
  originalFilename: string,
  validated: ValidatedImageBuffer
): { imageId: string; isDuplicate: boolean; record: any } {
  // Check duplicate for this user
  const existing = db
    .prepare(`SELECT * FROM uploaded_images WHERE user_id = ? AND sha256_hash = ?`)
    .get(userId, validated.sha256) as any;

  if (existing) {
    return { imageId: existing.id, isDuplicate: true, record: existing };
  }

  const imageId = `img-${Date.now()}-${crypto.randomBytes(5).toString('hex')}`;
  const safeBasename = `${imageId}.${validated.ext}`;
  const resolvedPath = path.resolve(UPLOADS_DIR, safeBasename);

  if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid storage target path');
  }

  fs.writeFileSync(resolvedPath, validated.buffer);

  const sanitizedName = path.basename(originalFilename || 'uploaded_image').replace(/[^a-zA-Z0-9._-]/g, '_');
  const now = Date.now();

  db.prepare(
    `INSERT INTO uploaded_images (id, user_id, original_filename, storage_path, mime_type, size_bytes, width, height, aspect_ratio, sha256_hash, is_private, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  ).run(
    imageId,
    userId,
    sanitizedName,
    safeBasename,
    validated.mimeType,
    validated.sizeBytes,
    validated.width,
    validated.height,
    validated.aspectRatio,
    validated.sha256,
    now
  );

  const record = db.prepare(`SELECT * FROM uploaded_images WHERE id = ?`).get(imageId);
  return { imageId, isDuplicate: false, record };
}

export function resolvePrivateImagePath(storageBasename: string): string {
  const safeName = path.basename(storageBasename);
  const resolved = path.resolve(UPLOADS_DIR, safeName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Path traversal denied');
  }
  return resolved;
}
