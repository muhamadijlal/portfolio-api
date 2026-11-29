import multer from 'multer';
import { MAX_UPLOAD_BYTES } from '../config/uploads.js';
import { AppError } from '../utils/app-error.js';

// Memory storage: file diproses (sharp) lalu ditulis sendiri; tidak ada nama dari klien di disk.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 0, parts: 2 },
}).single('file');

// Petakan error multer ke format error standar.
function mapError(err) {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', 'Ukuran berkas melebihi 5 MB', { file: ['Maksimal 5 MB'] });
  }
  const messages = {
    LIMIT_UNEXPECTED_FILE: 'Gunakan tepat satu berkas pada field "file"',
    LIMIT_FILE_COUNT: 'Hanya satu berkas per request',
    LIMIT_FIELD_COUNT: 'Field tambahan tidak diizinkan',
    LIMIT_PART_COUNT: 'Terlalu banyak bagian pada request',
  };
  return AppError.validation({ file: [messages[err.code] ?? 'Upload tidak valid'] });
}

export function singleImageUpload(req, res, next) {
  upload(req, res, (err) => {
    if (err) {
      // Body multipart rusak (boundary salah dsb.) -> 400 daripada 500.
      return next(err instanceof multer.MulterError ? mapError(err) : AppError.badRequest('Body multipart tidak valid'));
    }
    if (!req.file) return next(AppError.validation({ file: ['Berkas wajib diunggah pada field "file"'] }));
    next();
  });
}
