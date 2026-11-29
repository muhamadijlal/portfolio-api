import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';
import { MAX_IMAGE_DIMENSION, MAX_INPUT_PIXELS, UPLOAD_URL_PREFIX, UPLOADS_DIR } from '../config/uploads.js';
import { AppError } from '../utils/app-error.js';

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

// Tipe ditentukan dari magic bytes, bukan nama/MIME dari klien. Hasil selalu WebP baru
// (re-encode membuang EXIF/metadata dan payload tersembunyi), nama UUID acak.
export const uploadService = {
  async saveImage(buffer, dir = UPLOADS_DIR) {
    const type = await fileTypeFromBuffer(buffer);
    if (!type) throw AppError.validation({ file: ['Berkas bukan gambar yang valid'] });
    if (!ALLOWED_MIME.has(type.mime)) {
      throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Tipe berkas tidak didukung (hanya JPG, PNG, WebP)', {
        file: [`Tipe ${type.mime} tidak didukung`],
      });
    }

    let output;
    try {
      output = await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' })
        .rotate() // terapkan orientasi EXIF sebelum metadata dibuang
        .resize({ width: MAX_IMAGE_DIMENSION, height: MAX_IMAGE_DIMENSION, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
    } catch {
      throw AppError.validation({ file: ['Berkas gambar rusak atau dimensinya terlalu besar'] });
    }

    const name = `${randomUUID()}.webp`;
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, name), output, { flag: 'wx' });
    return { url: `${UPLOAD_URL_PREFIX}/${name}` };
  },
};
