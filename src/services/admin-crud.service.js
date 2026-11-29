import { AppError } from '../utils/app-error.js';

export const iso = (d) => (d ? new Date(d).toISOString() : null);
export const ym = (d) => (d ? new Date(d).toISOString().slice(0, 7) : null);

// Kegagalan unik/relasi yang lolos pre-check (balapan) tetap dijawab 409, bukan 500.
export async function guardDb(fn) {
  try {
    return await fn();
  } catch (e) {
    if (e?.code === 'P2002') throw AppError.conflict('Data dengan nilai unik yang sama sudah ada');
    if (e?.code === 'P2025') throw AppError.notFound();
    throw e;
  }
}

// Factory CRUD. toData(input, existing|null) -> data Prisma (boleh melempar AppError 422/409).
export function createCrudService({ repo, toDto, toData, label, sortFields = [], beforeDelete }) {
  const mustFind = async (id) => {
    const row = await repo.findById(id);
    if (!row) throw AppError.notFound(`${label} tidak ditemukan`);
    return row;
  };
  return {
    list: async (query) => (await repo.list(query)).map(toDto),
    get: async (id) => toDto(await mustFind(id)),
    async create(input) {
      const data = await toData(input, null);
      for (const f of sortFields) data[f] = await repo.nextOrder(f);
      return toDto(await guardDb(() => repo.create(data)));
    },
    async update(id, input) {
      const existing = await mustFind(id);
      const data = await toData(input, existing);
      return toDto(await guardDb(() => repo.update(id, data)));
    },
    async remove(id) {
      const existing = await mustFind(id);
      await beforeDelete?.(existing);
      await guardDb(() => repo.delete(id));
      return null;
    },
  };
}

// Slug: terkunci selama is_active (Q15/Q35, berdasarkan status TERSIMPAN) dan harus unik.
export async function checkSlug({ slug, existing, findBySlug, label }) {
  if (existing && existing.isActive && slug !== existing.slug) {
    throw AppError.validation({
      slug: [`Slug terkunci selama ${label} aktif. Nonaktifkan (draf) dulu untuk mengubahnya; URL lama akan 404.`],
    });
  }
  if (slug !== null && slug !== existing?.slug) {
    const dup = await findBySlug(slug);
    if (dup) throw AppError.conflict('Slug sudah dipakai', { slug: ['Slug sudah dipakai'] });
  }
}
