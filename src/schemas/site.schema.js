import { z } from 'zod';
import { LIMITS, SOCIAL_KEY_VALUES } from './limits.js';
import { boolDefault, enumOf, httpUrl, issue, line, lineArray, multiline, strictObject, uploadUrl } from './common.js';

const S = LIMITS.site;
const K = LIMITS.socialLink;

const email = z
  .string({ error: (i) => (i.input === undefined ? 'Wajib diisi' : 'Harus berupa teks') })
  .trim()
  .max(S.email, `Maksimal ${S.email} karakter`)
  .pipe(z.email('Format email tidak valid'));

// Penanda **tebal** harus berpasangan (dipakai about_text).
const boldText = multiline(S.aboutText).refine(
  (v) => ((v.match(/\*\*/g) ?? []).length % 2 === 0),
  'Penanda ** tidak berpasangan',
);

// PATCH: kirim hanya field bagian yang disimpan (identitas / bio hero / about / potret). Minimal satu field.
// Telepon dan field cv_* BUKAN di sini (BE-8).
export const siteUpdateSchema = strictObject({
  brand: line(S.brand).optional(),
  fullName: line(S.fullName).optional(),
  role: line(S.role).optional(),
  roles: lineArray(S.roleItem, S.rolesMax, { min: 1 }).optional(),
  location: line(S.location).optional(),
  email: email.optional(),
  heroBio: multiline(S.heroBio).optional(),
  aboutText: boldText.optional(),
  portrait: uploadUrl.optional(),
  portraitLight: uploadUrl.optional(),
}).superRefine((v, ctx) => {
  if (Object.keys(v).length === 0) issue(ctx, '_', 'Kirim minimal satu field');
});

// href tautan sosial: key email -> mailto:alamat; lainnya -> http(s) absolut.
const MAILTO_RE = /^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/;
const urlHref = httpUrl(K.href);
export function socialHrefError(key, href) {
  if (key === 'email') return MAILTO_RE.test(href) ? null : 'Untuk key email, href harus berupa mailto:alamat@email';
  const r = urlHref.safeParse(href);
  return r.success ? null : r.error.issues[0].message;
}

const base = {
  label: line(K.label),
  href: z
    .string({ error: (i) => (i.input === undefined ? 'Wajib diisi' : 'Harus berupa teks') })
    .trim()
    .min(1, 'Wajib diisi')
    .max(K.href, `Maksimal ${K.href} karakter`),
  isActive: boolDefault(true),
};
export const socialLinkCreateSchema = strictObject({ key: enumOf(SOCIAL_KEY_VALUES), ...base }).superRefine((v, ctx) => {
  const m = socialHrefError(v.key, v.href);
  if (m) issue(ctx, 'href', m);
});
// key tidak bisa diubah; href dicek terhadap key di service.
export const socialLinkUpdateSchema = strictObject(base);
