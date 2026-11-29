// Tes endpoint PDF CV (BE-10b, BE-10c) dengan data palsu (tanpa DB) dan Chromium sungguhan.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { after, before, describe, test } from 'node:test';
import cookieParser from 'cookie-parser';
import express from 'express';
import jwt from 'jsonwebtoken';
import puppeteer from 'puppeteer';
import { errorHandler, notFoundHandler } from '../src/middlewares/error.middleware.js';
import { createCvRoutes } from '../src/routes/cv.routes.js';
import { assembleCvData } from '../src/services/cv.service.js';
import { createCvPdfRenderer } from '../src/services/cv-pdf.service.js';
import { FAKE_PHONE, sampleCvFull, sampleCvPublic } from '../templates/cv/fixtures/sample-cv-data.js';
import { testEnv } from './helpers.js';
import { digits, readPdf } from './pdf-helpers.js';

const env = testEnv();
const sign = (role) => jwt.sign({ role }, env.jwt.accessSecret, { algorithm: 'HS256', subject: randomUUID(), expiresIn: 300 });
const ADMIN = `access_token=${sign('ADMIN')}`;
const OTHER = `access_token=${sign('EDITOR')}`;

const fakeCv = { buildCvData: async ({ variant }) => structuredClone(variant === 'full' ? sampleCvFull : sampleCvPublic) };

const servers = [];
const renderers = [];
async function start({ cv = fakeCv, renderer, envExtra = {} } = {}) {
  const r = renderer ?? createCvPdfRenderer({ timeoutMs: 20_000 });
  renderers.push(r);
  const app = express();
  app.locals.env = testEnv(envExtra);
  app.use(cookieParser());
  app.use('/api/cv', createCvRoutes({ cv, getRenderer: () => r }));
  app.use(notFoundHandler);
  app.use(errorHandler);
  const server = await new Promise((res) => {
    const s = app.listen(0, '127.0.0.1', () => res(s));
  });
  servers.push(server);
  return { base: `http://127.0.0.1:${server.address().port}`, renderer: r };
}
after(async () => {
  for (const s of servers) {
    s.closeAllConnections();
    s.close();
  }
  await Promise.all(renderers.map((r) => r.close()));
});

const get = (base, query = '', cookie) =>
  fetch(`${base}/api/cv${query}`, { headers: cookie ? { Cookie: cookie } : {} });
const buf = async (res) => Buffer.from(await res.arrayBuffer());
const magic = (b) => b.subarray(0, 5).toString('latin1');

describe('GET /api/cv (varian publik)', () => {
  let ctx;
  let res;
  let pdf;
  let parsed;
  before(async () => {
    ctx = await start();
    res = await get(ctx.base);
    pdf = await buf(res);
    parsed = await readPdf(pdf);
  });

  test('header, magic bytes, A4 satu halaman', () => {
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'application/pdf');
    assert.equal(res.headers.get('content-disposition'), 'attachment; filename="Muhamad-Haidar-Ijlal-CV.pdf"');
    assert.equal(res.headers.get('cache-control'), 'no-cache');
    assert.equal(magic(pdf), '%PDF-');
    assert.equal(parsed.pages, 1);
    assert.equal(res.headers.get('x-cv-pages'), String(parsed.pages));
    assert.equal(res.headers.get('content-length'), String(pdf.length));
  });

  test('teks bisa diekstrak berurutan sesuai section', () => {
    const order = ['JANE SAMPLE DOE', 'About Me', 'Education', 'Experience', 'Project Experience (PT Jasamarga Tollroad Operator)', 'Personal Project', 'Training & Certification', 'Skill', 'Languages'];
    let from = 0;
    for (const s of order) {
      const i = parsed.text.indexOf(s, from);
      assert.notEqual(i, -1, `tidak ditemukan / urutan salah: ${s}`);
      from = i + s.length;
    }
  });

  test('karakter khusus tampil benar', () => {
    assert.ok(parsed.text.includes('04/2023 – Present'), 'en dash pada periode');
    assert.ok(parsed.text.includes('Training & Certification'));
    assert.ok(parsed.text.includes('•'), 'bullet');
    assert.ok(parsed.text.includes(' | '), 'pemisah kontak');
    assert.ok(parsed.text.includes('github.com/example-user'), 'teks tautan GitHub berupa URL tanpa skema');
    assert.ok(!parsed.text.includes('https://github.com'), 'teks tautan tanpa skema');
  });

  test('metadata: judul "<Nama> – CV"; tanpa telepon di teks, info, XMP, maupun byte mentah', () => {
    assert.equal(parsed.info.Title, 'Jane Sample Doe – CV');
    const all = JSON.stringify(parsed.info) + parsed.xmp;
    assert.ok(!all.includes(FAKE_PHONE) && !digits(all).includes(digits(FAKE_PHONE)), 'telepon bocor di metadata');
    assert.ok(!parsed.text.includes(FAKE_PHONE) && !digits(parsed.text).includes(digits(FAKE_PHONE)), 'telepon bocor di teks');
    assert.ok(!pdf.toString('latin1').includes(FAKE_PHONE), 'telepon bocor di byte');
  });

  test('variant=public eksplisit; admin yang login tetap mendapat varian publik', async () => {
    for (const [q, c] of [['?variant=public', undefined], ['?variant=public', ADMIN], ['', ADMIN]]) {
      const r = await get(ctx.base, q, c);
      assert.equal(r.status, 200);
      assert.ok(!(await readPdf(await buf(r))).text.includes(FAKE_PHONE), 'telepon bocor');
    }
  });
});

