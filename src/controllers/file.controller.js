const { z } = require('zod');

const fileService = require('../services/file.service');
const { ApiError } = require('../middleware/error');

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().uuid().optional(),
});

const idParamSchema = z.object({ id: z.string().uuid('Invalid file id') });

function parseId(params) {
  const result = idParamSchema.safeParse(params);
  if (!result.success) throw new ApiError(400, 'Invalid file id');
  return result.data.id;
}

async function upload(req, res) {
  if (!req.file) throw new ApiError(400, 'Expected a file in the "file" field');

  const file = await fileService.store({ ownerId: req.user.id, file: req.file });
  res.status(201).json({ file });
}

async function list(req, res) {
  const result = listQuerySchema.safeParse(req.query);
  if (!result.success) {
    throw new ApiError(422, 'Invalid query', result.error.flatten().fieldErrors);
  }

  res.json(await fileService.list({ ownerId: req.user.id, ...result.data }));
}

async function getOne(req, res) {
  const file = await fileService.getMetadata({
    id: parseId(req.params),
    user: req.user,
  });
  res.json({ file });
}

async function download(req, res) {
  const result = await fileService.createDownloadUrl({
    id: parseId(req.params),
    user: req.user,
  });
  res.json(result);
}

async function remove(req, res) {
  await fileService.remove({ id: parseId(req.params), user: req.user });
  res.status(204).send();
}

module.exports = { upload, list, getOne, download, remove };
