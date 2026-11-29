// Tes auth (BE-2). Memakai DB lokal portfolio_dev: membuat user tes sendiri (email unik)
// dan menghapusnya di akhir (refresh_tokens ikut terhapus lewat CASCADE). User admin hasil seed tidak disentuh.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { disconnectPrisma, getPrisma } from '../src/config/prisma.js';
import { loadEnv } from '../src/config/env.js';
import { adminGuard } from '../src/middlewares/auth.middleware.js';
import { sha256 } from '../src/utils/tokens.js';
import { hashPassword } from '../src/utils/password.js';
import { FRONTEND, startApp, testEnv } from './helpers.js';

// Pengaman: hanya jalan terhadap DB lokal portfolio_dev.
function localDevDb() {
  try {
    const u = new URL(process.env.DATABASE_URL ?? '');
    return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(u.hostname) && u.pathname === '/portfolio_dev';
  } catch {
    return false;
  }
}
const skip = !localDevDb() && 'butuh DATABASE_URL ke localhost/portfolio_dev';

const PASSWORD = 'tes-password-awal-123';
const NEW_PASSWORD = 'tes-password-baru-456';
const email = `auth-test-${randomUUID()}@example.test`;
const env = testEnv();
let ctx;
let userId;

const guarded = (app) => {
  app.get('/api/admin/ping', adminGuard, (req, res) => res.json({ success: true, data: { id: req.user.id } }));
  app.post('/api/admin/ping', adminGuard, (_req, res) => res.json({ success: true, data: null }));
};

before(async () => {
  if (skip) return;
  const user = await getPrisma().user.create({
    data: { email, passwordHash: await hashPassword(PASSWORD), role: 'ADMIN' },
  });
  userId = user.id;
  ctx = await startApp({}, guarded);
});
after(async () => {
  if (skip) return;
  await ctx.close();
  await getPrisma().user.deleteMany({ where: { id: userId } });
  await disconnectPrisma();
});

// --- helper ---
const cookieHeader = (jar) =>
  Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');

function parseSetCookie(res) {
  const out = {};
  for (const line of res.headers.getSetCookie()) {
    const [pair, ...attrs] = line.split('; ');
    const i = pair.indexOf('=');
    out[pair.slice(0, i)] = { value: pair.slice(i + 1), attrs: attrs.join('; '), raw: line };
  }
  return out;
}