describe('GET /api/cv?variant=full', () => {
  let ctx;
  before(async () => {
    ctx = await start();
  });

  test('401 tanpa login, 401 token rusak, 403 bukan ADMIN (JSON standar)', async () => {
    let r = await get(ctx.base, '?variant=full');
    assert.equal(r.status, 401);
    assert.equal((await r.json()).error.code, 'UNAUTHORIZED');
    r = await get(ctx.base, '?variant=full', 'access_token=abc');
    assert.equal(r.status, 401);
    r = await get(ctx.base, '?variant=full', OTHER);
    assert.equal(r.status, 403);
    assert.equal((await r.json()).error.code, 'FORBIDDEN');
  });

  test('admin: PDF memuat telepon, no-store, nama berkas sama', async () => {
    const r = await get(ctx.base, '?variant=full', ADMIN);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal(r.headers.get('content-disposition'), 'attachment; filename="Muhamad-Haidar-Ijlal-CV.pdf"');
    const parsed = await readPdf(await buf(r));
    assert.ok(parsed.text.includes(FAKE_PHONE), 'telepon harus ada di varian full');
  });
});

describe('validasi query', () => {
  let ctx;
  before(async () => {
    ctx = await start();
  });
  for (const q of ['?variant=admin', '?variant=', '?variant=public&variant=full', '?foo=1', '?variant=FULL']) {
    test(`422 untuk ${q}`, async () => {
      const r = await get(ctx.base, q, ADMIN);
      assert.equal(r.status, 422);
      const body = await r.json();
      assert.equal(body.success, false);
      assert.equal(body.error.code, 'VALIDATION_ERROR');
      assert.ok(body.error.details && Object.keys(body.error.details).length > 0);
    });
  }
  test('variant tak dikenal tanpa login -> 422 (bukan 401, bukan PDF)', async () => {
    assert.equal((await get(ctx.base, '?variant=admin')).status, 422);
  });
});

describe('kegagalan -> error JSON, bukan PDF', () => {
  const expectJson = async (r, status, code) => {
    assert.equal(r.status, status);
    assert.match(r.headers.get('content-type'), /application\/json/);
    assert.equal((await r.json()).error.code, code);
  };
  let restore;
  before(() => {
    restore = console.error;
    console.error = () => {}; // error 500 sengaja; jangan penuhi keluaran tes
  });
  after(() => {
    console.error = restore;
  });

  test('data tidak lengkap -> 409 CV_INCOMPLETE', async () => {
    const cv = { buildCvData: async ({ variant }) => assembleCvData({ settings: {}, journey: [], projects: [], skills: [] }, variant) };
    const { base } = await start({ cv });
    await expectJson(await get(base), 409, 'CV_INCOMPLETE');
  });

  test('data cacat bagi template -> 500 CV_RENDER_FAILED', async () => {
    const cv = { buildCvData: async () => ({ variant: 'public', header: {} }) };
    const { base } = await start({ cv });
    await expectJson(await get(base), 500, 'CV_RENDER_FAILED');
  });

  test('Chromium gagal diluncurkan -> 500; permintaan berikut berhasil (peluncuran diulang)', async () => {
    let calls = 0;
    const renderer = createCvPdfRenderer({
      launch: (o) => (++calls === 1 ? Promise.reject(new Error('boom')) : puppeteer.launch(o)),
    });
    const { base } = await start({ renderer });
    await expectJson(await get(base), 500, 'CV_RENDER_FAILED');
    const r = await get(base);
    assert.equal(r.status, 200);
    assert.equal(magic(await buf(r)), '%PDF-');
    assert.equal(calls, 2);
  });

  test('browser crash -> relaunch otomatis', async () => {
    let browser;
    const renderer = createCvPdfRenderer({ launch: async (o) => (browser = await puppeteer.launch(o)) });
    const { base } = await start({ renderer });
    assert.equal((await get(base)).status, 200);
    browser.process().kill('SIGKILL');
    await new Promise((r) => setTimeout(r, 500));
    const r = await get(base);
    assert.equal(r.status, 200);
    assert.equal(magic(await buf(r)), '%PDF-');
  });

  test('font Carlito hilang -> render gagal (tanpa fallback font), bukan PDF', async () => {
    const renderer = createCvPdfRenderer({ fontsDir: `${tmpdir()}/tidak-ada-font/` });
    const { base } = await start({ renderer });
    await expectJson(await get(base), 500, 'CV_RENDER_FAILED');
    assert.deepEqual(renderer.stats(), { active: 0, queued: 0 });
  });

  test('timeout -> 504 CV_RENDER_TIMEOUT, tidak ada tab tersisa', async () => {
    let browser;
    const renderer = createCvPdfRenderer({ timeoutMs: 1, launch: async (o) => (browser = await puppeteer.launch(o)) });
    const { base } = await start({ renderer });
    await expectJson(await get(base), 504, 'CV_RENDER_TIMEOUT');
    await new Promise((r) => setTimeout(r, 1500)); // beri waktu pekerjaan yang dibatalkan menutup tab-nya
    assert.equal(await renderer.pageCount(), 1); // hanya tab kosong bawaan Chromium
    assert.deepEqual(renderer.stats(), { active: 0, queued: 0 });
    assert.ok(browser);
  });
});

