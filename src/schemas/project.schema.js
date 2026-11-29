import { z } from 'zod';
import {
  CV_SECTION_VALUES, LIMITS, PROJECT_TYPE_VALUES, SIZE_VALUES, TONE_VALUES,
} from './limits.js';
import {
  bool, boolDefault, enumOf, issue, line, lineArray, multiline, optEnum, optLine, optMultiline, optSlug,
  optUploadUrl, strictObject, httpUrl,
} from './common.js';

const L = LIMITS.project;

const linkSchema = strictObject({ label: line(L.linkLabel), href: httpUrl(L.linkHref) });

// PUT = penggantian penuh. requireActive: update wajib kirim isActive; create default false (draf).
export function projectSchema({ requireActive }) {
  return strictObject({
    title: line(L.title),
    slug: optSlug(L.slug),
    category: optLine(L.category),
    type: optEnum(PROJECT_TYPE_VALUES),
    year: optLine(L.year),
    summary: optMultiline(L.summary),
    stack: lineArray(L.stackItem, L.stackMax),
    tone: enumOf(TONE_VALUES).default('slate'),
    size: enumOf(SIZE_VALUES).default('sm'),
    role: optLine(L.role),
    overview: optMultiline(L.overview),
    challenge: optMultiline(L.challenge),
    solution: optMultiline(L.solution),
    highlights: z.array(multiline(L.highlightItem)).max(L.highlightsMax, `Maksimal ${L.highlightsMax} item`).default([]),
    links: z.array(linkSchema).max(L.linksMax, `Maksimal ${L.linksMax} tautan`).default([]),
    image: optUploadUrl,
    isActive: requireActive ? bool : boolDefault(false),
    isFeatured: boolDefault(false),
    showInSite: boolDefault(true),
    showInCv: boolDefault(false),
    cvSection: optEnum(CV_SECTION_VALUES),
    cvTitle: optLine(L.cvTitle),
    cvDescription: optMultiline(L.cvDescription),
  }).superRefine((v, ctx) => {
    if (!v.showInSite && !v.showInCv) {
      issue(ctx, 'showInSite', 'Proyek harus tampil di situs, di CV, atau keduanya');
    }
    if (v.showInSite) {
      for (const f of ['slug', 'category', 'type', 'year', 'summary']) {
        if (v[f] === null) issue(ctx, f, 'Wajib diisi untuk proyek yang tampil di situs');
      }
    } else if (v.isFeatured) {
      issue(ctx, 'isFeatured', 'Featured hanya untuk proyek yang tampil di situs');
    }
    if (v.showInCv) {
      if (v.cvSection === null) issue(ctx, 'cvSection', 'Wajib diisi untuk proyek yang tampil di CV');
      if (v.cvTitle === null) issue(ctx, 'cvTitle', 'Wajib diisi untuk proyek yang tampil di CV');
    }
  });
}
export const projectCreateSchema = projectSchema({ requireActive: false });
export const projectUpdateSchema = projectSchema({ requireActive: true });
