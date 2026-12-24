/**
 * Client-side gallery image compression for Fashion 612.
 *
 * Products are stored directly in Firestore documents (1 MB document limit),
 * so each uploaded photo is resized and compressed into a safe raster data URI
 * (JPEG/WebP, hard cap <= 240 KB) so up to 7 photos fit comfortably inside one doc.
 */

export const MAX_PRODUCT_PHOTOS = 7;
export const MIN_PRODUCT_PHOTOS = 1;
export const MAX_SINGLE_IMAGE_CHARS = 240_000;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_SOURCE_FILE_BYTES = 15 * 1024 * 1024; // 15 MB raw input cap

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Selected file is not a valid image.'));
    img.src = src;
  });
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64Len = dataUrl.length - (commaIdx + 1);
  return Math.floor((base64Len * 3) / 4);
}

/**
 * Compresses a single gallery image file to a safe raster base64 data URI.
 * Tries WebP first (better compression), falling back to JPEG if needed.
 */
export async function compressProductImage(
  file: File,
  maxTotalTargetChars = 115_000
): Promise<string> {
  if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Please upload JPG, PNG, or WebP photos only.');
  }
  if (file.size > MAX_SOURCE_FILE_BYTES) {
    throw new Error(`"${file.name}" is too large (max 15 MB before compression).`);
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);

  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  if (!naturalW || !naturalH) {
    throw new Error('Image dimensions could not be read.');
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image compression is not supported in this browser.');
  }

  const attempts: Array<{ maxDim: number; quality: number; mime: 'image/webp' | 'image/jpeg' }> = [
    { maxDim: 760, quality: 0.78, mime: 'image/webp' },
    { maxDim: 680, quality: 0.72, mime: 'image/webp' },
    { maxDim: 640, quality: 0.72, mime: 'image/jpeg' },
    { maxDim: 560, quality: 0.65, mime: 'image/jpeg' },
    { maxDim: 480, quality: 0.58, mime: 'image/jpeg' },
    { maxDim: 400, quality: 0.5, mime: 'image/jpeg' },
  ];

  let best = '';
  for (const attempt of attempts) {
    const scale = Math.min(1, attempt.maxDim / Math.max(naturalW, naturalH));
    const width = Math.max(1, Math.round(naturalW * scale));
    const height = Math.max(1, Math.round(naturalH * scale));
    canvas.width = width;
    canvas.height = height;

    // White background so transparent PNGs convert cleanly to JPEG
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const encoded = canvas.toDataURL(attempt.mime, attempt.quality);
    if (!encoded.startsWith('data:image/')) continue;

    best = encoded;
    if (encoded.length <= maxTotalTargetChars) {
      return encoded;
    }
  }

  if (best && best.length <= MAX_SINGLE_IMAGE_CHARS) {
    return best;
  }

  throw new Error(
    `"${file.name}" could not be compressed small enough. Please choose a smaller photo.`
  );
}

/**
 * Compresses multiple selected files while keeping room for up to 7 photos in one Firestore doc.
 */
export async function compressProductImages(
  files: File[],
  existingCount: number
): Promise<{ dataUrls: string[]; errors: string[] }> {
  const remaining = Math.max(0, MAX_PRODUCT_PHOTOS - existingCount);
  const errors: string[] = [];
  if (remaining === 0) {
    return {
      dataUrls: [],
      errors: [`Maximum ${MAX_PRODUCT_PHOTOS} photos allowed per product.`],
    };
  }

  const slice = files.slice(0, remaining);
  if (files.length > remaining) {
    errors.push(`Only ${remaining} more photo(s) can be added (max ${MAX_PRODUCT_PHOTOS} total).`);
  }

  // Keep per-image target tighter when uploading more photos so total stays well below 1 MB Firestore doc limit
  const plannedTotal = existingCount + slice.length;
  const targetPerImage = plannedTotal >= 6 ? 95_000 : plannedTotal >= 4 ? 115_000 : 140_000;

  const dataUrls: string[] = [];
  for (const file of slice) {
    try {
      const compressed = await compressProductImage(file, targetPerImage);
      dataUrls.push(compressed);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : `Failed to process "${file.name}".`);
    }
  }

  return { dataUrls, errors };
}
