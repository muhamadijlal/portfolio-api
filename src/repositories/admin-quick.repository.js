import { getPrisma } from '../config/prisma.js';

// Urut-ulang atomik: baca himpunan id pada lensa/kelompok, minta service memverifikasi (verify boleh
// melempar), lalu tulis semua posisi dalam SATU transaksi. Gagal di mana pun -> rollback, tak ada perubahan.
// scope/onUpdate hanya untuk tes (membatasi baris / menyuntik kegagalan); produksi tidak memakainya.
export function createReorderRepository(model, { scope, onUpdate } = {}) {
  return {
    reorder: ({ where, field, ids, verify }) =>
      getPrisma().$transaction(async (tx) => {
        const rows = await tx[model].findMany({ where: scope ? { AND: [where, scope] } : where, select: { id: true } });
        verify(new Set(rows.map((r) => r.id)));
        for (const [i, id] of ids.entries()) {
          await tx[model].update({ where: { id }, data: { [field]: i + 1 }, select: { id: true } });
          await onUpdate?.(id, i);
        }
      }),
  };
}

// Toggle: baca baris mentah dan tulis patch kecil (service yang memvalidasi).
export function createToggleRepository(model, { include } = {}) {
  return {
    findById: (id) => getPrisma()[model].findUnique({ where: { id }, include }),
    update: (id, data) => getPrisma()[model].update({ where: { id }, data, select: { id: true } }),
  };
}
