export const MAX_AVATAR_DATA_URL_LENGTH = 15_500;
export const AVATAR_EXPORT_SIZE = 96;
export const ALLOWED_AVATAR_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

export interface AvatarCropTransform {
  zoom: number; // 1.0 .. 3.5
  panX: number; // -1 .. 1 (normalized relative to overflow)
  panY: number; // -1 .. 1
}

export interface AvatarCropRect {
  sx: number;
  sy: number;
  sWidth: number;
  sHeight: number;
}

export function isValidAvatarMime(mime: string): boolean {
  return (ALLOWED_AVATAR_MIME_TYPES as readonly string[]).includes(mime.toLowerCase());
}

export function isValidAvatarDataUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  if (url.length === 0) return false;
  if (url.length > MAX_AVATAR_DATA_URL_LENGTH) return false;
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url);
}

export function sanitizeAvatarDataUrl(url: unknown): string | null {
  return isValidAvatarDataUrl(url) ? url : null;
}

/**
 * Computes square crop coordinates in source pixels for zoom (1..3.5) and normalized pan (-1..1).
 */
export function computeAvatarCropRect(
  imgWidth: number,
  imgHeight: number,
  transform: AvatarCropTransform,
): AvatarCropRect {
  const safeW = Math.max(1, Math.round(imgWidth));
  const safeH = Math.max(1, Math.round(imgHeight));
  const zoom = Math.max(1, Math.min(3.5, Number.isFinite(transform.zoom) ? transform.zoom : 1));
  const baseSide = Math.min(safeW, safeH);
  const cropSide = Math.max(1, baseSide / zoom);

  const maxOffsetX = Math.max(0, safeW - cropSide);
  const maxOffsetY = Math.max(0, safeH - cropSide);
  const panX = Math.max(-1, Math.min(1, Number.isFinite(transform.panX) ? transform.panX : 0));
  const panY = Math.max(-1, Math.min(1, Number.isFinite(transform.panY) ? transform.panY : 0));

  const sx = (maxOffsetX * 0.5) - panX * (maxOffsetX * 0.5);
  const sy = (maxOffsetY * 0.5) - panY * (maxOffsetY * 0.5);

  return {
    sx: Math.max(0, Math.min(maxOffsetX, sx)),
    sy: Math.max(0, Math.min(maxOffsetY, sy)),
    sWidth: cropSide,
    sHeight: cropSide,
  };
}

/**
 * Browser-only Canvas compressor: renders cropped avatar onto 96x96 canvas and fits <= MAX_AVATAR_DATA_URL_LENGTH.
 */
export function renderCompressedAvatarDataUrl(
  image: CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width?: number; height?: number },
  transform: AvatarCropTransform,
  size = AVATAR_EXPORT_SIZE,
): string {
  const srcW = image.naturalWidth || (image.width as number) || size;
  const srcH = image.naturalHeight || (image.height as number) || size;
  const rect = computeAvatarCropRect(srcW, srcH, transform);

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(image, rect.sx, rect.sy, rect.sWidth, rect.sHeight, 0, 0, size, size);

  const qualities = [0.84, 0.72, 0.58, 0.44];
  for (const q of qualities) {
    const webp = canvas.toDataURL('image/webp', q);
    if (isValidAvatarDataUrl(webp)) return webp;
    const jpeg = canvas.toDataURL('image/jpeg', q);
    if (isValidAvatarDataUrl(jpeg)) return jpeg;
  }
  return canvas.toDataURL('image/jpeg', 0.35).slice(0, MAX_AVATAR_DATA_URL_LENGTH);
}
