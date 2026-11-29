import { AppError } from '../utils/app-error.js';
import { contentRepository } from '../repositories/content.repository.js';

// Kolom date tanpa zona waktu -> "YYYY-MM-DD".
const ymd = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);

export function createContentService(repo = contentRepository) {
  return {
    async getAbout() {
      const s = await repo.getSite();
      if (!s) throw AppError.notFound('Pengaturan situs belum ada');
      return { text: s.aboutText };
    },
    async getTechStack() {
      return (await repo.listTechStack()).map((t) => ({ name: t.name, logo: t.logo }));
    },
    // period/isCurrent disusun frontend dari startDate/endDate (Q7); aturan per kind ada di docs/api.md.
    async getJourney() {
      return (await repo.listJourney()).map((j) => ({
        id: String(j.id),
        kind: j.kind,
        title: j.title,
        place: j.place,
        location: j.location ?? null,
        gpa: j.gpa ?? null,
        startDate: ymd(j.startDate),
        endDate: ymd(j.endDate),
      }));
    },
    // id = urutan 1-based berpadding ("01") di antara baris aktif.
    async getPrinciples() {
      return (await repo.listPrinciples()).map((p, i) => ({
        id: String(i + 1).padStart(2, '0'),
        title: p.title,
        body: p.body,
      }));
    },
    async getSiteSettings() {
      const [s, socials] = await Promise.all([repo.getSite(), repo.listSocials()]);
      if (!s) throw AppError.notFound('Pengaturan situs belum ada');
      return {
        BRAND: s.brand,
        FULL_NAME: s.fullName,
        ROLE: s.role,
        ROLES: s.roles,
        LOCATION: s.location,
        EMAIL: s.email,
        PORTRAIT: s.portrait ?? null,
        PORTRAIT_LIGHT: s.portraitLight ?? null,
        SOCIALS: socials.map((x) => ({ id: x.key, label: x.label, href: x.href })),
        heroBio: s.heroBio,
      };
    },
  };
}

export const contentService = createContentService();
