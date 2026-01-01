const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
} = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

const env = require('../config/env');

const client = new S3Client({
  region: env.AWS_REGION,
  // A custom endpoint means an S3-compatible server (MinIO) rather than AWS.
  // Those address buckets by path, not by virtual host.
  ...(env.S3_ENDPOINT
    ? { endpoint: env.S3_ENDPOINT, forcePathStyle: true }
    : {}),
  ...(env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY
    ? {
        credentials: {
          accessKeyId: env.AWS_ACCESS_KEY_ID,
          secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
        },
      }
    : {}),
});

async function putObject({ key, body, contentType, checksum }) {
  await client.send(
    new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
      // Surfaces the integrity hash on the object itself, not just in Postgres.
      Metadata: { 'sha256-checksum': checksum },
      ServerSideEncryption: 'AES256',
    })
  );
}

/**
 * Issues a short-lived download URL so file bytes never flow through the API
 * process. The client fetches straight from S3.
 */
function presignDownload({ key, downloadName }) {
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
      ResponseContentDisposition: `attachment; filename="${encodeURIComponent(downloadName)}"`,
    }),
    { expiresIn: env.PRESIGNED_URL_TTL_SECONDS }
  );
}

async function deleteObject({ key }) {
  await client.send(
    new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key })
  );
}

async function checkBucketReachable() {
  await client.send(new HeadBucketCommand({ Bucket: env.S3_BUCKET }));
}

module.exports = {
  putObject,
  presignDownload,
  deleteObject,
  checkBucketReachable,
};
