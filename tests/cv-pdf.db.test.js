// Tes PDF CV terhadap data nyata portfolio_dev (BE-10b). Telepon asli hanya dibandingkan dan TIDAK pernah
// dicetak/disimpan. Satu nilai (cv_summary) diubah sementara lalu DIKEMBALIKAN persis di akhir.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import jwt from 'jsonwebtoken';
import { disconnectPrisma, getPrisma } from '../src/config/prisma.js';
import { closeCvPdfRenderer } from '../src/services/cv-pdf.service.js';
import { startApp, testEnv } from './helpers.js';
import { digits, readPdf } from './pdf-helpers.js';

function localDevDb() {
  try {
    const u = new URL(process.env.DATABASE_URL ?? '');
    return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(u.hostname) && u.pathname === '/portfolio_dev';
  } catch {
    return false;
  }
}
const skip = !localDevDb() && 'butuh DATABASE_URL ke localhost/portfolio_dev';

const env = testEnv();
const ADMIN = `access_token=${jwt.sign({ role: 'ADMIN' }, env.jwt.accessSecret, { algorithm: 'HS256', subject: randomUUID(), expiresIn: 300 })}`;

describe('GET /api/cv terhadap data portfolio_dev', { skip }, () => {
  let ctx;
  let original;
  let phone;
  const get = async (query = '', cookie) => {
    const res = await fetch(`${ctx.base}/api/cv${query}`, { headers: cookie ? { Cookie: cookie } : {} });
    return { res, body: Buffer.from(await res.arrayBuffer()) };
  };

  before(async () => {
    const row = await getPrisma().siteSetting.findUnique({ where: { id: 1 }, select: { phone: true, cvSummary: true } });
    original = row.cvSummary;
    phone = row.phone;
    assert.ok(phone && digits(phone).length >= 6, 'butuh phone terisi di portfolio_dev untuk tes ini');
    ctx = await startApp();
  });
  after(async () => {
    if (ctx) await ctx.close();
    if (original !== undefined) await getPrisma().siteSetting.update({ where: { id: 1 }, data: { cvSummary: original } });
    await closeCvPdfRenderer();
    await disconnectPrisma();
  });

  test('varian publik: PDF valid, tanpa telepon di teks maupun metadata', async () => {
    const { res, body } = await get();
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'application/pdf');
    assert.equal(body.subarray(0, 5).toString('latin1'), '%PDF-');
    const p = await readPdf(body);
    assert.equal(res.headers.get('x-cv-pages'), String(p.pages));
    assert.ok(p.pages >= 1 && p.pages <= 3, 'jumlah halaman wajar');
    assert.ok(p.text.includes('github.com/muhamadijlal') && !p.text.includes('https://github.com'), 'teks tautan GitHub');
    assert.ok(p.text.includes('Karawang, West Java'), 'lokasi header');
    const meta = JSON.stringify(p.info) + p.xmp;
    assert.ok(!p.text.includes(phone) && !digits(p.text).includes(digits(phone)), 'telepon bocor di teks');
    assert.ok(!meta.includes(phone) && !digits(meta).includes(digits(phone)), 'telepon bocor di metadata');
    assert.ok(!body.toString('latin1').includes(phone), 'telepon bocor di byte');
    assert.match(p.info.Title, / – CV$/);
    // Urutan section sesuai UX-4.
    let from = 0;
    for (const s of ['About Me', 'Education', 'Experience', 'Skill', 'Languages']) {
      const i = p.text.indexOf(s, from);
      assert.notEqual(i, -1, `section tidak ada/urutan salah: ${s}`);
      from = i + s.length;
    }
  });

  test('varian full: 401 tanpa login; admin mendapat telepon, no-store', async () => {
    assert.equal((await get('?variant=full')).res.status, 401);
    const { res, body } = await get('?variant=full', ADMIN);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const p = await readPdf(body);
    assert.ok(digits(p.text).includes(digits(phone)), 'telepon harus ada di varian full');
  });

  test('mengubah data lalu unduh ulang menghasilkan CV baru (A14)', async () => {
    const marker = `Marker tes ${randomUUID()}`;
    const before1 = await readPdf((await get()).body);
    assert.ok(!before1.text.includes(marker));
    await getPrisma().siteSetting.update({ where: { id: 1 }, data: { cvSummary: marker } });
    const after1 = await readPdf((await get()).body);
    assert.ok(after1.text.replace(/\s+/g, ' ').includes(marker), 'CV harus memuat ringkasan baru');
    await getPrisma().siteSetting.update({ where: { id: 1 }, data: { cvSummary: original } });
    const after2 = await readPdf((await get()).body);
    assert.ok(!after2.text.includes(marker), 'CV harus kembali setelah data dipulihkan');
  });
});
