import { getPrisma } from '../config/prisma.js';

// Select eksplisit: kolom CV (cv_*, show_in_cv) dan kolom admin tidak pernah ikut terbaca.
const LIST_SELECT = {
  id: true, slug: true, title: true, category: true, type: true, year: true,
  summary: true, stack: true, isFeatured: true, tone: true, size: true, image: true,
};
const DETAIL_SELECT = {
  ...LIST_SELECT,
  role: true, overview: true, challenge: true, solution: true,
  highlights: true, links: true, gallery: true,
};
// Filter publik (A10, Q46): aktif dan tampil di situs.
const PUBLIC = { isActive: true, showInSite: true };
const ORDER = [{ sortOrder: 'asc' }, { id: 'asc' }];

export const projectRepository = {
  list: ({ featuredOnly = false } = {}, db = getPrisma()) =>
    db.project.findMany({
      where: { ...PUBLIC, ...(featuredOnly ? { isFeatured: true } : {}) },
      select: LIST_SELECT,
      orderBy: ORDER,
    }),
  findBySlug: (slug, db = getPrisma()) =>
    db.project.findFirst({ where: { ...PUBLIC, slug }, select: DETAIL_SELECT }),
};
