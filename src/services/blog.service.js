import { blogRepository } from '../repositories/blog.repository.js';

export function toPost(r) {
  return {
    id: String(r.id),
    slug: r.slug,
    title: r.title,
    excerpt: r.excerpt,
    category: r.category.name,
    publishedAt: r.publishedAt ? new Date(r.publishedAt).toISOString() : null,
    readingMinutes: r.readingMinutes,
    tone: r.tone,
    coverImage: r.coverImage ?? null,
  };
}

export function createBlogService(repo = blogRepository) {
  return {
    async getPosts(limit) {
      return (await repo.list({ limit })).map(toPost);
    },
    // { post: {..., content}, related } atau null. Blok `content` dikirim apa adanya.
    async getPostBySlug(slug, relatedLimit = 3) {
      const row = await repo.findBySlug(slug);
      if (!row) return null;
      const related = await repo.list({ limit: relatedLimit, excludeSlug: slug });
      return {
        post: { ...toPost(row), content: Array.isArray(row.content) ? row.content : [] },
        related: related.map(toPost),
      };
    },
    async getCategories() {
      return (await repo.listCategories()).map((c) => ({ id: String(c.id), name: c.name, slug: c.slug }));
    },
  };
}

export const blogService = createBlogService();
