// ============================================================
// Server-side logo upload validation.
//
// The review flagged that the browser-declared file.type was trusted
// blindly and SVGs were stored verbatim (an attack vector: a stored
// SVG executes script on every later view). This module:
//
//   1. Sniffs magic bytes and rejects files whose content does not
//      match the declared type (no client trust).
//   2. Sanitizes SVGs (script/foreignObject/event-handlers/javascript:
//      URLs stripped) AND rasterizes them to PNG via sharp, so what
//      gets stored and re-exported is a flat, safe bitmap.
//   3. Renders a 96px thumbnail for list views, so GET /api/projects
//      no longer ships N x 5 MB base64 logos.
// ============================================================

import sharp from 'sharp';

export class LogoValidationError extends Error {}

const MAX_LOGO_BYTES = 5 * 1024 * 1024; // 5MB, enforced before decode
const MAX_RASTER_EDGE = 1024; // rasterized SVGs never exceed this side
const THUMB_EDGE = 96;

/** Image type actually detected from the byte stream. */
type SniffedKind = 'png' | 'jpeg' | 'webp' | 'gif' | 'svg' | null;

function sniffKind(bytes: Buffer): SniffedKind {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP') {
    return 'webp';
  }
  if (bytes.length >= 6) {
    const head = bytes.subarray(0, 6).toString('latin1');
    if (head === 'GIF87a' || head === 'GIF89a') return 'gif';
  }
  if (looksLikeSvg(bytes)) return 'svg';
  return null;
}

function looksLikeSvg(bytes: Buffer): boolean {
  const head = bytes.subarray(0, 1024).toString('utf8').replace(/^\uFEFF/, '').trimStart();
  return head.startsWith('<svg') || head.startsWith('<?xml');
}

/**
 * Strip every executable/active construct from an SVG document:
 * script elements, foreignObject, event handler attributes,
 * javascript:/data: URLs in href-like attributes and <a> targets.
 * Returns null when the document no longer contains an <svg> root.
 */
export function sanitizeSvg(svg: string): string | null {
  let out = svg
    // Remove DOCTYPE (entity-injection vector) and XML processing instructions.
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    // Script blocks and active elements entirely.
    .replace(/<script[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<script([^>]*)\/?>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject\s*>/gi, '')
    .replace(/<(animate|set|animateTransform|animateMotion)([^>]*)>/gi, '')
    // Event handler attributes (onload=, onclick=, ...).
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    // javascript:/data: URLs anywhere an attribute might use them.
    .replace(/(href|xlink:href|src)\s*=\s*("\s*javascript:[^"]*"|'\s*javascript:[^']*'|"\s*data:[^"]*"|'\s*data:[^']*')/gi, '$1="#"')
    .replace(/(href|xlink:href|src)\s*=\s*(javascript:[^\s">]+|data:[^\s">]+)/gi, '$1="#"');

  const svgStart = out.search(/<svg[\s>]/i);
  if (svgStart < 0) return null;
  return out.slice(svgStart);
}

export interface ValidatedLogo {
  /** Mime actually stored (svg uploads arrive rasterized to png). */
  mime: string;
  /** Sanitized / normalized bytes to persist. */
  bytes: Buffer;
  /** data:image/...;base64,... for the detail view. */
  logoDataUrl: string;
  /** 96px png thumbnail data URL for list views. */
  thumbnailDataUrl: string;
}

/**
 * Validate a raw upload against its declared mime, normalize it and
 * produce thumbnail bytes. Throws LogoValidationError with a
 * user-safe message on any rejection.
 */
export async function validateLogoUpload(declaredMimeRaw: string, bytes: Buffer): Promise<ValidatedLogo> {
  if (bytes.length === 0) throw new LogoValidationError('Logo file is empty');
  if (bytes.length > MAX_LOGO_BYTES) throw new LogoValidationError('Logo file exceeds the 5MB limit');

  const declaredMime = declaredMimeRaw === 'image/jpg' ? 'image/jpeg' : declaredMimeRaw;
  const sniffed = sniffKind(bytes);

  if (!sniffed) {
    throw new LogoValidationError('That file does not look like a PNG, JPEG, WebP, GIF or SVG image.');
  }

  // The browser-declared type and the byte-level type must agree. A
  // mismatch is either a mislabeled file or a disguised payload - both
  // rejected with the same user-safe message.
  const declaredKind = declaredMime.split('/')[1]?.split('+')[0]; // svg+xml -> svg
  if (declaredKind !== sniffed) {
    throw new LogoValidationError('The file content does not match its declared type. Please re-export the image and try again.');
  }

  if (sniffed === 'svg') {
    // Sanitize first, then rasterize: stored artifacts are flat PNGs.
    const clean = sanitizeSvg(bytes.toString('utf8'));
    if (!clean) throw new LogoValidationError('The SVG file has no <svg> root - please export a valid SVG.');
    const rasterized = await sharp(Buffer.from(clean), { density: 300 })
      .resize(MAX_RASTER_EDGE, MAX_RASTER_EDGE, { fit: 'inside', withoutEnlargement: false })
      .png()
      .toBuffer()
      .catch(() => {
        throw new LogoValidationError('This SVG could not be rendered. Please try a PNG or JPG export.');
      });
    return finalize('image/png', rasterized);
  }

  return finalize(declaredMime, bytes);
}

async function finalize(mime: string, bytes: Buffer): Promise<ValidatedLogo> {
  const thumbnail = await sharp(bytes)
    .resize(THUMB_EDGE, THUMB_EDGE, { fit: 'inside' })
    .png({ quality: 80, compressionLevel: 9 })
    .toBuffer()
    .catch(() => bytes); // fall back to the full logo if thumbing fails
  return {
    mime,
    bytes,
    logoDataUrl: `data:${mime};base64,${bytes.toString('base64')}`,
    thumbnailDataUrl: `data:image/png;base64,${thumbnail.toString('base64')}`,
  };
}

/** Thumbnail for any stored logo bytes (used when listing projects). */
export async function thumbnailFromStored(logoDataUrl: string): Promise<string | null> {
  const idx = logoDataUrl.indexOf(',');
  if (idx < 0) return null;
  const mime = logoDataUrl.slice(5, idx).split(';')[0];
  const bytes = Buffer.from(logoDataUrl.slice(idx + 1), 'base64');
  try {
    const source = mime === 'image/svg+xml' ? sharp(bytes, { density: 150 }) : sharp(bytes);
    const thumb = await source.resize(THUMB_EDGE, THUMB_EDGE, { fit: 'inside' }).png({ quality: 80 }).toBuffer();
    return `data:image/png;base64,${thumb.toString('base64')}`;
  } catch {
    return null;
  }
}
