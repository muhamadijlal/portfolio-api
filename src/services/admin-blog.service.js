import { adminBlogRepository, adminCategoryRepository } from '../repositories/admin.repository.js';
import { AppError } from '../utils/app-error.js';
import { computeReadingMinutes } from '../utils/reading-time.js';
import { checkSlug, createCrudService, iso } from './admin-crud.service.js';

const postDto = (r) => ({
  id: r.id, slug: r.slug, title: r.title, excerpt: r.excerpt, categoryId: r.categoryId,
  category: r.category ? { id: r.category.id, name: r.category.name } : null,
  tone: r.tone, coverImage: r.coverImage,
  ...(r.content !== undefined ? { content: Array.isArray(r.content) ? r.content : [] } : {}),
  readingMinutes: r.readingMinutes, isActive: r.isActive, publishedAt: iso(r.publishedAt),
  createdAt: iso(r.createdAt), updatedAt: iso(r.updatedAt),
});

export function createBlogAdminService(repo = adminBlogRepository, categories = adminCategoryRepository) {
  return createCrudService({
    repo,
    label: 'Tulisan',
    toDto: postDto,
    async toData(input, existing) {
      await checkSlug({ slug: input.slug, existing, findBySlug: repo.findBySlug, label: 'tulisan' });
      if (!(await categories.findById(input.categoryId))) {
        throw AppError.validation({ categoryId: ['Kategori tidak ditemukan'] });
      }
      // published_at terisi otomatis saat pertama kali aktif, DALAM update yang sama (CHECK DB:
      // aktif wajib punya published_at). Tidak pernah dikosongkan lagi, juga saat ditarik jadi draf.
      const publishedAt = existing?.publishedAt ?? (input.isActive ? new Date() : null);
      return { ...input, readingMinutes: computeReadingMinutes(input.content), publishedAt };
    },
  });
}
