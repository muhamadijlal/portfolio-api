import { TECH_LOGO_KEYS } from '../constants/tech-logos.js';
import {
  CODE_LANGS, CV_GROUP_VALUES, CV_SECTION_VALUES, JOURNEY_KIND_VALUES, LIMITS, PROJECT_TYPE_VALUES,
  SIZE_VALUES, SOCIAL_KEY_VALUES, TONE_VALUES,
} from '../schemas/limits.js';
import { AppError } from '../utils/app-error.js';
import { ok } from '../utils/response.js';
import { parseWith } from '../utils/validate.js';

// Id path param: bilangan bulat positif; selain itu 404 (sama seperti id yang tidak ada).
export function parseId(raw) {
  if (!/^\d{1,10}$/.test(raw)) throw AppError.notFound();
  const id = Number(raw);
  if (id < 1 || id > 2147483647) throw AppError.notFound();
  return id;
}

const created = (res, data) => res.status(201).json({ success: true, data });

// Controller CRUD generik: validasi (Zod, strict) lalu serahkan ke service.
export function createCrudController({ service, createSchema, updateSchema, querySchema }) {
  return {
    list: async (req, res) => ok(res, await service.list(querySchema ? parseWith(querySchema, req.query) : undefined)),
    get: async (req, res) => ok(res, await service.get(parseId(req.params.id))),
    create: async (req, res) => created(res, await service.create(parseWith(createSchema, req.body))),
    update: async (req, res) => {
      const id = parseId(req.params.id);
      ok(res, await service.update(id, parseWith(updateSchema, req.body)));
    },
    remove: async (req, res) => ok(res, await service.remove(parseId(req.params.id))),
  };
}

export function createSiteController({ service, updateSchema }) {
  return {
    get: async (_req, res) => ok(res, await service.get()),
    update: async (req, res) => ok(res, await service.update(parseWith(updateSchema, req.body))),
  };
}

// Batas, allowlist, dan enum untuk form admin (satu sumber: schema Zod).
export const metaController = {
  get: (_req, res) =>
    ok(res, {
      limits: LIMITS,
      codeLanguages: CODE_LANGS,
      techLogos: TECH_LOGO_KEYS,
      enums: {
        projectTypes: PROJECT_TYPE_VALUES,
        tones: TONE_VALUES,
        sizes: SIZE_VALUES,
        journeyKinds: JOURNEY_KIND_VALUES,
        cvSections: CV_SECTION_VALUES,
        cvGroups: CV_GROUP_VALUES,
        socialKeys: SOCIAL_KEY_VALUES,
      },
    }),
};
