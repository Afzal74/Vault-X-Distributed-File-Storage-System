const bcrypt = require('bcryptjs');
const { z } = require('zod');

const prisma = require('../lib/prisma');
const { signToken } = require('../middleware/auth');
const { ApiError } = require('../middleware/error');

const BCRYPT_ROUNDS = 12;

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

function parseCredentials(body) {
  const result = credentialsSchema.safeParse(body);
  if (!result.success) {
    throw new ApiError(422, 'Validation failed', result.error.flatten().fieldErrors);
  }
  return result.data;
}

async function register(req, res) {
  const { email, password } = parseCredentials(req.body);

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new ApiError(409, 'Email already registered');

  const user = await prisma.user.create({
    data: { email, passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS) },
  });

  res.status(201).json({
    user: { id: user.id, email: user.email, role: user.role },
    token: signToken(user),
  });
}

async function login(req, res) {
  const { email, password } = parseCredentials(req.body);

  const user = await prisma.user.findUnique({ where: { email } });

  // Compare unconditionally against a dummy hash when the user is absent, so
  // response time does not reveal whether the email exists.
  const hash = user ? user.passwordHash : '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinv';
  const ok = await bcrypt.compare(password, hash);

  if (!user || !ok) throw new ApiError(401, 'Invalid email or password');

  res.json({
    user: { id: user.id, email: user.email, role: user.role },
    token: signToken(user),
  });
}

async function me(req, res) {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { id: true, email: true, role: true, createdAt: true },
  });

  if (!user) throw new ApiError(404, 'User not found');
  res.json({ user });
}

module.exports = { register, login, me };
