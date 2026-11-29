export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';
// Refresh token hanya dikirim ke endpoint auth, bukan ke setiap request.
export const REFRESH_PATH = '/api/auth';

function base(env, path) {
  return { httpOnly: true, secure: env.isProduction, sameSite: 'lax', path };
}

export function setAuthCookies(res, env, { accessToken, refreshToken }) {
  res.cookie(ACCESS_COOKIE, accessToken, { ...base(env, '/'), maxAge: env.jwt.accessTtlSeconds * 1000 });
  res.cookie(REFRESH_COOKIE, refreshToken, { ...base(env, REFRESH_PATH), maxAge: env.jwt.refreshTtlSeconds * 1000 });
}

export function clearAuthCookies(res, env) {
  res.clearCookie(ACCESS_COOKIE, base(env, '/'));
  res.clearCookie(REFRESH_COOKIE, base(env, REFRESH_PATH));
}
