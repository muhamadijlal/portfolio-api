import { Router } from 'express';
import { authController as c } from '../controllers/auth.controller.js';
import {
  authenticate,
  authorize,
  csrfGuard,
  loginRateLimiter,
  passwordRateLimiter,
} from '../middlewares/auth.middleware.js';

// Express 5 meneruskan error handler async ke errorHandler otomatis.
export const authRoutes = Router();

authRoutes.use(csrfGuard); // hanya berlaku untuk metode pengubah data
authRoutes.post('/login', loginRateLimiter, c.login);
authRoutes.post('/refresh', c.refresh);
authRoutes.post('/logout', c.logout);
authRoutes.get('/me', authenticate, authorize('ADMIN'), c.me);
authRoutes.post('/change-password', authenticate, authorize('ADMIN'), passwordRateLimiter, c.changePassword);
