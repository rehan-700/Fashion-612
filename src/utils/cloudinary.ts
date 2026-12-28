import { StorePublicConfig } from '../types';

export interface CloudinaryConfig {
  cloudName: string;
  uploadPreset: string;
  configured: boolean;
}

const CLOUD_NAME_RE = /^[a-z0-9_-]{2,64}$/i;
const PRESET_RE = /^[a-zA-Z0-9._-]{2,80}$/;

function readEnv(key: string): string {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, unknown> })?.env;
    const val = metaEnv?.[key];
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

export function isValidCloudinaryCloudName(name?: string): boolean {
  return CLOUD_NAME_RE.test((name || '').trim());
}

export function isValidCloudinaryPreset(preset?: string): boolean {
  return PRESET_RE.test((preset || '').trim());
}

/**
 * Resolves Cloudinary settings from storeConfig/public first, falling back to
 * optional VITE_CLOUDINARY_* env vars. Never uses or exposes an API secret.
 */
export function resolveCloudinaryConfig(
  storeConfig?: Pick<StorePublicConfig, 'cloudinaryCloudName' | 'cloudinaryUploadPreset'> | null
): CloudinaryConfig {
  const rawCloud = (
    storeConfig?.cloudinaryCloudName ||
    readEnv('VITE_CLOUDINARY_CLOUD_NAME') ||
    ''
  ).trim();
  const rawPreset = (
    storeConfig?.cloudinaryUploadPreset ||
    readEnv('VITE_CLOUDINARY_UPLOAD_PRESET') ||
    ''
  ).trim();
  const cloudName = isValidCloudinaryCloudName(rawCloud) ? rawCloud : '';
  const uploadPreset = isValidCloudinaryPreset(rawPreset) ? rawPreset : '';
  return {
    cloudName,
    uploadPreset,
    configured: Boolean(cloudName && uploadPreset),
  };
}

export function isBase64ImageUrl(url?: string): boolean {
  return /^data:image\/(jpeg|jpg|png|webp);base64,/i.test((url || '').trim());
}

export function isCloudinaryUrl(url?: string): boolean {
  const trimmed = (url || '').trim();
  return /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//i.test(trimmed);
}

/**
 * Adds automatic format (WebP/AVIF), smart quality, and max-width resizing to
 * Cloudinary URLs so mobile phones load tiny fast images without affecting quality.
 * Non-Cloudinary URLs, local paths, and base64 images are returned unchanged.
 */
export function optimizeCloudinaryUrl(
  url: string | undefined,
  options: { width?: number; quality?: 'auto' | 'auto:eco' | 'auto:good' } = {}
): string {
  const raw = (url || '').trim();
  if (!raw || !isCloudinaryUrl(raw)) return url || '';

  const marker = '/image/upload/';
  const idx = raw.indexOf(marker);
  if (idx < 0) return raw;

  const prefix = raw.slice(0, idx + marker.length);
  const rest = raw.slice(idx + marker.length);

  // Skip if URL already contains an explicit transform segment (e.g. w_500, f_auto, q_auto)
  const firstSegment = rest.split('/')[0] || '';
  if (
    !firstSegment.startsWith('v') &&
    /(^|,)(f_|q_|w_|h_|c_|dpr_)/.test(firstSegment)
  ) {
    return raw;
  }

  const transforms = ['f_auto', `q_${options.quality || 'auto'}`];
  if (options.width && options.width > 0) {
    transforms.push(`w_${Math.round(options.width)}`, 'c_limit');
  }

  return `${prefix}${transforms.join(',')}/${rest}`;
}

/**
 * Uploads a File, Blob, or data URL image directly to Cloudinary using an
 * unsigned upload preset (no API secret required). Returns the HTTPS secure_url.
 */
export async function uploadImageToCloudinary(
  source: File | Blob | string,
  config: CloudinaryConfig,
  options?: { folder?: string }
): Promise<string> {
  if (!config.configured || !config.cloudName || !config.uploadPreset) {
    throw new Error('Cloudinary is not configured yet. Add your Cloud Name and Unsigned Upload Preset in Settings.');
  }

  const formData = new FormData();
  formData.append('file', source);
  formData.append('upload_preset', config.uploadPreset);
  if (options?.folder) {
    formData.append('folder', options.folder.replace(/^\/+|\/+$/g, '').slice(0, 80));
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/image/upload`;
  const response = await fetch(endpoint, {
    method: 'POST',
    body: formData,
  });

  let payload: { secure_url?: unknown; error?: { message?: unknown } } = {};
  try {
    payload = (await response.json()) as { secure_url?: unknown; error?: { message?: unknown } };
  } catch {
    // ignore json parse failure
  }

  if (!response.ok) {
    const serverMsg =
      typeof payload?.error?.message === 'string' ? payload.error.message : '';
    throw new Error(
      serverMsg
        ? `Cloudinary upload failed: ${serverMsg}`
        : `Cloudinary upload failed (HTTP ${response.status}). Check your Cloud Name and Unsigned Upload Preset.`
    );
  }

  const secureUrl = typeof payload?.secure_url === 'string' ? payload.secure_url.trim() : '';
  if (!secureUrl || !secureUrl.startsWith('https://')) {
    throw new Error('Cloudinary did not return a valid HTTPS image link.');
  }

  // Save the clean f_auto,q_auto base URL so every page loads optimized WebP/AVIF by default
  return optimizeCloudinaryUrl(secureUrl, { width: 1200 });
}
