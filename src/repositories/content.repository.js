import { getPrisma } from '../config/prisma.js';

const ORDER = [{ sortOrder: 'asc' }, { id: 'asc' }];

// Semua select eksplisit: phone, cv_*, show_in_cv, cv_details tidak pernah dibaca.
export const contentRepository = {
  getSite: (db = getPrisma()) =>
    db.siteSetting.findUnique({
      where: { id: 1 },
      select: {
        brand: true, fullName: true, role: true, roles: true, location: true, email: true,
        heroBio: true, aboutText: true, portrait: true, portraitLight: true,
      },
    }),
  listSocials: (db = getPrisma()) =>
    db.socialLink.findMany({
      where: { isActive: true },
      select: { key: true, label: true, href: true },
      orderBy: ORDER,
    }),
  listTechStack: (db = getPrisma()) =>
    db.techStack.findMany({
      where: { isActive: true, showInSite: true },
      select: { name: true, logo: true },
      orderBy: ORDER,
    }),
  listJourney: (db = getPrisma()) =>
    db.journeyEntry.findMany({
      where: { isActive: true },
      select: {
        id: true, kind: true, title: true, place: true, location: true,
        gpa: true, startDate: true, endDate: true,
      },
      orderBy: ORDER,
    }),
  listPrinciples: (db = getPrisma()) =>
    db.principle.findMany({
      where: { isActive: true },
      select: { title: true, body: true },
      orderBy: ORDER,
    }),
};
