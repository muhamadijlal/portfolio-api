import { z } from 'zod';
import { TECH_LOGO_KEYS } from '../constants/tech-logos.js';
import { CV_GROUP_VALUES, LIMITS } from './limits.js';
import { bool, boolDefault, issue, line, optEnum, optLine, optMultiline, strictObject } from './common.js';

const T = LIMITS.techStack;
const logoSchema = z
  .string({ error: 'Harus berupa teks' })
  .trim()
  .refine((v) => TECH_LOGO_KEYS.includes(v), 'Logo tidak dikenal; pilih salah satu kunci dari GET /api/admin/meta (techLogos)')
  .nullable()
  .default(null);

export function techStackSchema({ requireActive }) {
  return strictObject({
    name: line(T.name),
    logo: logoSchema,
    isActive: requireActive ? bool : boolDefault(false),
    showInSite: boolDefault(true),
    showInCv: boolDefault(false),
    cvGroup: optEnum(CV_GROUP_VALUES),
    cvRowLabel: optLine(T.cvRowLabel),
    cvRowText: optMultiline(T.cvRowText),
  }).superRefine((v, ctx) => {
    if (!v.showInSite && !v.showInCv) issue(ctx, 'showInSite', 'Baris harus tampil di situs, di CV, atau keduanya');
    if (v.showInSite && v.logo === null) issue(ctx, 'logo', 'Logo wajib untuk baris yang tampil di situs');
    if (v.showInCv) {
      if (v.cvGroup === null) issue(ctx, 'cvGroup', 'Wajib diisi untuk baris yang tampil di CV');
      if (v.cvRowText === null) issue(ctx, 'cvRowText', 'Wajib diisi untuk baris yang tampil di CV');
    }
  });
}
export const techStackCreateSchema = techStackSchema({ requireActive: false });
export const techStackUpdateSchema = techStackSchema({ requireActive: true });
