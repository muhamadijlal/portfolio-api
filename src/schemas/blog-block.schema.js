import { z } from 'zod';
import { CODE_LANG_VALUES, LIMITS } from './limits.js';
import { enumOf, line, strictObject, uploadUrl, err } from './common.js';

// BE-4b: blok artikel. Discriminated union pada `type`; nama tipe sama dengan mock (Q33).
// Isi `code` adalah TEKS: disimpan apa adanya (tanpa trim, tanpa sanitasi HTML) dan tidak pernah
// diproses sebagai HTML; frontend merendernya sebagai teks.
const B = LIMITS.blog;

const codeText = z
  .string({ error: err('teks') })
  .max(B.codeBlock, `Maksimal ${B.codeBlock} karakter`)
  .refine((v) => v.trim().length > 0, 'Wajib diisi')
  .refine((v) => !/\u0000/.test(v), 'Mengandung karakter NUL yang tidak diizinkan');

// Format inline (marks): blok `p`, `quote`, dan item objek `list` boleh punya `marks` opsional.
// Offset `from`/`to` = indeks UTF-16 (string JS) pada `text` blok/item itu. Karena offset bergantung
// pada teks persis, blok/item BERMARKS tidak di-trim diam-diam: text wajib sudah rapi (tanpa spasi
// di tepi). Tanpa kunci `marks` = bentuk lama: text di-trim seperti sebelumnya.
const MARK_TYPES = ['bold', 'italic', 'code', 'link'];
const CTL_LINE = /[\u0000-\u001F\u007F]/;
const CTL_MULTI = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

const isSafeHttpsHref = (v) => {
  if (!/^https:\/\//i.test(v) || /[\s\u0000-\u001F\u007F]/.test(v)) return false;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && u.hostname !== '' && !u.username && !u.password;
  } catch {
    return false;
  }
};

const int = () => z.number({ error: err('bilangan bulat') }).int('Harus bilangan bulat');

const markSchema = strictObject({
  type: enumOf(MARK_TYPES),
  from: int().min(0, 'Tidak boleh negatif'),
  to: int().min(0, 'Tidak boleh negatif'),
  href: z.string({ error: err('teks') }).max(B.linkHref, `Maksimal ${B.linkHref} karakter`).optional(),
}).superRefine((m, ctx) => {
  if (m.type === 'link') {
    if (m.href === undefined) ctx.addIssue({ code: 'custom', path: ['href'], message: 'Wajib diisi untuk mark link' });
    else if (!isSafeHttpsHref(m.href)) {
      ctx.addIssue({ code: 'custom', path: ['href'], message: 'Harus URL https:// yang valid (tanpa spasi, karakter kontrol, atau username/password)' });
    }
  } else if (m.href !== undefined) {
    ctx.addIssue({ code: 'custom', path: ['href'], message: 'href hanya boleh untuk mark link' });
  }
  if (m.to <= m.from) ctx.addIssue({ code: 'custom', path: ['to'], message: 'to harus lebih besar dari from' });
});

const marksSchema = z
  .array(markSchema, { error: err('daftar') })
  .max(B.marksMax, `Maksimal ${B.marksMax} marks`);

// Teks mentah (tanpa trim) + cek panjang/kontrol; trim dilakukan belakangan bila tanpa marks.
const rawText = (max, multi) =>
  z
    .string({ error: err('teks') })
    .refine((v) => v.trim().length > 0, 'Wajib diisi')
    .refine((v) => v.trim().length <= max, `Maksimal ${max} karakter`)
    .refine((v) => !(multi ? CTL_MULTI : CTL_LINE).test(v), 'Mengandung karakter kontrol yang tidak diizinkan');

const splitsPair = (t, i) => i > 0 && i < t.length && /[\uDC00-\uDFFF]/.test(t[i]) && /[\uD800-\uDBFF]/.test(t[i - 1]);

