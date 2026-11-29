import { cvQuerySchema } from '../schemas/cv.schema.js';
import { cvService } from '../services/cv.service.js';
import { getCvPdfRenderer } from '../services/cv-pdf.service.js';
import { parseWith } from '../utils/validate.js';

export const CV_FILENAME = 'Muhamad-Haidar-Ijlal-CV.pdf';

// Dependensi disuntik agar mudah dites (data CV dan renderer palsu).
export function createCvController({ cv = cvService, getRenderer = getCvPdfRenderer } = {}) {
  return {
    // Validasi query lebih dulu; req.cvVariant dipakai guard route.
    parseVariant(req, _res, next) {
      req.cvVariant = parseWith(cvQuerySchema, req.query).variant ?? 'public';
      next();
    },
    async download(req, res) {
      const variant = req.cvVariant;
      const data = await cv.buildCvData({ variant }); // CV_INCOMPLETE (409) dilempar di sini
      let result;
      try {
        result = await getRenderer(req.app.locals.env).renderPdf(data);
      } catch (err) {
        if (err.retryAfter) res.set('Retry-After', String(err.retryAfter));
        throw err;
      }
      // Varian full memuat telepon: jangan pernah di-cache. Varian publik: boleh disimpan tapi wajib revalidasi.
      res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${CV_FILENAME}"`,
        'Content-Length': String(result.pdf.length),
        'Cache-Control': variant === 'full' ? 'no-store' : 'no-cache',
        'X-CV-Pages': String(result.pages),
      });
      res.send(result.pdf);
    },
  };
}
