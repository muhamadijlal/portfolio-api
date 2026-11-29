import { updateCvSettingsSchema } from '../schemas/cv-settings.schema.js';
import { cvSettingsService } from '../services/cv-settings.service.js';
import { ok } from '../utils/response.js';
import { parseWith } from '../utils/validate.js';

export const cvSettingsController = {
  get: async (_req, res) => {
    res.set('Cache-Control', 'no-store'); // memuat telepon
    ok(res, await cvSettingsService.get());
  },
  update: async (req, res) => {
    const input = parseWith(updateCvSettingsSchema, req.body);
    res.set('Cache-Control', 'no-store');
    ok(res, await cvSettingsService.update(input));
  },
};
