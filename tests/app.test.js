import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import express from 'express';
import { AppError } from '../src/utils/app-error.js';
import { csrfProtection } from '../src/middlewares/csrf.middleware.js';
import { loadEnv } from '../src/config/env.js';
import { FRONTEND, startApp, testEnv } from './helpers.js';

let ctx;
before(async () => {
  ctx = await startApp({ BODY_LIMIT: '1kb' }, (app) => {
    app.post('/echo', (req, res) => res.json({ success: true, data: req.body }));
    app.get('/boom', () => {
      throw new Error('rahasia internal');
    });
    app.get('/invalid', () => {
      throw AppError.validation({ title: ['Wajib diisi'], slug: ['Format slug salah'] });
    });
    const csrf = express.Router();
    csrf.use(csrfProtection({ frontendUrl: testEnv().frontendUrl }));
    csrf.get('/ok', (_req, res) => res.json({ success: true }));
    csrf.post('/ok', (_req, res) => res.json({ success: true }));
    app.use('/csrf', csrf);
  });
});
after(() => ctx.close());

const json = { 'Content-Type': 'application/json' };

describe('health', () => {
  test('GET /health -> 200 format sukses', async () => {
    const res = await fetch(`${ctx.base}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.status, 'ok');
  });
});

describe('CORS', () => {
  test('origin frontend diizinkan dengan credentials', async () => {
    const res = await fetch(`${ctx.base}/health`, { headers: { Origin: FRONTEND } });
    assert.equal(res.headers.get('access-control-allow-origin'), FRONTEND);
    assert.equal(res.headers.get('access-control-allow-credentials'), 'true');
  });
  test('origin lain tidak pernah dipantulkan', async () => {
    const res = await fetch(`${ctx.base}/health`, { headers: { Origin: 'http://evil.example' } });
    assert.notEqual(res.headers.get('access-control-allow-origin'), 'http://evil.example');
    assert.notEqual(res.headers.get('access-control-allow-origin'), '*');
  });
  test('preflight mengizinkan X-Requested-With', async () => {
    const res = await fetch(`${ctx.base}/echo`, {
      method: 'OPTIONS',
      headers: {
        Origin: FRONTEND,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type,x-requested-with',
      },
    });
    assert.equal(res.status, 204);
    assert.match(res.headers.get('access-control-allow-headers'), /x-requested-with/i);
  });
});

describe('format error', () => {
  test('404 untuk rute tidak dikenal', async () => {
    const res = await fetch(`${ctx.base}/tidak-ada`);
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'NOT_FOUND');
    assert.equal(typeof body.error.message, 'string');
  });
  test('422 dengan detail per-field', async () => {
    const res = await fetch(`${ctx.base}/invalid`);
    assert.equal(res.status, 422);
    const body = await res.json();
    assert.equal(body.error.code, 'VALIDATION_ERROR');
    assert.deepEqual(body.error.details, { title: ['Wajib diisi'], slug: ['Format slug salah'] });
  });
  test('500 tidak membocorkan pesan internal', async () => {
    const orig = console.error;
    console.error = () => {};
    const res = await fetch(`${ctx.base}/boom`);
    console.error = orig;
    assert.equal(res.status, 500);
    const text = await res.text();
    assert.ok(!text.includes('rahasia internal'));
    assert.equal(JSON.parse(text).error.code, 'INTERNAL_ERROR');
  });
  test('JSON rusak -> 400 INVALID_JSON', async () => {
    const res = await fetch(`${ctx.base}/echo`, { method: 'POST', headers: json, body: '{bad' });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error.code, 'INVALID_JSON');
  });
});

describe('batas body', () => {
  test('body kecil diterima', async () => {
    const res = await fetch(`${ctx.base}/echo`, { method: 'POST', headers: json, body: '{"a":1}' });
    assert.equal(res.status, 200);
  });
  test('body melebihi limit -> 413', async () => {
    const res = await fetch(`${ctx.base}/echo`, {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ a: 'x'.repeat(2000) }),
    });
    assert.equal(res.status, 413);
    assert.equal((await res.json()).error.code, 'PAYLOAD_TOO_LARGE');
  });
});

describe('CSRF middleware', () => {
  const post = (headers) => fetch(`${ctx.base}/csrf/ok`, { method: 'POST', headers });
  const XRW = { 'X-Requested-With': 'XMLHttpRequest' };
  test('GET tidak dicek', async () => {
    assert.equal((await fetch(`${ctx.base}/csrf/ok`)).status, 200);
  });
  test('POST tanpa X-Requested-With ditolak', async () => {
    const res = await post({ Origin: FRONTEND });
    assert.equal(res.status, 403);
    assert.equal((await res.json()).error.code, 'CSRF_REJECTED');
  });
  test('POST dengan header tapi Origin asing ditolak', async () => {
    assert.equal((await post({ ...XRW, Origin: 'http://evil.example' })).status, 403);
  });
  test('POST tanpa Origin/Referer ditolak', async () => {
    assert.equal((await post(XRW)).status, 403);
  });
  test('POST valid diterima (Origin)', async () => {
    assert.equal((await post({ ...XRW, Origin: FRONTEND })).status, 200);
  });
  test('POST valid diterima (Referer)', async () => {
    assert.equal((await post({ ...XRW, Referer: `${FRONTEND}/admin/login` })).status, 200);
  });
});

describe('loadEnv', () => {
  test('env wajib hilang -> pesan jelas', () => {
    assert.throws(() => loadEnv({}), /DATABASE_URL wajib[\s\S]*FRONTEND_URL wajib/);
  });
  test('FRONTEND_URL dinormalkan ke origin', () => {
    assert.equal(testEnv({ FRONTEND_URL: 'http://localhost:5173/' }).frontendUrl, FRONTEND);
  });
});
