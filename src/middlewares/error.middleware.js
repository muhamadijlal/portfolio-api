import { AppError } from '../utils/app-error.js';

export function notFoundHandler(req, _res, next) {
  next(AppError.notFound(`Rute ${req.method} ${req.path} tidak ditemukan`));
}

// Memetakan error pihak ketiga yang umum ke AppError; sisanya 500 tanpa membocorkan detail.
function normalize(err) {
  if (err instanceof AppError) return err;
  if (err?.type === 'entity.too.large' || err?.status === 413) {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', 'Ukuran body request melebihi batas');
  }
  if (err?.type === 'entity.parse.failed') {
    return new AppError(400, 'INVALID_JSON', 'Body bukan JSON yang valid');
  }
  return null;
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  const known = normalize(err);
  if (!known) console.error(err);
  const e = known ?? new AppError(500, 'INTERNAL_ERROR', 'Terjadi kesalahan pada server');
  const error = { code: e.code, message: e.message };
  if (e.details !== undefined) error.details = e.details;
  res.status(e.status).json({ success: false, error });
}
