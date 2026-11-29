import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Folder upload di root proyek (di-gitignore); URL publiknya /uploads/<uuid>.webp.
export const UPLOADS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../uploads');
export const UPLOAD_URL_PREFIX = '/uploads';
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGE_DIMENSION = 2560; // sisi terpanjang hasil, tanpa pembesaran
export const MAX_INPUT_PIXELS = 40_000_000; // ~ 6300x6300; batas dekompresi sharp
