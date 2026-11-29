import {
  adminCategoryRepository, adminJourneyRepository, adminPrincipleRepository, adminProjectRepository,
  adminSiteRepository, adminSocialRepository, adminTechStackRepository,
} from '../repositories/admin.repository.js';
import { socialHrefError } from '../schemas/site.schema.js';
import { AppError } from '../utils/app-error.js';
import { checkSlug, createCrudService, guardDb, iso, ym } from './admin-crud.service.js';

// ---------------------------------------------------------------- proyek
const projectDto = (r) => ({
  id: r.id, title: r.title, slug: r.slug, category: r.category, type: r.type, year: r.year, summary: r.summary,
  stack: r.stack, tone: r.tone, size: r.size,
  role: r.role, overview: r.overview, challenge: r.challenge, solution: r.solution,
  highlights: r.highlights, links: Array.isArray(r.links) ? r.links : [], image: r.image,
  isActive: r.isActive, isFeatured: r.isFeatured, sortOrder: r.sortOrder, showInSite: r.showInSite,
  showInCv: r.showInCv, cvSection: r.cvSection, cvTitle: r.cvTitle, cvDescription: r.cvDescription,
  cvSortOrder: r.cvSortOrder, createdAt: iso(r.createdAt), updatedAt: iso(r.updatedAt),
});

export function createProjectAdminService(repo = adminProjectRepository) {
  return createCrudService({
    repo,
    label: 'Proyek',
    toDto: projectDto,
    sortFields: ['sortOrder', 'cvSortOrder'],
    async toData(input, existing) {
      await checkSlug({ slug: input.slug, existing, findBySlug: repo.findBySlug, label: 'proyek' });
      return { ...input };
    },
  });
}

// ---------------------------------------------------------------- tech stack
const techStackDto = (r) => ({
  id: r.id, name: r.name, logo: r.logo, isActive: r.isActive, sortOrder: r.sortOrder,
  showInSite: r.showInSite, showInCv: r.showInCv, cvGroup: r.cvGroup, cvRowLabel: r.cvRowLabel,
  cvRowText: r.cvRowText, cvSortOrder: r.cvSortOrder, createdAt: iso(r.createdAt), updatedAt: iso(r.updatedAt),
});
export const createTechStackAdminService = (repo = adminTechStackRepository) =>
  createCrudService({
    repo, label: 'Tech stack', toDto: techStackDto, sortFields: ['sortOrder', 'cvSortOrder'],
    toData: (input) => ({ ...input }),
  });

// ---------------------------------------------------------------- journey
const journeyDto = (r) => ({
  id: r.id, kind: r.kind, title: r.title, place: r.place, location: r.location,
  startDate: ym(r.startDate), endDate: ym(r.endDate), gpa: r.gpa, thesis: r.thesis,
  cvDetails: r.cvDetails, isActive: r.isActive, showInCv: r.showInCv, sortOrder: r.sortOrder,
  createdAt: iso(r.createdAt), updatedAt: iso(r.updatedAt),
});
// "YYYY-MM" -> tanggal 1 bulan itu (kolom DATE; UTC agar tidak bergeser zona waktu).
const firstOfMonth = (v) => (v ? new Date(`${v}-01T00:00:00.000Z`) : null);
export const createJourneyAdminService = (repo = adminJourneyRepository) =>
  createCrudService({
    repo, label: 'Entri journey', toDto: journeyDto, sortFields: ['sortOrder'],
    toData: (input) => ({ ...input, startDate: firstOfMonth(input.startDate), endDate: firstOfMonth(input.endDate) }),
  });

// ---------------------------------------------------------------- prinsip
const principleDto = (r) => ({
  id: r.id, title: r.title, body: r.body, isActive: r.isActive, sortOrder: r.sortOrder,
});
export const createPrincipleAdminService = (repo = adminPrincipleRepository) =>
  createCrudService({
    repo, label: 'Prinsip', toDto: principleDto, sortFields: ['sortOrder'], toData: (input) => ({ ...input }),
  });

// ---------------------------------------------------------------- kategori blog (BE-4c)
const categoryDto = (r) => ({
  id: r.id, name: r.name, slug: r.slug, postCount: r._count?.posts ?? 0, createdAt: iso(r.createdAt),
});
export function createCategoryAdminService(repo = adminCategoryRepository) {
  return createCrudService({
    repo,
    label: 'Kategori',
    toDto: categoryDto,
    async toData(input, existing) {
      const details = {};
      if (input.name !== existing?.name && (await repo.findByName(input.name))) details.name = ['Nama sudah dipakai'];
      if (input.slug !== existing?.slug && (await repo.findBySlug(input.slug))) details.slug = ['Slug sudah dipakai'];
      if (Object.keys(details).length) throw AppError.conflict('Kategori dengan nama/slug itu sudah ada', details);
      return { ...input };
    },
    // A11: kategori yang dipakai tidak bisa dihapus.
    beforeDelete(existing) {
      const n = existing._count?.posts ?? 0;
      if (n > 0) {
        throw AppError.conflict(`Kategori masih dipakai ${n} tulisan; pindahkan tulisannya dulu`, {
          _: [`Dipakai ${n} tulisan`],
        });
      }
    },
  });
}

// ---------------------------------------------------------------- tautan sosial
const socialDto = (r) => ({
  id: r.id, key: r.key, label: r.label, href: r.href, isActive: r.isActive, sortOrder: r.sortOrder,
});
export function createSocialAdminService(repo = adminSocialRepository) {
  return createCrudService({
    repo,
    label: 'Tautan sosial',
    toDto: socialDto,
    sortFields: ['sortOrder'],
    async toData(input, existing) {
      if (!existing) {
        if (await repo.findByKey(input.key)) {
          throw AppError.conflict('Tautan untuk key ini sudah ada', { key: ['Key sudah dipakai'] });
        }
      } else {
        const m = socialHrefError(existing.key, input.href);
        if (m) throw AppError.validation({ href: [m] });
      }
      return { ...input };
    },
  });
}

// ---------------------------------------------------------------- pengaturan situs umum
const siteDto = (r) => ({
  brand: r.brand, fullName: r.fullName, role: r.role, roles: r.roles, location: r.location, email: r.email,
  heroBio: r.heroBio, aboutText: r.aboutText, portrait: r.portrait, portraitLight: r.portraitLight,
  updatedAt: iso(r.updatedAt),
});
export function createSiteAdminService(repo = adminSiteRepository) {
  const must = (row) => {
    if (!row) throw AppError.notFound('Pengaturan situs belum ada');
    return siteDto(row);
  };
  return {
    get: async () => must(await repo.get()),
    async update(patch) {
      must(await repo.get());
      return must(await guardDb(() => repo.update(patch)));
    },
  };
}
