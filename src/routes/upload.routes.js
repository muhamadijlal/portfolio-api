import express, { Router } from 'express';
import { UPLOADS_DIR } from '../config/uploads.js';
import { uploadController } from '../controllers/upload.controller.js';
import { adminGuard } from '../middlewares/auth.middleware.js';
import { singleImageUpload } from '../middlewares/upload.middleware.js';

// POST /api/admin/uploads (admin). Limit sendiri: multer 5 MB (bukan BODY_LIMIT JSON).
export const uploadRoutes = Router();
uploadRoutes.post('/', adminGuard, singleImageUpload, uploadController.create);

// GET /uploads/<uuid>.webp (publik). Hanya nama berpola UUID.webp; tanpa listing direktori.
export const uploadsStatic = Router();
uploadsStatic.use((req, res, next) => {
  if (!['GET', 'HEAD'].includes(req.method)) return next();
  if (!/^\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.webp$/.test(req.path)) return next('router');
  next();
});
uploadsStatic.use(
  express.static(UPLOADS_DIR, {
    index: false,
    dotfiles: 'ignore',
    redirect: false,
    maxAge: '30d',
    immutable: true,
    setHeaders(res) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'); // frontend di domain lain
    },
  }),
);
