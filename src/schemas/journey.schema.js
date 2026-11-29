import { z } from 'zod';
import { JOURNEY_KIND_VALUES, LIMITS } from './limits.js';
import { bool, boolDefault, enumOf, issue, line, multiline, optLine, strictObject } from './common.js';

const J = LIMITS.journey;
// Presisi bulan (Q34): "YYYY-MM"; disimpan sebagai tanggal 1.
const month = z
  .string({ error: (i) => (i.input === undefined ? 'Wajib diisi' : 'Harus berupa teks') })
  .trim()
  .regex(/^(19[7-9]\d|20\d{2}|21\d{2})-(0[1-9]|1[0-2])$/, 'Format harus YYYY-MM (tahun 1970-2199, bulan 01-12)');

export function journeySchema({ requireActive }) {
  return strictObject({
    kind: enumOf(JOURNEY_KIND_VALUES),
    title: line(J.title),
    place: line(J.place),
    location: optLine(J.location),
    startDate: month,
    endDate: month.nullable().default(null), // null = Present
    gpa: optLine(J.gpa),
    thesis: optLine(J.thesis),
    cvDetails: z.array(multiline(J.cvDetailItem)).max(J.cvDetailsMax, `Maksimal ${J.cvDetailsMax} poin`).default([]),
    isActive: requireActive ? bool : boolDefault(false),
    showInCv: boolDefault(false),
  }).superRefine((v, ctx) => {
    if (v.endDate !== null && v.endDate < v.startDate) {
      issue(ctx, 'endDate', 'Tanggal selesai tidak boleh sebelum tanggal mulai');
    }
  });
}
export const journeyCreateSchema = journeySchema({ requireActive: false });
export const journeyUpdateSchema = journeySchema({ requireActive: true });
