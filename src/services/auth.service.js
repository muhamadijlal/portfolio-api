import { AppError } from '../utils/app-error.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { sha256, signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/tokens.js';
import { tokenRepository } from '../repositories/token.repository.js';
import { updatePasswordAndRevokeTokens, userRepository } from '../repositories/user.repository.js';

const toPublicUser = (u) => ({ id: u.id, email: u.email, role: u.role });
const sessionInvalid = () => AppError.unauthorized('Sesi tidak valid atau sudah berakhir');

// Buat pasangan token baru; hanya hash refresh token yang disimpan.
async function issueTokens(user, jwtEnv) {
  const refreshToken = signRefreshToken(user, jwtEnv);
  await tokenRepository.create({
    userId: user.id,
    tokenHash: sha256(refreshToken),
    expiresAt: new Date(Date.now() + jwtEnv.refreshTtlSeconds * 1000),
  });
  return { accessToken: signAccessToken(user, jwtEnv), refreshToken };
}

export const authService = {
  async login({ email, password }, jwtEnv) {
    const user = await userRepository.findByEmail(email);
    // Selalu bandingkan (pakai hash umpan bila user tidak ada); pesan generik di kedua kasus.
    const ok = await verifyPassword(password, user?.passwordHash);
    if (!user || !ok) throw AppError.unauthorized('Email atau password salah');
    await tokenRepository.deleteExpired(); // housekeeping murah, tanpa cron
    return { user: toPublicUser(user), tokens: await issueTokens(user, jwtEnv) };
  },

  // Rotasi: token lama dicabut, pasangan baru diterbitkan. Token dicabut/kedaluwarsa -> 401.
  async refresh(refreshToken, jwtEnv) {
    if (!refreshToken) throw sessionInvalid();
    verifyRefreshToken(refreshToken, jwtEnv);
    const record = await tokenRepository.findByHash(sha256(refreshToken));
    if (!record || record.revokedAt || record.expiresAt <= new Date()) throw sessionInvalid();
    const user = await userRepository.findById(record.userId);
    if (!user) throw sessionInvalid();
    // Dua refresh bersamaan dengan token yang sama: hanya satu yang menang.
    if (!(await tokenRepository.revokeIfActive(record.id))) throw sessionInvalid();
    return { user: toPublicUser(user), tokens: await issueTokens(user, jwtEnv) };
  },

  async logout(refreshToken) {
    if (refreshToken) await tokenRepository.revokeByHash(sha256(refreshToken));
  },

  async me(userId) {
    const user = await userRepository.findById(userId);
    if (!user) throw sessionInvalid();
    return toPublicUser(user);
  },

  async changePassword(userId, { currentPassword, newPassword }) {
    const user = await userRepository.findById(userId);
    if (!user) throw sessionInvalid();
    if (!(await verifyPassword(currentPassword, user.passwordHash))) {
      // 422 pada field (bukan 401) agar frontend tidak mengira sesi berakhir.
      throw AppError.validation({ currentPassword: ['Password lama salah'] });
    }
    await updatePasswordAndRevokeTokens(user.id, await hashPassword(newPassword));
  },

  // Dipakai skrip CLI reset password (tanpa password lama).
  async setPassword(userId, newPassword) {
    await updatePasswordAndRevokeTokens(userId, await hashPassword(newPassword));
  },
};
