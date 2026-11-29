import { rateLimit } from 'express-rate-limit';
import { AppError } from '../utils/app-error.js';
import { ACCESS_COOKIE } from '../utils/auth-cookies.js';
import { verifyAccessToken } from '../utils/tokens.js';
import { csrfProtection } from './csrf.middleware.js';

// env disuntik lewat app.locals.env (diset di createApp) agar router bisa statis dan mudah dites.
export const csrfGuard = (req, res, next) => csrfProtection(req.app.locals.env)(req, res, next);

// 401 bila cookie access token tidak ada/tidak valid/kedaluwarsa. Mengisi req.user = { id, role }.
export function authenticate(req, _res, next) {
  const token = req.cookies?.access_token;
  if (!token) return next(AppError.unauthorized());
  try {
    const payload = verifyAccessToken(token, req.app.locals.env.jwt);
    req.user = { id: payload.sub, role: payload.role };
    next();
  } catch (err) {
    next(err);
  }
}

// 403 bila role user tidak termasuk daftar. Dipasang setelah authenticate.
export const authorize =
  (...roles) =>
  (req, _res, next) =>
    req.user && roles.includes(req.user.role) ? next() : next(AppError.forbidden());

// Pasang di SEMUA route admin: CSRF (metode pengubah data) -> authenticate -> authorize('ADMIN').
export const adminGuard = [csrfGuard, authenticate, authorize('ADMIN')];

// Limiter dibuat malas per app agar memakai env app tersebut (dan store terpisah di tes).
// Hanya respons gagal (>= 400) yang dihitung; login sukses tidak menambah hitungan.
function lazyLimiter(key) {
  return (req, res, next) => {
    const { locals } = req.app;
    locals[key] ??= rateLimit({
      windowMs: locals.env.loginRateLimit.windowMs,
      limit: locals.env.loginRateLimit.max,
      skipSuccessfulRequests: true,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      validate: { creationStack: false }, // sengaja dibuat malas per app (lihat komentar di atas)
      handler: (_rq, rs, nx) => {
        rs.set('Retry-After', String(Math.ceil(locals.env.loginRateLimit.windowMs / 1000)));
        nx(new AppError(429, 'RATE_LIMITED', 'Terlalu banyak percobaan. Coba lagi nanti.'));
      },
    });
    locals[key](req, res, next);
  };
}
export const loginRateLimiter = lazyLimiter('_loginLimiter');
export const passwordRateLimiter = lazyLimiter('_passwordLimiter');