describe('BE-10c: render bersamaan, antrean, rate limit', () => {
  test('6 permintaan serentak sukses, maks 2 render aktif, tidak ada halaman bocor', async () => {
    const renderer = createCvPdfRenderer({ maxConcurrent: 2, maxQueue: 10 });
    const { base } = await start({ renderer });
    assert.equal((await get(base)).status, 200); // pemanasan
    const baseline = await renderer.pageCount();
    let peak = 0;
    const sampler = setInterval(() => (peak = Math.max(peak, renderer.stats().active)), 5);
    const results = await Promise.all(
      Array.from({ length: 6 }, () => get(base).then(async (r) => [r.status, magic(await buf(r))])),
    );
    clearInterval(sampler);
    assert.deepEqual(results, Array(6).fill([200, '%PDF-']));
    assert.ok(peak >= 1 && peak <= 2, `render aktif puncak ${peak}`);
    assert.equal(await renderer.pageCount(), baseline);
    assert.deepEqual(renderer.stats(), { active: 0, queued: 0 });
  });

  test('antrean penuh -> 503 CV_BUSY + Retry-After; sisanya selesai; slot kembali bebas', async () => {
    const renderer = createCvPdfRenderer({ maxConcurrent: 1, maxQueue: 1 });
    const { base } = await start({ renderer });
    assert.equal((await get(base)).status, 200);
    const rs = await Promise.all(Array.from({ length: 5 }, () => get(base)));
    const statuses = rs.map((r) => r.status);
    assert.ok(statuses.includes(503) && statuses.includes(200), statuses.join());
    for (const r of rs.filter((x) => x.status === 503)) {
      assert.equal((await r.json()).error.code, 'CV_BUSY');
      assert.ok(Number(r.headers.get('retry-after')) > 0);
    }
    assert.deepEqual(renderer.stats(), { active: 0, queued: 0 });
    assert.equal((await get(base)).status, 200);
  });

  test('rate limit per IP -> 429 RATE_LIMITED + Retry-After', async () => {
    const renderer = { renderPdf: async () => ({ pdf: Buffer.from('%PDF-1.4 x'), pages: 1 }), close: async () => {} };
    const { base } = await start({ renderer, envExtra: { CV_RATE_LIMIT_MAX: '3' } });
    for (let i = 0; i < 3; i += 1) assert.equal((await get(base)).status, 200);
    const r = await get(base);
    assert.equal(r.status, 429);
    assert.equal((await r.json()).error.code, 'RATE_LIMITED');
    assert.ok(Number(r.headers.get('retry-after')) > 0);
  });
});

describe('isolasi render', () => {
  test('HTML/skrip dari data tampil sebagai teks, tidak dieksekusi dan tidak memicu request eksternal', async () => {
    const payload = '<img src="https://example.invalid/x.png"><script>1</script>';
    const cv = { buildCvData: async () => ({ ...structuredClone(sampleCvPublic), summary: payload }) };
    const { base } = await start({ cv });
    const r = await get(base);
    assert.equal(r.status, 200);
    assert.ok((await readPdf(await buf(r))).text.includes(payload));
  });
});
