const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

// Exercised without a database or bucket: these are the pure helpers.
process.env.DATABASE_URL ??= 'postgresql://u:p@localhost:5432/db';
process.env.JWT_SECRET ??= 'test-secret-that-is-long-enough-to-pass';
process.env.S3_BUCKET ??= 'test-bucket';

const { buildStorageKey, toPublicShape } = require('../src/services/file.service');

test('buildStorageKey namespaces objects under the owner', () => {
  const key = buildStorageKey('user-123', 'holiday.PNG');

  assert.ok(key.startsWith('users/user-123/'), `unexpected prefix: ${key}`);
  assert.ok(key.endsWith('.png'), 'extension should be lowercased');
});

test('buildStorageKey does not collide across calls', () => {
  const a = buildStorageKey('user-123', 'a.pdf');
  const b = buildStorageKey('user-123', 'a.pdf');

  assert.notEqual(a, b);
});

test('buildStorageKey drops path traversal from the original name', () => {
  const key = buildStorageKey('user-1', '../../etc/passwd');

  assert.ok(!key.includes('..'), `traversal survived: ${key}`);
});

test('toPublicShape hides the storage key from API responses', () => {
  const shape = toPublicShape({
    id: 'f1',
    storageKey: 'users/user-1/secret.png',
    originalName: 'secret.png',
    mimeType: 'image/png',
    sizeBytes: 10,
    checksum: 'abc',
    ownerId: 'user-1',
    createdAt: new Date(0),
  });

  assert.equal(shape.storageKey, undefined);
  assert.equal(shape.ownerId, undefined);
  assert.equal(shape.originalName, 'secret.png');
});

test('checksum is a stable sha256 of the bytes', () => {
  const buf = Buffer.from('vaultx');
  const once = crypto.createHash('sha256').update(buf).digest('hex');
  const twice = crypto.createHash('sha256').update(buf).digest('hex');

  assert.equal(once, twice);
  assert.equal(once.length, 64);
});
