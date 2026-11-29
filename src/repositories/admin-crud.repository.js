import { getPrisma } from '../config/prisma.js';

// Akses data CRUD generik untuk satu model Prisma. `db` opsional (client atau transaksi).
export function createCrudRepository(model, { orderBy, include } = {}) {
  return {
    list: (_arg, db = getPrisma()) => db[model].findMany({ orderBy, include }),
    findById: (id, db = getPrisma()) => db[model].findUnique({ where: { id }, include }),
    // Urutan baru = nilai terbesar + 1 (ditaruh di akhir; urut-ulang adalah BE-5).
    nextOrder: async (field, db = getPrisma()) => {
      const r = await db[model].aggregate({ _max: { [field]: true } });
      return (r._max[field] ?? 0) + 1;
    },
    create: (data, db = getPrisma()) => db[model].create({ data, include }),
    update: (id, data, db = getPrisma()) => db[model].update({ where: { id }, data, include }),
    delete: (id, db = getPrisma()) => db[model].delete({ where: { id } }),
  };
}