// Validasi lintas-field: marks terhadap text (tidak mengubah apa pun).
function checkMarks(v, ctx) {
  if (v.marks === undefined) return;
  if (v.text !== v.text.trim()) {
    ctx.addIssue({ code: 'custom', path: ['text'], message: 'Teks dengan marks tidak boleh diawali/diakhiri spasi (offset bergantung pada teks persis)' });
  }
  const links = [];
  v.marks.forEach((m, j) => {
    if (m.to > v.text.length) {
      ctx.addIssue({ code: 'custom', path: ['marks', j, 'to'], message: `to melebihi panjang teks (${v.text.length})` });
    } else if (m.to > m.from) {
      if (splitsPair(v.text, m.from)) ctx.addIssue({ code: 'custom', path: ['marks', j, 'from'], message: 'Offset memotong pasangan surrogate (karakter UTF-16)' });
      if (splitsPair(v.text, m.to)) ctx.addIssue({ code: 'custom', path: ['marks', j, 'to'], message: 'Offset memotong pasangan surrogate (karakter UTF-16)' });
    }
    if (m.type === 'link' && m.to > m.from) links.push([m, j]);
  });
  links.sort((a, b) => a[0].from - b[0].from);
  let end = -1;
  for (const [m, j] of links) {
    if (m.from < end) ctx.addIssue({ code: 'custom', path: ['marks', j, 'from'], message: 'Mark link tidak boleh tumpang tindih dengan link lain' });
    end = Math.max(end, m.to);
  }
}

const textBlock = (type, max) =>
  strictObject({ type: z.literal(type), text: rawText(max, true), marks: marksSchema.optional() }).superRefine(checkMarks);

const listItemObject = strictObject({ text: rawText(B.listItem, false), marks: marksSchema.optional() }).superRefine(checkMarks);
const listItemString = line(B.listItem);

// Item list: string (bentuk lama) ATAU objek {text, marks?}. Dispatch manual agar error tetap berjalur
// (z.union menghilangkan path bersarang).
const listItem = z.unknown().transform((v, ctx) => {
  const isObj = v !== null && typeof v === 'object' && !Array.isArray(v);
  if (typeof v !== 'string' && !isObj) {
    ctx.addIssue({ code: 'custom', message: v === undefined ? 'Wajib diisi' : 'Harus berupa teks atau objek {text, marks?}' });
    return z.NEVER;
  }
  const r = (typeof v === 'string' ? listItemString : listItemObject).safeParse(v);
  if (!r.success) {
    for (const i of r.error.issues) {
      if (i.code === 'unrecognized_keys') ctx.addIssue({ code: 'unrecognized_keys', keys: i.keys, path: i.path, message: i.message });
      else ctx.addIssue({ code: 'custom', path: i.path, message: i.message });
    }
    return z.NEVER;
  }
  const d = r.data;
  return typeof d === 'object' && d.marks === undefined ? { ...d, text: d.text.trim() } : d;
});

const rawBlockSchema = z.discriminatedUnion(
  'type',
  [
    textBlock('p', B.textBlock),
    strictObject({ type: z.literal('h2'), text: line(B.headingBlock) }),
    strictObject({ type: z.literal('h3'), text: line(B.headingBlock) }),
    strictObject({
      type: z.literal('list'),
      items: z
        .array(listItem, { error: err('daftar') })
        .min(1, 'Minimal 1 item')
        .max(B.listItemsMax, `Maksimal ${B.listItemsMax} item`),
    }),
    strictObject({ type: z.literal('code'), lang: enumOf(CODE_LANG_VALUES), code: codeText }),
    textBlock('quote', B.quoteBlock),
    strictObject({
      type: z.literal('image'),
      src: uploadUrl,
      alt: line(B.imageAlt),
      caption: z.string().trim().max(B.imageCaption, `Maksimal ${B.imageCaption} karakter`).optional(),
    }),
  ],
  { error: (i) => (i.input === undefined ? 'Wajib diisi' : 'Tipe blok tidak dikenal (p, h2, h3, list, code, quote, image)') },
);

// Blok tanpa kunci `marks` (bentuk lama) di-trim; blok bermarks dipertahankan persis (round-trip).
export const blockSchema = rawBlockSchema.transform((b) =>
  (b.type === 'p' || b.type === 'quote') && b.marks === undefined ? { ...b, text: b.text.trim() } : b,
);

// Caption kosong dibuang (opsional); selain itu blok tidak diubah.
const dropEmptyCaption = (b) => {
  if (b.type === 'image' && b.caption === '') {
    const { caption: _c, ...rest } = b;
    return rest;
  }
  return b;
};

export const contentSchema = z
  .array(blockSchema, { error: err('daftar blok') })
  .max(B.maxBlocks, `Maksimal ${B.maxBlocks} blok per artikel`)
  .refine((blocks) => JSON.stringify(blocks).length <= B.maxContentChars, `Isi artikel terlalu besar (maks ${B.maxContentChars} karakter)`)
  .transform((blocks) => blocks.map(dropEmptyCaption));