async function call(path, { method = 'GET', body, jar = {}, headers = {}, base = ctx.base, csrf = true } = {}) {
  const h = { ...headers };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (Object.keys(jar).length) h.Cookie = cookieHeader(jar);
  if (csrf && method !== 'GET') {
    h['X-Requested-With'] = 'XMLHttpRequest';
    h.Origin = FRONTEND;
  }
  const res = await fetch(`${base}${path}`, {
    method,
    headers: h,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { res, json: text ? JSON.parse(text) : null, cookies: parseSetCookie(res) };
}

async function login(password = PASSWORD, opts = {}) {
  const r = await call('/api/auth/login', { method: 'POST', body: { email, password }, ...opts });
  const jar = {};
  for (const [k, c] of Object.entries(r.cookies)) if (c.value) jar[k] = c.value;
  return { ...r, jar };
}

const signAccess = (claims, secret, opts) =>
  jwt.sign(claims, secret, { subject: userId, algorithm: 'HS256', ...opts });

describe('login', { skip }, () => {
  test('sukses: cookie httpOnly, SameSite=Lax, refresh hanya di path auth, hash disimpan', async () => {
    const r = await login();
    assert.equal(r.res.status, 200);
    assert.deepEqual(r.json, { success: true, data: { user: { id: userId, email, role: 'ADMIN' } } });
    const { access_token: a, refresh_token: f } = r.cookies;
    for (const c of [a, f]) {
      assert.match(c.attrs, /HttpOnly/);
      assert.match(c.attrs, /SameSite=Lax/);
      assert.doesNotMatch(c.attrs, /Secure/); // env test bukan production
    }
    assert.match(a.attrs, /Path=\//);
    assert.match(a.attrs, /Max-Age=900(;|$)/); // 15 menit
    assert.match(f.attrs, /Path=\/api\/auth/);
    assert.match(f.attrs, /Max-Age=604800(;|$)/); // 7 hari
    // Hanya hash yang tersimpan, bukan token asli.
    const rows = await getPrisma().refreshToken.findMany({ where: { userId } });
    assert.ok(rows.some((x) => x.tokenHash === sha256(f.value)));
    assert.ok(rows.every((x) => x.tokenHash !== f.value));
    // Respons tidak membocorkan hash password / token di body.
    assert.doesNotMatch(JSON.stringify(r.json), /passwordHash|token/i);
  });

  test('cookie Secure di production', async () => {
    const prod = await startApp({ NODE_ENV: 'production' });
    try {
      const r = await call('/api/auth/login', { method: 'POST', body: { email, password: PASSWORD }, base: prod.base });
      assert.equal(r.res.status, 200);
      assert.match(r.cookies.access_token.attrs, /Secure/);
      assert.match(r.cookies.refresh_token.attrs, /Secure/);
    } finally {
      await prod.close();
    }
  });

  test('email tak dikenal dan password salah -> respons identik (tidak membocorkan email)', async () => {
    const wrongPw = await call('/api/auth/login', { method: 'POST', body: { email, password: 'salah-salah-salah' } });
    const noUser = await call('/api/auth/login', {
      method: 'POST',
      body: { email: 'tidak-ada@example.test', password: 'salah-salah-salah' },
    });
    assert.equal(wrongPw.res.status, 401);
    assert.equal(noUser.res.status, 401);
    assert.deepEqual(wrongPw.json, noUser.json);
    assert.equal(wrongPw.json.error.code, 'UNAUTHORIZED');
  });

  test('email tidak peka huruf besar/kecil', async () => {
    const r = await call('/api/auth/login', { method: 'POST', body: { email: email.toUpperCase(), password: PASSWORD } });
    assert.equal(r.res.status, 200);
  });

  test('validasi: 422 per field, field tak dikenal ditolak (strict)', async () => {
    const r = await call('/api/auth/login', { method: 'POST', body: { email: '', extra: 1 } });
    assert.equal(r.res.status, 422);
    assert.equal(r.json.error.code, 'VALIDATION_ERROR');
    assert.ok(r.json.error.details.email);
    assert.ok(r.json.error.details.password);
    assert.deepEqual(r.json.error.details.extra, ['Field tidak dikenal']);
  });
});

describe('CSRF (Q38)', { skip }, () => {
  test('tanpa X-Requested-With -> 403 CSRF_REJECTED', async () => {
    const r = await call('/api/auth/login', { method: 'POST', body: { email, password: PASSWORD }, csrf: false, headers: { Origin: FRONTEND } });
    assert.equal(r.res.status, 403);
    assert.equal(r.json.error.code, 'CSRF_REJECTED');
  });
  test('Origin salah -> 403 CSRF_REJECTED', async () => {
    const r = await call('/api/auth/login', {
      method: 'POST',
      body: { email, password: PASSWORD },
      csrf: false,
      headers: { 'X-Requested-With': 'XMLHttpRequest', Origin: 'http://evil.example' },
    });
    assert.equal(r.res.status, 403);
    assert.equal(r.json.error.code, 'CSRF_REJECTED');
  });
  test('refresh, logout, change-password, dan route admin POST juga dijaga', async () => {
    const { jar } = await login();
    for (const path of ['/api/auth/refresh', '/api/auth/logout', '/api/auth/change-password', '/api/admin/ping']) {
      const r = await call(path, { method: 'POST', body: {}, jar, csrf: false });
      assert.equal(r.res.status, 403, path);
      assert.equal(r.json.error.code, 'CSRF_REJECTED', path);
    }
  });
});

describe('authenticate / authorize', { skip }, () => {
  test('GET /api/auth/me tanpa cookie -> 401', async () => {
    const r = await call('/api/auth/me');
    assert.equal(r.res.status, 401);
    assert.equal(r.json.error.code, 'UNAUTHORIZED');
  });
  test('GET /api/auth/me sukses', async () => {
    const { jar } = await login();
    const r = await call('/api/auth/me', { jar });
    assert.equal(r.res.status, 200);
    assert.deepEqual(r.json.data.user, { id: userId, email, role: 'ADMIN' });
  });
  test('token sampah, kedaluwarsa, atau salah secret -> 401', async () => {
    const bad = [
      'bukan-jwt',
      signAccess({ role: 'ADMIN' }, env.jwt.accessSecret, { expiresIn: -10 }),
      signAccess({ role: 'ADMIN' }, 'secret-lain-yang-panjangnya-lebih-dari-32-karakter', { expiresIn: 60 }),
      signAccess({ role: 'ADMIN' }, env.jwt.refreshSecret, { expiresIn: 60 }), // secret refresh bukan access
    ];
    for (const t of bad) {
      const r = await call('/api/auth/me', { jar: { access_token: t } });
      assert.equal(r.res.status, 401);
    }
  });
  test('alg none ditolak', async () => {
    const none = jwt.sign({ role: 'ADMIN' }, '', { algorithm: 'none', subject: userId });
    const r = await call('/api/auth/me', { jar: { access_token: none } });
    assert.equal(r.res.status, 401);
  });
  test('role bukan ADMIN -> 403', async () => {
    const t = signAccess({ role: 'EDITOR' }, env.jwt.accessSecret, { expiresIn: 60 });
    const r = await call('/api/auth/me', { jar: { access_token: t } });
    assert.equal(r.res.status, 403);
    assert.equal(r.json.error.code, 'FORBIDDEN');
  });
  test('adminGuard: 401 tanpa login, 403 role lain, 200 admin', async () => {
    assert.equal((await call('/api/admin/ping')).res.status, 401);
    const t = signAccess({ role: 'EDITOR' }, env.jwt.accessSecret, { expiresIn: 60 });
    assert.equal((await call('/api/admin/ping', { jar: { access_token: t } })).res.status, 403);
    const { jar } = await login();
    const r = await call('/api/admin/ping', { jar });
    assert.equal(r.res.status, 200);
    assert.equal(r.json.data.id, userId);
    assert.equal((await call('/api/admin/ping', { method: 'POST', jar })).res.status, 200);
  });
  test('refresh token tidak bisa dipakai sebagai access token', async () => {
    const { jar } = await login();
    const r = await call('/api/auth/me', { jar: { access_token: jar.refresh_token } });
    assert.equal(r.res.status, 401);
  });
});

describe('refresh & logout', { skip }, () => {
  test('refresh merotasi token: lama dicabut, baru berlaku', async () => {
    const first = await login();
    const r = await call('/api/auth/refresh', { method: 'POST', jar: { refresh_token: first.jar.refresh_token } });
    assert.equal(r.res.status, 200);
    assert.equal(r.json.data.user.id, userId);
    const newRefresh = r.cookies.refresh_token.value;
    assert.notEqual(newRefresh, first.jar.refresh_token);
    assert.ok(r.cookies.access_token.value);

    const old = await getPrisma().refreshToken.findUnique({ where: { tokenHash: sha256(first.jar.refresh_token) } });
    assert.ok(old.revokedAt);
    // Pakai ulang token lama -> 401 dan cookie dibersihkan.
    const reuse = await call('/api/auth/refresh', { method: 'POST', jar: { refresh_token: first.jar.refresh_token } });
    assert.equal(reuse.res.status, 401);
    // Token baru berfungsi.
    const again = await call('/api/auth/refresh', { method: 'POST', jar: { refresh_token: newRefresh } });
    assert.equal(again.res.status, 200);
  });
  test('refresh tanpa cookie / token palsu -> 401', async () => {
    assert.equal((await call('/api/auth/refresh', { method: 'POST' })).res.status, 401);
    const fake = jwt.sign({}, env.jwt.refreshSecret, { subject: userId, expiresIn: 60, jwtid: randomUUID() });
    assert.equal((await call('/api/auth/refresh', { method: 'POST', jar: { refresh_token: fake } })).res.status, 401); // sah tapi tak ada di DB
  });
  test('refresh dengan token kedaluwarsa di DB -> 401', async () => {
    const { jar } = await login();
    await getPrisma().refreshToken.update({
      where: { tokenHash: sha256(jar.refresh_token) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    assert.equal((await call('/api/auth/refresh', { method: 'POST', jar })).res.status, 401);
  });
  test('refresh bersamaan dengan token sama: hanya satu yang berhasil', async () => {
    const { jar } = await login();
    const rs = await Promise.all([1, 2, 3].map(() => call('/api/auth/refresh', { method: 'POST', jar })));
    assert.equal(rs.filter((r) => r.res.status === 200).length, 1);
  });
  test('logout mencabut refresh token dan menghapus cookie', async () => {
    const { jar } = await login();
    const r = await call('/api/auth/logout', { method: 'POST', jar });
    assert.equal(r.res.status, 200);
    assert.match(r.cookies.refresh_token.raw, /Expires=Thu, 01 Jan 1970/);
    const row = await getPrisma().refreshToken.findUnique({ where: { tokenHash: sha256(jar.refresh_token) } });
    assert.ok(row.revokedAt);
    assert.equal((await call('/api/auth/refresh', { method: 'POST', jar })).res.status, 401);
  });
  test('logout tanpa sesi tetap 200 (idempoten)', async () => {
    assert.equal((await call('/api/auth/logout', { method: 'POST' })).res.status, 200);
  });
});

describe('ganti password (Q51)', { skip }, () => {
  test('wajib login', async () => {
    const r = await call('/api/auth/change-password', { method: 'POST', body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD } });
    assert.equal(r.res.status, 401);
  });
  test('validasi: password lama salah, baru lemah/sama, field asing', async () => {
    const { jar } = await login();
    const wrong = await call('/api/auth/change-password', { method: 'POST', jar, body: { currentPassword: 'salah', newPassword: NEW_PASSWORD } });
    assert.equal(wrong.res.status, 422);
    assert.ok(wrong.json.error.details.currentPassword);
    const weak = await call('/api/auth/change-password', { method: 'POST', jar, body: { currentPassword: PASSWORD, newPassword: 'pendek' } });
    assert.equal(weak.res.status, 422);
    assert.ok(weak.json.error.details.newPassword);
    const same = await call('/api/auth/change-password', { method: 'POST', jar, body: { currentPassword: PASSWORD, newPassword: PASSWORD } });
    assert.equal(same.res.status, 422);
    assert.ok(same.json.error.details.newPassword);
    const extra = await call('/api/auth/change-password', { method: 'POST', jar, body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD, role: 'ADMIN' } });
    assert.equal(extra.res.status, 422);
    assert.ok(extra.json.error.details.role);
    // Gagal validasi tidak mencabut sesi.
    assert.equal((await call('/api/auth/refresh', { method: 'POST', jar })).res.status, 200);
  });
  test('sukses mencabut SEMUA refresh token user; password lama tak berlaku, baru berlaku', async () => {
    const s1 = await login();
    const s2 = await login();
    const s3 = await login();
    const r = await call('/api/auth/change-password', {
      method: 'POST',
      jar: s1.jar,
      body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
    });
    assert.equal(r.res.status, 200);
    assert.match(r.cookies.refresh_token.raw, /Expires=Thu, 01 Jan 1970/);

    const active = await getPrisma().refreshToken.count({ where: { userId, revokedAt: null } });
    assert.equal(active, 0);
    for (const s of [s1, s2, s3]) {
      assert.equal((await call('/api/auth/refresh', { method: 'POST', jar: s.jar })).res.status, 401);
    }
    assert.equal((await login(PASSWORD)).res.status, 401);
    assert.equal((await login(NEW_PASSWORD)).res.status, 200);
  });
});

describe('rate limit login', { skip }, () => {
  test('percobaan gagal melebihi batas -> 429 RATE_LIMITED; login sukses tidak dihitung', async () => {
    const limited = await startApp({ LOGIN_RATE_LIMIT_MAX: '3' });
    try {
      const opts = { base: limited.base };
      // Sukses berulang tidak menghabiskan kuota.
      for (let i = 0; i < 5; i++) {
        const ok = await call('/api/auth/login', { method: 'POST', body: { email, password: NEW_PASSWORD }, ...opts });
        assert.equal(ok.res.status, 200);
      }
      for (let i = 0; i < 3; i++) {
        const bad = await call('/api/auth/login', { method: 'POST', body: { email, password: 'salah-salah-salah' }, ...opts });
        assert.equal(bad.res.status, 401);
      }
      const blocked = await call('/api/auth/login', { method: 'POST', body: { email, password: 'salah-salah-salah' }, ...opts });
      assert.equal(blocked.res.status, 429);
      assert.equal(blocked.json.error.code, 'RATE_LIMITED');
      assert.ok(blocked.res.headers.get('retry-after'));
    } finally {
      await limited.close();
    }
  });
});

describe('validasi env JWT', () => {
  const base = { DATABASE_URL: 'postgresql://u:p@localhost:5432/x', FRONTEND_URL: FRONTEND };
  const good = { JWT_ACCESS_SECRET: 'a'.repeat(32), JWT_REFRESH_SECRET: 'b'.repeat(32) };
  test('secret hilang / pendek / placeholder -> ditolak', () => {
    assert.throws(() => loadEnv({ ...base }), /JWT_ACCESS_SECRET[\s\S]*JWT_REFRESH_SECRET/);
    assert.throws(() => loadEnv({ ...base, ...good, JWT_ACCESS_SECRET: 'pendek' }), /JWT_ACCESS_SECRET wajib/);
    assert.throws(() => loadEnv({ ...base, ...good, JWT_REFRESH_SECRET: `change-me-${'x'.repeat(30)}` }), /placeholder/);
  });
  test('secret sama -> ditolak; format expiry salah -> ditolak', () => {
    assert.throws(() => loadEnv({ ...base, JWT_ACCESS_SECRET: 'c'.repeat(32), JWT_REFRESH_SECRET: 'c'.repeat(32) }), /harus berbeda/);
    assert.throws(() => loadEnv({ ...base, ...good, JWT_ACCESS_EXPIRES_IN: 'cepat' }), /JWT_ACCESS_EXPIRES_IN/);
  });
  test('default 15m / 7d', () => {
    const e = loadEnv({ ...base, ...good });
    assert.equal(e.jwt.accessTtlSeconds, 900);
    assert.equal(e.jwt.refreshTtlSeconds, 604800);
  });
});
