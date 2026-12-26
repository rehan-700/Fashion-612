/**
 * Client-side gallery image optimizer for Fashion 612.
 *
 * Keeps fashion photos sharp & crisp (up to 1400px HD WebP/JPEG with high-quality
 * bicubic smoothing). Original bytes are preserved untouched when already compact.
 * Dynamically shares the Firestore 1 MB document budget across up to 7 photos.
 */

export const MAX_PRODUCT_PHOTOS = 7;
export const MIN_PRODUCT_PHOTOS = 1;
export const MAX_SINGLE_IMAGE_CHARS = 440_000;
/** Safe total budget for all base64 imageUrls in one product document (~820 KB leaving headroom for metadata/variants). */
export const MAX_TOTAL_PRODUCT_IMAGE_CHARS = 820_000;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_SOURCE_FILE_BYTES = 20 * 1024 * 1024; // 20 MB raw input cap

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
 * Optimizes a single gallery image file to a crisp, high-resolution raster data URI.
 * Preserves the original file untouched when it already fits within the target budget.
 */
export async function compressProductImage(
  file: File,
  maxTotalTargetChars = 320_000
): Promise<string> {
  const mime = file.type.toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(mime)) {
    throw new Error('Please upload JPG, PNG, or WebP photos only.');
  }
  if (file.size > MAX_SOURCE_FILE_BYTES) {
    throw new Error(`"${file.name}" is too large (max 20 MB before optimization).`);
  }

  const targetCap = Math.max(65_000, Math.min(MAX_SINGLE_IMAGE_CHARS, maxTotalTargetChars));
  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);

  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  if (!naturalW || !naturalH) {
    throw new Error('Image dimensions could not be read.');
  }

  // Zero quality loss: if the original photo is already compact enough and sane resolution, keep it verbatim!
  if (
    rawDataUrl.length <= targetCap &&
    rawDataUrl.length <= MAX_SINGLE_IMAGE_CHARS &&
    Math.max(naturalW, naturalH) <= 1800 &&
    /^data:image\/(jpeg|jpg|png|webp);base64,/.test(rawDataUrl)
  ) {
    return rawDataUrl;
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image optimization is not supported in this browser.');
  }

  // Start with HD resolution & high quality (WebP preserves far sharper detail per KB than JPEG)
  const attempts: Array<{ maxDim: number; quality: number; mime: 'image/webp' | 'image/jpeg' }> = [
    { maxDim: 1400, quality: 0.92, mime: 'image/webp' },
    { maxDim: 1280, quality: 0.90, mime: 'image/webp' },
    { maxDim: 1200, quality: 0.86, mime: 'image/webp' },
    { maxDim: 1080, quality: 0.82, mime: 'image/webp' },
    { maxDim: 1080, quality: 0.88, mime: 'image/jpeg' },
    { maxDim: 960, quality: 0.78, mime: 'image/webp' },
    { maxDim: 900, quality: 0.82, mime: 'image/jpeg' },
    { maxDim: 800, quality: 0.76, mime: 'image/webp' },
    { maxDim: 760, quality: 0.74, mime: 'image/jpeg' },
    { maxDim: 640, quality: 0.68, mime: 'image/jpeg' },
  ];

  let best = '';
  let smallest = '';
  for (const attempt of attempts) {
    const scale = Math.min(1, attempt.maxDim / Math.max(naturalW, naturalH));
    const width = Math.max(1, Math.round(naturalW * scale));
    const height = Math.max(1, Math.round(naturalH * scale));
    canvas.width = width;
    canvas.height = height;

    // Enable highest-quality browser resampling so downscaled fabric textures stay sharp
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // White background so transparent PNGs convert cleanly
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const encoded = canvas.toDataURL(attempt.mime, attempt.quality);
    if (!encoded.startsWith('data:image/')) continue;

    if (!smallest || encoded.length < smallest.length) {
      smallest = encoded;
    }
    best = encoded;
    if (encoded.length <= targetCap) {
      return encoded;
    }
  }

  if (best && best.length <= MAX_SINGLE_IMAGE_CHARS) {
    return best;
  }
  if (smallest && smallest.length <= MAX_SINGLE_IMAGE_CHARS) {
    return smallest;
  }

  throw new Error(
    `"${file.name}" could not be optimized within safe storage size. Please choose a smaller photo.`
  );
}

/**
 * Optimizes multiple selected files while dynamically sharing the Firestore document budget
 * so 1–3 photos stay ultra-crisp HD and up to 7 photos fit comfortably in one product record.
 */
export async function compressProductImages(
  files: File[],
  existingCount: number,
  existingImages: string[] = []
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

  // Compute remaining safe Firestore doc budget from existing photos already attached
  const usedChars = existingImages.reduce(
    (sum, src) => sum + (typeof src === 'string' && src.startsWith('data:image/') ? src.length : 0),
    0
  );
  let remainingBudget = Math.max(0, MAX_TOTAL_PRODUCT_IMAGE_CHARS - usedChars);

  const dataUrls: string[] = [];
  for (let i = 0; i < slice.length; i += 1) {
    const file = slice[i];
    const filesLeft = slice.length - i;
    // Share remaining doc budget evenly, giving single/pair uploads huge crisp HD headroom
    const perImageTarget = Math.min(
      MAX_SINGLE_IMAGE_CHARS,
      Math.max(80_000, Math.floor(remainingBudget / Math.max(1, filesLeft)))
    );
    if (remainingBudget < 55_000) {
      errors.push(`"${file.name}" skipped — product photo storage limit reached. Try fewer photos.`);
      break;
    }
    try {
      const compressed = await compressProductImage(file, perImageTarget);
      dataUrls.push(compressed);
      remainingBudget = Math.max(0, remainingBudget - compressed.length);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : `Failed to process "${file.name}".`);
    }
  }

  return { dataUrls, errors };
}

/**
 * Optimizes any number of gallery photos with NO count limit.
 * Each photo is stored in its own Firestore subcollection document
 * (/products/{productId}/gallery/{photoId}), so every single photo keeps full crisp HD quality
 * (up to 1400px WebP, ~380 KB target / 440 KB ceiling) without sharing one document's 1 MB budget.
 */
export async function compressGalleryImages(
  files: File[]
): Promise<{ dataUrls: string[]; errors: string[] }> {
  const dataUrls: string[] = [];
  const errors: string[] = [];

  for (const file of files) {
    try {
      const compressed = await compressProductImage(file, 380_000);
      dataUrls.push(compressed);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : `Failed to process "${file.name}".`);
    }
  }

  return { dataUrls, errors };
}
