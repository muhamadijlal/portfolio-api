import { Router } from 'express';
import { authRoutes } from './auth.routes.js';
import { healthRoutes } from './health.routes.js';
import { publicRoutes } from './public.routes.js';
import { adminRoutes } from './admin.routes.js';
import { cvRoutes } from './cv.routes.js';
import { cvSettingsRoutes } from './cv-settings.routes.js';
import { uploadRoutes, uploadsStatic } from './upload.routes.js';

export const routes = Router();

routes.use('/health', healthRoutes);
routes.use('/api/auth', authRoutes); // BE-2
routes.use('/api/cv', cvRoutes); // BE-10b: PDF CV (publik; ?variant=full khusus admin)
routes.use('/api', publicRoutes); // BE-3: endpoint publik read-only
routes.use('/uploads', uploadsStatic); // BE-6
routes.use('/api/admin/uploads', uploadRoutes); // BE-6
routes.use('/api/admin/cv-settings', cvSettingsRoutes); // BE-8
routes.use('/api/admin', adminRoutes); // BE-4: CRUD konten admin (guard per prefix)
