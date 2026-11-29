import { AppError } from '../utils/app-error.js';
import { ok } from '../utils/response.js';

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// Query integer opsional dengan batas; salah format -> 422 per field.
function intQuery(value, name, { min, max, fallback }) {
  if (value === undefined) return fallback;
  const n = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
  if (!Number.isInteger(n) || n < min || n > max) {
    throw AppError.validation({ [name]: [`Harus bilangan bulat ${min}-${max}`] });
  }
  return n;
}

export function createPublicController({ projects, blog, content }) {
  return {
    listProjects: async (req, res) => {
      const f = req.query.featured;
      if (f !== undefined && f !== 'true' && f !== 'false') {
        throw AppError.validation({ featured: ['Harus true atau false'] });
      }
      ok(res, await projects.getProjects({ featuredOnly: f === 'true' }));
    },
    projectTypes: (_req, res) => ok(res, projects.getProjectTypes()),
    getProject: async (req, res) => {
      const { slug } = req.params;
      const data = SLUG_RE.test(slug) ? await projects.getProjectBySlug(slug) : null;
      if (!data) throw AppError.notFound('Proyek tidak ditemukan');
      ok(res, data);
    },
    listPosts: async (req, res) => {
      const limit = intQuery(req.query.limit, 'limit', { min: 1, max: 50, fallback: undefined });
      ok(res, await blog.getPosts(limit));
    },
    blogCategories: async (_req, res) => ok(res, await blog.getCategories()),
    getPost: async (req, res) => {
      const { slug } = req.params;
      const related = intQuery(req.query.related, 'related', { min: 0, max: 10, fallback: 3 });
      const data = SLUG_RE.test(slug) ? await blog.getPostBySlug(slug, related) : null;
      if (!data) throw AppError.notFound('Tulisan tidak ditemukan');
      ok(res, data);
    },
    about: async (_req, res) => ok(res, await content.getAbout()),
    techStack: async (_req, res) => ok(res, await content.getTechStack()),
    journey: async (_req, res) => ok(res, await content.getJourney()),
    principles: async (_req, res) => ok(res, await content.getPrinciples()),
    siteSettings: async (_req, res) => ok(res, await content.getSiteSettings()),
  };
}
