import { z } from 'zod';
import { CODE_LANG_VALUES, LIMITS } from './limits.js';
import { enumOf, line, multiline, strictObject, uploadUrl, err } from './common.js';

// BE-4b: blok artikel. Discriminated union pada `type`; nama tipe sama dengan mock (Q33).
// Isi `code` adalah TEKS: disimpan apa adanya (tanpa trim, tanpa sanitasi HTML) dan tidak pernah
// diproses sebagai HTML; frontend merendernya sebagai teks.
const B = LIMITS.blog;

const codeText = z
  .string({ error: err('teks') })
  .max(B.codeBlock, `Maksimal ${B.codeBlock} karakter`)
  .refine((v) => v.trim().length > 0, 'Wajib diisi')
  .refine((v) => !/\u0000/.test(v), 'Mengandung karakter NUL yang tidak diizinkan');

export const blockSchema = z.discriminatedUnion(
  'type',
  [
    strictObject({ type: z.literal('p'), text: multiline(B.textBlock) }),
    strictObject({ type: z.literal('h2'), text: line(B.headingBlock) }),
    strictObject({ type: z.literal('h3'), text: line(B.headingBlock) }),
    strictObject({
      type: z.literal('list'),
      items: z
        .array(line(B.listItem), { error: err('daftar') })
        .min(1, 'Minimal 1 item')
        .max(B.listItemsMax, `Maksimal ${B.listItemsMax} item`),
    }),
    strictObject({ type: z.literal('code'), lang: enumOf(CODE_LANG_VALUES), code: codeText }),
    strictObject({ type: z.literal('quote'), text: multiline(B.quoteBlock) }),
    strictObject({
      type: z.literal('image'),
      src: uploadUrl,
      alt: line(B.imageAlt),
      caption: z.string().trim().max(B.imageCaption, `Maksimal ${B.imageCaption} karakter`).optional(),
    }),
  ],
  { error: (i) => (i.input === undefined ? 'Wajib diisi' : 'Tipe blok tidak dikenal (p, h2, h3, list, code, quote, image)') },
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
