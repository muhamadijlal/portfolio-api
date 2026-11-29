import { getPrisma } from '../config/prisma.js';
import { createCrudRepository } from './admin-crud.repository.js';

const ORDER = [{ sortOrder: 'asc' }, { id: 'asc' }];

export const adminProjectRepository = {
  ...createCrudRepository('project', { orderBy: ORDER }),
  findBySlug: (slug, db = getPrisma()) => db.project.findUnique({ where: { slug } }),
};
export const adminTechStackRepository = createCrudRepository('techStack', { orderBy: ORDER });
export const adminJourneyRepository = createCrudRepository('journeyEntry', { orderBy: ORDER });
export const adminPrincipleRepository = createCrudRepository('principle', { orderBy: ORDER });
export const adminSocialRepository = {
  ...createCrudRepository('socialLink', { orderBy: ORDER }),
  findByKey: (key, db = getPrisma()) => db.socialLink.findUnique({ where: { key } }),
};

const COUNT = { _count: { select: { posts: true } } };
export const adminCategoryRepository = {
  ...createCrudRepository('blogCategory', { orderBy: [{ name: 'asc' }], include: COUNT }),
  findByName: (name, db = getPrisma()) => db.blogCategory.findUnique({ where: { name } }),
  findBySlug: (slug, db = getPrisma()) => db.blogCategory.findUnique({ where: { slug } }),
};

const POST_INCLUDE = { category: { select: { id: true, name: true } } };
const POST_LIST_SELECT = {
  id: true, slug: true, title: true, excerpt: true, categoryId: true, tone: true, coverImage: true,
  readingMinutes: true, isActive: true, publishedAt: true, createdAt: true, updatedAt: true,
  category: POST_INCLUDE.category,
};
export const adminBlogRepository = {
  ...createCrudRepository('blogPost', { include: POST_INCLUDE }),
  // Daftar tanpa kolom content (besar). Terbaru dulu.
  list: ({ categoryId } = {}, db = getPrisma()) =>
    db.blogPost.findMany({
      where: categoryId ? { categoryId } : undefined,
      select: POST_LIST_SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    }),
  findBySlug: (slug, db = getPrisma()) => db.blogPost.findUnique({ where: { slug } }),
};

// Hanya kolom situs umum. phone dan cv_* sengaja tidak dibaca (BE-8).
const SITE_SELECT = {
  brand: true, fullName: true, role: true, roles: true, location: true, email: true,
  heroBio: true, aboutText: true, portrait: true, portraitLight: true, updatedAt: true,
};
export const adminSiteRepository = {
  get: (db = getPrisma()) => db.siteSetting.findUnique({ where: { id: 1 }, select: SITE_SELECT }),
  update: (data, db = getPrisma()) => db.siteSetting.update({ where: { id: 1 }, data, select: SITE_SELECT }),
};
