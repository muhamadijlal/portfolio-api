import { AppError } from '../utils/app-error.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Mitigasi CSRF (Q38) untuk cookie auth: request yang mengubah data wajib
// (1) header X-Requested-With: XMLHttpRequest (kustom -> memicu preflight CORS, tidak bisa dikirim form lintas-situs)
// (2) Origin (atau Referer bila Origin tidak ada) sama dengan FRONTEND_URL.
// Dipasang oleh BE-2 pada route admin/auth.
export function csrfProtection({ frontendUrl }) {
  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();

    if (!req.get('x-requested-with')) {
      return next(new AppError(403, 'CSRF_REJECTED', 'Header X-Requested-With wajib ada'));
    }

    let origin = req.get('origin');
    if (!origin && req.get('referer')) {
      try {
        origin = new URL(req.get('referer')).origin;
      } catch {
        origin = undefined;
      }
    }
    if (origin !== frontendUrl) {
      return next(new AppError(403, 'CSRF_REJECTED', 'Origin tidak diizinkan'));
    }
    next();
  };
}
