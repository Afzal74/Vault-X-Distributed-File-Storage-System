const crypto = require('node:crypto');
const path = require('node:path');

const env = require('../config/env');
const prisma = require('../lib/prisma');
const s3 = require('../lib/s3');
const { ApiError } = require('../middleware/error');

/** Namespacing by owner keeps one user's objects out of another's prefix. */
function buildStorageKey(ownerId, originalName) {
  const ext = path.extname(originalName).toLowerCase().slice(0, 16);
  return `users/${ownerId}/${crypto.randomUUID()}${ext}`;
}

function toPublicShape(file) {
  return {
    id: file.id,
    originalName: file.originalName,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    checksum: file.checksum,
    createdAt: file.createdAt,
  };
}

async function store({ ownerId, file }) {
  const checksum = crypto.createHash('sha256').update(file.buffer).digest('hex');
  const storageKey = buildStorageKey(ownerId, file.originalname);

  await s3.putObject({
    key: storageKey,
    body: file.buffer,
    contentType: file.mimetype,
    checksum,
  });

  try {
    const record = await prisma.file.create({
      data: {
        storageKey,
        originalName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        checksum,
        ownerId,
      },
    });
    return toPublicShape(record);
  } catch (err) {
    // The bytes are already in the bucket; without this the object would be
    // unreferenced and unreachable forever.
    await s3.deleteObject({ key: storageKey }).catch(() => {});
    throw err;
  }
}

async function list({ ownerId, limit, cursor }) {
  const rows = await prisma.file.findMany({
    where: { ownerId },
    orderBy: { createdAt: 'desc' },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;

  return {
    files: page.map(toPublicShape),
    nextCursor: hasMore ? page[page.length - 1].id : null,
  };
}

/**
 * Loads a file the caller is allowed to touch. Owners reach their own files;
 * admins reach any. Anyone else gets 404 rather than 403, so the API does not
 * confirm that an id exists.
 */
async function findAccessible({ id, user }) {
  const file = await prisma.file.findUnique({ where: { id } });

  if (!file) throw new ApiError(404, 'File not found');
  if (file.ownerId !== user.id && user.role !== 'ADMIN') {
    throw new ApiError(404, 'File not found');
  }

  return file;
}

async function getMetadata({ id, user }) {
  return toPublicShape(await findAccessible({ id, user }));
}

async function createDownloadUrl({ id, user }) {
  const file = await findAccessible({ id, user });
  const url = await s3.presignDownload({
    key: file.storageKey,
    downloadName: file.originalName,
  });

  return { url, expiresInSeconds: env.PRESIGNED_URL_TTL_SECONDS };
}

async function remove({ id, user }) {
  const file = await findAccessible({ id, user });

  // Drop the object first: a failed S3 delete must not leave the row gone and
  // the bytes billable.
  await s3.deleteObject({ key: file.storageKey });
  await prisma.file.delete({ where: { id: file.id } });
}

module.exports = {
  store,
  list,
  getMetadata,
  createDownloadUrl,
  remove,
  buildStorageKey,
  toPublicShape,
};
