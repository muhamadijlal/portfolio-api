import { z } from 'zod';

// bcrypt hanya memakai 72 byte pertama password; tolak yang lebih panjang daripada memotong diam-diam.
const MAX_PASSWORD_BYTES = 72;
export const MIN_PASSWORD_LENGTH = 12;

const withinBcryptLimit = (v) => Buffer.byteLength(v, 'utf8') <= MAX_PASSWORD_BYTES;

export const newPasswordSchema = z
  .string({ error: 'Wajib diisi' })
  .min(MIN_PASSWORD_LENGTH, `Minimal ${MIN_PASSWORD_LENGTH} karakter`)
  .refine(withinBcryptLimit, `Maksimal ${MAX_PASSWORD_BYTES} byte`);

export const loginSchema = z
  .object({
    email: z.string({ error: 'Wajib diisi' }).trim().toLowerCase().min(1, 'Wajib diisi').max(254, 'Terlalu panjang'),
    // Password login tidak ditrim dan tidak dicek kekuatan; hanya batas panjang.
    password: z
      .string({ error: 'Wajib diisi' })
      .min(1, 'Wajib diisi')
      .refine(withinBcryptLimit, `Maksimal ${MAX_PASSWORD_BYTES} byte`),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string({ error: 'Wajib diisi' })
      .min(1, 'Wajib diisi')
      .refine(withinBcryptLimit, `Maksimal ${MAX_PASSWORD_BYTES} byte`),
    newPassword: newPasswordSchema,
  })
  .strict()
  .refine((v) => v.currentPassword !== v.newPassword, {
    path: ['newPassword'],
    message: 'Password baru harus berbeda dari password lama',
  });
