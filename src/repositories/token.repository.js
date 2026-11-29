import { getPrisma } from '../config/prisma.js';

export const tokenRepository = {
  create: ({ userId, tokenHash, expiresAt }) =>
    getPrisma().refreshToken.create({ data: { userId, tokenHash, expiresAt } }),
  findByHash: (tokenHash) => getPrisma().refreshToken.findUnique({ where: { tokenHash } }),
  // Atomik: hanya satu pemanggil yang berhasil mencabut token yang sama (true = berhasil).
  async revokeIfActive(id) {
    const { count } = await getPrisma().refreshToken.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return count === 1;
  },
  revokeByHash: (tokenHash) =>
    getPrisma().refreshToken.updateMany({ where: { tokenHash, revokedAt: null }, data: { revokedAt: new Date() } }),
  deleteExpired: () => getPrisma().refreshToken.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
};
