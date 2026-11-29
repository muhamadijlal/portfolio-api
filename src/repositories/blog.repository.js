import { getPrisma } from '../config/prisma.js';

const LIST_SELECT = {
  id: true, slug: true, title: true, excerpt: true, tone: true, coverImage: true,
  readingMinutes: true, publishedAt: true, category: { select: { name: true } },
};
const ORDER = [{ publishedAt: 'desc' }, { id: 'desc' }];

export const blogRepository = {
  list: ({ limit, excludeSlug } = {}, db = getPrisma()) =>
    db.blogPost.findMany({
      where: { isActive: true, ...(excludeSlug ? { slug: { not: excludeSlug } } : {}) },
      select: LIST_SELECT,
      orderBy: ORDER,
      ...(limit !== undefined ? { take: limit } : {}),
    }),
  findBySlug: (slug, db = getPrisma()) =>
    db.blogPost.findFirst({
      where: { isActive: true, slug },
      select: { ...LIST_SELECT, content: true },
    }),
  // Hanya kategori yang punya tulisan aktif (nama kategori draf tidak bocor).
  listCategories: (db = getPrisma()) =>
    db.blogCategory.findMany({
      where: { posts: { some: { isActive: true } } },
      select: { id: true, name: true, slug: true },
      orderBy: { name: 'asc' },
    }),
};
