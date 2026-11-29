import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createCvController } from '../controllers/cv.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { AppError } from '../utils/app-error.js';

// Limiter dibuat malas per app (memakai env app tersebut; store terpisah di tes). Semua permintaan dihitung
// karena setiap permintaan sukses memicu render PDF yang mahal.
function cvRateLimiter(req, res, next) {
  const { locals } = req.app;
  const { max, windowMs } = locals.env.cv.rateLimit;
  locals._cvLimiter ??= rateLimit({
    windowMs,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    validate: { creationStack: false },
    handler: (_rq, rs, nx) => {
      rs.set('Retry-After', String(Math.ceil(windowMs / 1000)));
      nx(new AppError(429, 'RATE_LIMITED', 'Terlalu banyak permintaan CV. Coba lagi nanti.'));
    },
  });
  locals._cvLimiter(req, res, next);
}

// Varian full hanya untuk admin yang login: authenticate -> authorize('ADMIN'). Publik langsung lanjut.
const adminForFull = (req, res, next) =>
  req.cvVariant === 'full' ? authenticate(req, res, (err) => (err ? next(err) : authorize('ADMIN')(req, res, next))) : next();

export function createCvRoutes(deps) {
  const c = createCvController(deps);
  const r = Router();
  r.get('/', cvRateLimiter, c.parseVariant, adminForFull, c.download);
  return r;
}

export const cvRoutes = createCvRoutes();
