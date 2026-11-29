import { Router } from 'express';
import { cvSettingsController } from '../controllers/cv-settings.controller.js';
import { adminGuard } from '../middlewares/auth.middleware.js';

export const cvSettingsRoutes = Router();
cvSettingsRoutes.use(adminGuard);
cvSettingsRoutes.get('/', cvSettingsController.get);
cvSettingsRoutes.patch('/', cvSettingsController.update);
