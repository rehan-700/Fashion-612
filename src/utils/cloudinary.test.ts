import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isBase64ImageUrl,
  isCloudinaryUrl,
  isValidCloudinaryCloudName,
  isValidCloudinaryPreset,
  optimizeCloudinaryUrl,
  resolveCloudinaryConfig,
} from './cloudinary';

test('resolveCloudinaryConfig validates cloud name and unsigned upload preset', () => {
  assert.equal(isValidCloudinaryCloudName('fashion612'), true);
  assert.equal(isValidCloudinaryCloudName('dabc-123_x'), true);
  assert.equal(isValidCloudinaryCloudName('bad name!'), false);
  assert.equal(isValidCloudinaryPreset('fashion612_uploads'), true);
  assert.equal(isValidCloudinaryPreset(''), false);

  const cfg = resolveCloudinaryConfig({
    cloudinaryCloudName: '  mycloud123 ',
    cloudinaryUploadPreset: ' f612_unsigned ',
  });
  assert.equal(cfg.configured, true);
  assert.equal(cfg.cloudName, 'mycloud123');
  assert.equal(cfg.uploadPreset, 'f612_unsigned');

  const empty = resolveCloudinaryConfig({});
  assert.equal(empty.configured, false);
});

test('optimizeCloudinaryUrl injects responsive transforms once and leaves other URLs intact', () => {
  const raw =
    'https://res.cloudinary.com/fashion612/image/upload/v1735000000/fashion612/products/polo.jpg';
  assert.equal(isCloudinaryUrl(raw), true);
  assert.equal(
    optimizeCloudinaryUrl(raw, { width: 500 }),
    'https://res.cloudinary.com/fashion612/image/upload/f_auto,q_auto,w_500,c_limit/v1735000000/fashion612/products/polo.jpg'
  );

  // Already transformed — must not double-insert transforms
  const already =
    'https://res.cloudinary.com/fashion612/image/upload/f_auto,q_auto,w_1200,c_limit/v1735000000/polo.jpg';
  assert.equal(optimizeCloudinaryUrl(already, { width: 500 }), already);

  // Non-Cloudinary URLs and base64 untouched
  const other = 'https://example.com/photo.jpg';
  assert.equal(isCloudinaryUrl(other), false);
  assert.equal(optimizeCloudinaryUrl(other, { width: 500 }), other);

  const b64 = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4';
  assert.equal(isBase64ImageUrl(b64), true);
  assert.equal(optimizeCloudinaryUrl(b64, { width: 500 }), b64);
});
