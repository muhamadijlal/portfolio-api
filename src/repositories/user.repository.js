import { getPrisma } from '../config/prisma.js';

export const userRepository = {
  findByEmail: (email) =>
    getPrisma().user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } }),
  findById: (id) => getPrisma().user.findUnique({ where: { id } }),
  findAdmins: () => getPrisma().user.findMany({ where: { role: 'ADMIN' }, orderBy: { createdAt: 'asc' } }),
};

// Ganti hash + cabut SEMUA refresh token user dalam satu transaksi (Q51).
export function updatePasswordAndRevokeTokens(userId, passwordHash) {
  const prisma = getPrisma();
  return prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
}
