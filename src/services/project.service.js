import { projectRepository } from '../repositories/project.repository.js';

export const PROJECT_TYPES = [
  { id: 'all', label: 'All' },
  { id: 'webapp', label: 'Web App' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'integration', label: 'Integration' },
  { id: 'personal', label: 'Personal' },
];

// Pemetaan eksplisit (whitelist) juga di service: lapis kedua selain select repository.
export function toProject(r) {
  return {
    id: String(r.id), slug: r.slug, title: r.title, category: r.category, type: r.type,
    year: r.year, summary: r.summary, stack: r.stack, isFeatured: r.isFeatured,
    tone: r.tone, size: r.size, image: r.image ?? null,
  };
}

export function createProjectService(repo = projectRepository) {
  return {
    async getProjects({ featuredOnly = false } = {}) {
      return (await repo.list({ featuredOnly })).map(toProject);
    },
    getProjectTypes: () => PROJECT_TYPES,
    // { project, next } atau null. "next" hanya dari proyek aktif + tampil di situs, berputar.
    async getProjectBySlug(slug) {
      const row = await repo.findBySlug(slug);
      if (!row) return null;
      const all = await repo.list({});
      const idx = all.findIndex((p) => p.slug === slug);
      const next = idx === -1 ? all[0] : all[(idx + 1) % all.length];
      const project = {
        ...toProject(row),
        role: row.role ?? null,
        overview: row.overview ?? null,
        challenge: row.challenge ?? null,
        solution: row.solution ?? null,
        highlights: row.highlights ?? [],
        links: Array.isArray(row.links) ? row.links.map((l) => ({ label: l.label, href: l.href })) : [],
        gallery: row.gallery ?? [],
      };
      return { project, next: next ? toProject(next) : null };
    },
  };
}

export const projectService = createProjectService();
