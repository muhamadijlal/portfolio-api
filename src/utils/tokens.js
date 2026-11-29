import { createHash, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { AppError } from './app-error.js';

const ALG = { algorithms: ['HS256'] };

export const sha256 = (value) => createHash('sha256').update(value).digest('hex');

export function signAccessToken(user, jwtEnv) {
  return jwt.sign({ role: user.role }, jwtEnv.accessSecret, {
    algorithm: 'HS256',
    subject: user.id,
    expiresIn: jwtEnv.accessTtlSeconds,
  });
}

// jti acak membuat setiap refresh token unik (hash-nya unik di DB).
export function signRefreshToken(user, jwtEnv) {
  return jwt.sign({}, jwtEnv.refreshSecret, {
    algorithm: 'HS256',
    subject: user.id,
    expiresIn: jwtEnv.refreshTtlSeconds,
    jwtid: randomUUID(),
  });
}

function verify(token, secret) {
  try {
    return jwt.verify(token, secret, ALG);
  } catch {
    throw AppError.unauthorized('Sesi tidak valid atau sudah berakhir');
  }
}
export const verifyAccessToken = (token, jwtEnv) => verify(token, jwtEnv.accessSecret);
export const verifyRefreshToken = (token, jwtEnv) => verify(token, jwtEnv.refreshSecret);
