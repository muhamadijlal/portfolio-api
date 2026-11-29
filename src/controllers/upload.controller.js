import { uploadService } from '../services/upload.service.js';
import { ok } from '../utils/response.js';

export const uploadController = {
  create: async (req, res) => {
    const data = await uploadService.saveImage(req.file.buffer);
    res.status(201);
    ok(res, data);
  },
};
