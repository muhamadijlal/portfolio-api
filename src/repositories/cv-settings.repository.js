import { getPrisma } from '../config/prisma.js';

const SELECT = { phone: true, cvSummary: true, cvLocation: true, cvLanguages: true };

// Baris singleton site_settings (id = 1); hanya kolom CV. Repository site_settings milik BE-4 tidak disentuh.
export const cvSettingsRepository = {
  get: (db = getPrisma()) => db.siteSetting.findUnique({ where: { id: 1 }, select: SELECT }),
  // null bila baris tidak ada (P2025).
  async update(data, db = getPrisma()) {
    try {
      return await db.siteSetting.update({ where: { id: 1 }, data, select: SELECT });
    } catch (err) {
      if (err?.code === 'P2025') return null;
      throw err;
    }
  },
};
