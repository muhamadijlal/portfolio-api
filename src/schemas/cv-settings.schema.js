import { z } from 'zod';

const NO_CONTROL = /^[^\p{Cc}]+$/u; // tanpa karakter kontrol (termasuk newline: satu paragraf)
const text = (max) =>
  z
    .string()
    .trim()
    .min(1, 'Tidak boleh kosong')
    .max(max, `Maksimal ${max} karakter`)
    .regex(NO_CONTROL, 'Mengandung karakter tidak valid');

// Longgar soal format (+62 812-3456-7890, (021) 555 0000), ketat soal karakter dan panjang.
const phone = z
  .string()
  .trim()
  .min(7, 'Minimal 7 karakter')
  .max(20, 'Maksimal 20 karakter')
  .regex(/^\+?[0-9][0-9 ()\-.]*$/, 'Hanya angka, spasi, +, -, ., dan tanda kurung')
  .refine((v) => v.replace(/\D/g, '').length >= 7, 'Minimal 7 digit');

export const MAX_LANGUAGES = 10;

// PATCH parsial: minimal satu field; null mengosongkan field (languages dikosongkan dengan []).
export const updateCvSettingsSchema = z
  .object({
    cvSummary: text(1200).nullable(),
    cvLocation: text(120).nullable(),
    cvLanguages: z
      .array(text(40))
      .max(MAX_LANGUAGES, `Maksimal ${MAX_LANGUAGES} bahasa`)
      .refine((a) => new Set(a.map((x) => x.toLowerCase())).size === a.length, 'Nama bahasa tidak boleh duplikat'),
    phone: phone.nullable(),
  })
  .partial()
  .strict()
  .refine((o) => Object.keys(o).length > 0, { message: 'Minimal satu field harus diisi' });
