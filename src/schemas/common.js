import { z } from 'zod';

// Primitif Zod bersama untuk semua schema admin. Semua teks di-trim, dibatasi panjang,
// dan bebas karakter kontrol (NUL membuat PostgreSQL gagal, jadi ditolak di sini).
export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// Hanya berkas hasil upload server sendiri (BE-6): /uploads/<uuid>.webp
export const UPLOAD_URL_RE = /^\/uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;
const CTL_LINE = /[\u0000-\u001F\u007F]/;
const CTL_MULTI = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

export const err = (typeLabel) => (iss) => (iss.input === undefined ? 'Wajib diisi' : `Harus berupa ${typeLabel}`);

export const strictObject = (shape) => z.object(shape, { error: 'Body harus berupa objek JSON' }).strict();

const base = (max, min, multiline) =>
  z
    .string({ error: err('teks') })
    .trim()
    .min(min, 'Wajib diisi')
    .max(max, `Maksimal ${max} karakter`)
    .refine((v) => !(multiline ? CTL_MULTI : CTL_LINE).test(v), 'Mengandung karakter kontrol yang tidak diizinkan');

// Teks satu baris, wajib.
export const line = (max) => base(max, 1, false);
// Teks banyak baris (textarea), wajib.
export const multiline = (max) => base(max, 1, true);
// Opsional: kosong ("") atau null -> null; tidak dikirim -> null (PUT adalah penggantian penuh).
export const optLine = (max) =>
  base(max, 0, false).transform((v) => (v === '' ? null : v)).nullable().default(null);
export const optMultiline = (max) =>
  base(max, 0, true).transform((v) => (v === '' ? null : v)).nullable().default(null);

export const slug = (max) =>
  z
    .string({ error: err('teks') })
    .trim()
    .min(1, 'Wajib diisi')
    .max(max, `Maksimal ${max} karakter`)
    .regex(SLUG_RE, 'Hanya huruf kecil, angka, dan tanda hubung tunggal (contoh: slug-saya)');
export const optSlug = (max) => slug(max).nullable().default(null);

export const uploadUrl = z
  .string({ error: err('teks') })
  .trim()
  .regex(UPLOAD_URL_RE, 'Harus berupa URL gambar hasil upload server ini (/uploads/<uuid>.webp)');
export const optUploadUrl = uploadUrl.nullable().default(null);

// http(s) absolut; tanpa kredensial di URL.
export const httpUrl = (max) =>
  z
    .string({ error: err('teks') })
    .trim()
    .min(1, 'Wajib diisi')
    .max(max, `Maksimal ${max} karakter`)
    .refine((v) => {
      try {
        const u = new URL(v);
        return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password;
      } catch {
        return false;
      }
    }, 'Harus URL http:// atau https:// yang valid (tanpa username/password)');

export const bool = z.boolean({ error: err('true/false') });
export const boolDefault = (v) => z.boolean({ error: err('true/false') }).default(v);

export const enumOf = (values) =>
  z.enum(values, { error: () => `Harus salah satu dari: ${values.join(', ')}` });
export const optEnum = (values) => enumOf(values).nullable().default(null);

export const intId = z.number({ error: err('bilangan bulat') }).int('Harus bilangan bulat').positive('Harus bilangan bulat positif').max(2147483647);

// Array teks satu baris; item di-trim, tidak boleh kosong. Tidak dikirim -> [].
export const lineArray = (itemMax, max, { min = 0 } = {}) => {
  let a = z.array(line(itemMax), { error: err('daftar') }).max(max, `Maksimal ${max} item`);
  if (min > 0) a = a.min(min, `Minimal ${min} item`);
  return min > 0 ? a : a.default([]);
};
export const multilineArray = (itemMax, max) =>
  z.array(multiline(itemMax), { error: err('daftar') }).max(max, `Maksimal ${max} item`).default([]);

export function issue(ctx, path, message) {
  ctx.addIssue({ code: 'custom', path: [path].flat(), message });
}
