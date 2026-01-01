require('dotenv').config();

const { z } = require('zod');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('1h'),

  AWS_REGION: z.string().default('ap-south-1'),
  S3_BUCKET: z.string().min(1, 'S3_BUCKET is required'),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  // Set only when pointing at an S3-compatible endpoint such as MinIO.
  S3_ENDPOINT: z.string().url().optional().or(z.literal('')),

  MAX_FILE_SIZE_BYTES: z.coerce.number().int().positive().default(25 * 1024 * 1024),
  PRESIGNED_URL_TTL_SECONDS: z.coerce.number().int().positive().default(300),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  // Fail at boot rather than at the first request that needs the value.
  console.error(`Invalid environment configuration:\n${details}`);
  process.exit(1);
}

module.exports = Object.freeze(parsed.data);
