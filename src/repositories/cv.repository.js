import { getPrisma } from '../config/prisma.js';

const SETTINGS_PUBLIC = { fullName: true, email: true, cvSummary: true, cvLocation: true, cvLanguages: true };
const JOURNEY = {
  kind: true, title: true, place: true, location: true, startDate: true, endDate: true,
  gpa: true, thesis: true, sortOrder: true, id: true, cvDetails: true,
};
const PROJECT = { id: true, title: true, cvSection: true, cvTitle: true, cvDescription: true, cvSortOrder: true };
const SKILL = { id: true, cvGroup: true, cvRowLabel: true, cvRowText: true, cvSortOrder: true };

// Pembaca data mentah untuk penyusun CV (BE-9). Select eksplisit; kolom phone hanya dibaca bila includePhone,
// sehingga varian publik tidak pernah memuat nomor telepon dari DB.
export const cvRepository = {
  async load({ includePhone = false } = {}, db = getPrisma()) {
    const [settings, journey, projects, skills, github] = await Promise.all([
      db.siteSetting.findUnique({
        where: { id: 1 },
        select: includePhone ? { ...SETTINGS_PUBLIC, phone: true } : SETTINGS_PUBLIC,
      }),
      db.journeyEntry.findMany({ where: { isActive: true, showInCv: true }, select: JOURNEY }),
      db.project.findMany({ where: { isActive: true, showInCv: true, cvSection: { not: null } }, select: PROJECT }),
      db.techStack.findMany({ where: { isActive: true, showInCv: true, cvGroup: { not: null } }, select: SKILL }),
      db.socialLink.findFirst({ where: { key: 'github', isActive: true }, select: { href: true } }),
    ]);
    return { settings, journey, projects, skills, githubUrl: github?.href ?? null };
  },
};
