import { Router } from 'express';
import { authRoutes } from './auth.routes.js';
import { healthRoutes } from './health.routes.js';
import { publicRoutes } from './public.routes.js';

export const routes = Router();

routes.use('/health', healthRoutes);
routes.use('/api/auth', authRoutes); // BE-2
routes.use('/api', publicRoutes); // BE-3: endpoint publik read-only
