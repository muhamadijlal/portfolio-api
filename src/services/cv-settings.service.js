import { cvSettingsRepository } from '../repositories/cv-settings.repository.js';
import { AppError } from '../utils/app-error.js';

// Whitelist eksplisit; kolom belum terisi (null / []) dikembalikan apa adanya.
const toDto = (row) => ({
  cvSummary: row.cvSummary ?? null,
  cvLocation: row.cvLocation ?? null,
  cvLanguages: row.cvLanguages ?? [],
  phone: row.phone ?? null, // HANYA lewat endpoint admin
});

export function createCvSettingsService(repo = cvSettingsRepository) {
  return {
    async get() {
      const row = await repo.get();
      if (!row) throw AppError.notFound('Pengaturan situs belum ada');
      return toDto(row);
    },
    async update(input) {
      const row = await repo.update(input);
      if (!row) throw AppError.notFound('Pengaturan situs belum ada');
      return toDto(row);
    },
  };
}
export const cvSettingsService = createCvSettingsService();
