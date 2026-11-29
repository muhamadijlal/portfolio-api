import { z } from 'zod';
import { CV_GROUP_VALUES, CV_SECTION_VALUES } from './limits.js';
import { bool, enumOf, err, intId, issue, strictObject } from './common.js';

// ---------------------------------------------------------------- urut-ulang (BE-5)
export const MAX_REORDER_IDS = 500;

// Daftar id berurutan; duplikat ditolak dengan error di indeks yang kembar (ids.<i>).
const ids = z
  .array(intId, { error: err('daftar id') })
  .min(1, 'Minimal satu id')
  .max(MAX_REORDER_IDS, `Maksimal ${MAX_REORDER_IDS} id`)
  .superRefine((list, ctx) => {
    const seen = new Set();
    list.forEach((id, i) => {
      if (seen.has(id)) issue(ctx, i, `Id ${id} muncul lebih dari sekali`);
      seen.add(id);
    });
  });

const lensError = { error: () => 'Harus salah satu dari: site, cv' };
const withLens = (cvKey, cvValues) =>
  z.discriminatedUnion(
    'lens',
    [
      strictObject({ lens: z.literal('site'), ids }),
      strictObject({ lens: z.literal('cv'), [cvKey]: enumOf(cvValues), ids }),
    ],
    lensError,
  );

export const projectReorderSchema = withLens('cvSection', CV_SECTION_VALUES);
export const techStackReorderSchema = withLens('cvGroup', CV_GROUP_VALUES);
export const simpleReorderSchema = strictObject({ ids });

// ---------------------------------------------------------------- toggle PATCH (BE-5)
// Hanya field toggle; minimal satu. Aturan lintas-field dicek di service terhadap baris tersimpan.
const atLeastOne = (v, ctx) => {
  if (Object.keys(v).length === 0) issue(ctx, '_', 'Kirim minimal satu field');
};
const toggle = (shape) => strictObject(shape).partial().superRefine(atLeastOne);

export const projectToggleSchema = toggle({ isActive: bool, isFeatured: bool, showInCv: bool });
export const techStackToggleSchema = toggle({ isActive: bool, showInCv: bool });
export const journeyToggleSchema = toggle({ isActive: bool, showInCv: bool });
export const activeToggleSchema = toggle({ isActive: bool });
