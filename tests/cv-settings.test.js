// Tes pengaturan CV (BE-8). Memakai DB lokal portfolio_dev; nilai awal kolom CV di site_settings
// disimpan lalu DIKEMBALIKAN persis di akhir. Nomor telepon di sini PALSU.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import jwt from 'jsonwebtoken';
import { disconnectPrisma, getPrisma } from '../src/config/prisma.js';
import { FRONTEND, startApp, testEnv } from './helpers.js';

function localDevDb() {
  try {
    const u = new URL(process.env.DATABASE_URL ?? '');
    return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(u.hostname) && u.pathname === '/portfolio_dev';
  } catch {
    return false;
  }
}
const skip = !localDevDb() && 'butuh DATABASE_URL ke localhost/portfolio_dev';

const FAKE_PHONE = '+00 000-0000-0001';
const env = testEnv();
const token = jwt.sign({ role: 'ADMIN' }, env.jwt.accessSecret, { algorithm: 'HS256', subject: randomUUID(), expiresIn: 300 });
const COLS = { phone: true, cvSummary: true, cvLocation: true, cvLanguages: true };
let ctx;
let original;

before(async () => {
  if (skip) return;
  original = await getPrisma().siteSetting.findUnique({ where: { id: 1 }, select: COLS });
  assert.ok(original, 'butuh baris site_settings (seed)');
  ctx = await startApp();
});
after(async () => {
  if (skip) return;
  await ctx.close();
  // Kembalikan nilai awal persis (termasuk null).
  await getPrisma().siteSetting.update({ where: { id: 1 }, data: original });
  await disconnectPrisma();
});

async function call(method, body, { auth = true } = {}) {
  const headers = {};
  if (auth) headers.Cookie = `access_token=${token}`;
  if (method !== 'GET') Object.assign(headers, { 'X-Requested-With': 'XMLHttpRequest', Origin: FRONTEND });
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${ctx.base}/api/admin/cv-settings`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { res, json: await res.json() };
}
const patch = (body) => call('PATCH', body);

describe('GET/PATCH /api/admin/cv-settings', { skip }, () => {
  test('401 tanpa login (GET dan PATCH)', async () => {
    assert.equal((await call('GET', undefined, { auth: false })).res.status, 401);
    assert.equal((await call('PATCH', { phone: FAKE_PHONE }, { auth: false })).res.status, 401);
  });

  test('GET menangani nilai null/kosong', async () => {
    await getPrisma().siteSetting.update({
      where: { id: 1 },
      data: { phone: null, cvSummary: null, cvLocation: null, cvLanguages: [] },
    });
    const r = await call('GET');
    assert.equal(r.res.status, 200);
    assert.equal(r.res.headers.get('cache-control'), 'no-store');
    assert.deepEqual(r.json, {
      success: true,
      data: { cvSummary: null, cvLocation: null, cvLanguages: [], phone: null },
    });
  });

  test('PATCH parsial: trim, simpan, field lain tak berubah, null mengosongkan', async () => {
    const r = await patch({ cvSummary: '  Ringkasan tes.  ', cvLanguages: ['Indonesian', ' English '], phone: FAKE_PHONE });
    assert.equal(r.res.status, 200);
    assert.deepEqual(r.json.data, {
      cvSummary: 'Ringkasan tes.',
      cvLocation: null,
      cvLanguages: ['Indonesian', 'English'],
      phone: FAKE_PHONE,
    });
    const r2 = await patch({ cvLocation: 'Kota Tes, Indonesia', phone: null });
    assert.equal(r2.json.data.cvSummary, 'Ringkasan tes.');
    assert.equal(r2.json.data.cvLocation, 'Kota Tes, Indonesia');
    assert.equal(r2.json.data.phone, null);
    assert.deepEqual((await call('GET')).json.data.cvLanguages, ['Indonesian', 'English']); // urutan terjaga
    assert.deepEqual((await patch({ cvLanguages: [] })).json.data.cvLanguages, []);
  });

  test('422 per field', async () => {
    const cases = [
      [{ phone: 'abc' }, 'phone'],
      [{ phone: '<script>' }, 'phone'],
      [{ phone: '1'.repeat(21) }, 'phone'],
      [{ phone: '12' }, 'phone'],
      [{ cvSummary: '' }, 'cvSummary'],
      [{ cvSummary: '   ' }, 'cvSummary'],
      [{ cvSummary: 'a'.repeat(1201) }, 'cvSummary'],
      [{ cvSummary: 'baris1\nbaris2' }, 'cvSummary'],
      [{ cvSummary: 123 }, 'cvSummary'],
      [{ cvLocation: 'x'.repeat(121) }, 'cvLocation'],
      [{ cvLanguages: Array.from({ length: 11 }, (_, i) => `L${i}`) }, 'cvLanguages'],
      [{ cvLanguages: ['A', 'a'] }, 'cvLanguages'],
      [{ cvLanguages: ['x'.repeat(41)] }, 'cvLanguages.0'],
      [{ cvLanguages: ['ok', ''] }, 'cvLanguages.1'],
      [{ cvLanguages: 'Indonesian' }, 'cvLanguages'],
      [{ role: 'ADMIN' }, 'role'], // field tak dikenal
      [{ id: 2 }, 'id'],
      [{}, '_'],
    ];
    for (const [body, field] of cases) {
      const r = await patch(body);
      assert.equal(r.res.status, 422, JSON.stringify(body));
      assert.equal(r.json.error.code, 'VALIDATION_ERROR');
      assert.ok(r.json.error.details[field], `${JSON.stringify(body)} -> ${Object.keys(r.json.error.details)}`);
    }
  });

  test('telepon tidak pernah ada di respons publik', async () => {
    await patch({ phone: FAKE_PHONE, cvSummary: 'ringkasan-rahasia-tes', cvLocation: 'lokasi-rahasia-tes' });
    for (const p of ['/api/site-settings', '/api/about', '/api/journey', '/api/tech-stack', '/api/projects', '/api/blog']) {
      const res = await fetch(`${ctx.base}${p}`);
      const text = await res.text();
      assert.doesNotMatch(text, /000-0000-0001/, p);
      assert.doesNotMatch(text, /"phone"/i, p);
      if (p === '/api/site-settings') {
        assert.equal(res.status, 200);
        assert.doesNotMatch(text, /ringkasan-rahasia-tes|lokasi-rahasia-tes|cv_?summary|cv_?location|cv_?languages/i);
      }
    }
  });
});
