// Tes upload gambar (BE-6). Tanpa DB: token admin ditandatangani langsung dengan secret tes.
// File hasil upload dihapus di akhir.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import jwt from 'jsonwebtoken';
import sharp from 'sharp';
import { UPLOADS_DIR } from '../src/config/uploads.js';
import { FRONTEND, startApp, testEnv } from './helpers.js';

const env = testEnv();
const token = jwt.sign({ role: 'ADMIN' }, env.jwt.accessSecret, {
  algorithm: 'HS256',
  subject: randomUUID(),
  expiresIn: 300,
});
const created = [];
let ctx;
let before_files;

before(async () => {
  before_files = new Set(await readdir(UPLOADS_DIR).catch(() => []));
  ctx = await startApp();
});
after(async () => {
  await ctx.close();
  // Bersihkan hanya file yang dibuat tes ini; pastikan tidak ada berkas lain yang tertinggal.
  for (const url of created) await rm(path.join(UPLOADS_DIR, path.basename(url)), { force: true });
  const now = await readdir(UPLOADS_DIR);
  assert.deepEqual(now.filter((f) => !before_files.has(f)), [], 'tes tidak boleh meninggalkan file');
});

async function upload(buf, { name = 'x.jpg', type = 'image/jpeg', field = 'file', auth = true, csrf = true } = {}) {
  const form = new FormData();
  if (buf) form.append(field, new Blob([buf], { type }), name);
  const headers = {};
  if (auth) headers.Cookie = `access_token=${token}`;
  if (csrf) {
    headers['X-Requested-With'] = 'XMLHttpRequest';
    headers.Origin = FRONTEND;
  }
  const res = await fetch(`${ctx.base}/api/admin/uploads`, { method: 'POST', headers, body: form });
  const json = await res.json();
  if (json?.data?.url) created.push(json.data.url);
  return { res, json };
}

const jpegWithExif = () =>
  sharp({ create: { width: 64, height: 48, channels: 3, background: '#c33' } })
    .jpeg()
    .withExif({ IFD0: { Copyright: 'rahasia-exif', Artist: 'rahasia-exif' } })
    .toBuffer();

describe('POST /api/admin/uploads', () => {
  test('401 tanpa login (tidak ada file tersimpan)', async () => {
    const r = await upload(await jpegWithExif(), { auth: false });
    assert.equal(r.res.status, 401);
    assert.equal(r.json.success, false);
    assert.equal(r.json.error.code, 'UNAUTHORIZED');
  });

  test('sukses: WebP, nama UUID, EXIF hilang, bisa di-serve dengan header aman', async () => {
    const input = await jpegWithExif();
    assert.ok((await sharp(input).metadata()).exif, 'prasyarat: input punya EXIF');
    const r = await upload(input, { name: '../../evil name.JPG' });
    assert.equal(r.res.status, 201);
    assert.match(r.json.data.url, /^\/uploads\/[0-9a-f-]{36}\.webp$/);
    assert.deepEqual(Object.keys(r.json.data), ['url']);

    const stored = await readFile(path.join(UPLOADS_DIR, path.basename(r.json.data.url)));
    const meta = await sharp(stored).metadata();
    assert.equal(meta.format, 'webp');
    assert.equal(meta.exif, undefined);
    assert.ok(!stored.includes(Buffer.from('rahasia-exif')));

    const get = await fetch(`${ctx.base}${r.json.data.url}`);
    assert.equal(get.status, 200);
    assert.equal(get.headers.get('content-type'), 'image/webp');
    assert.equal(get.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(get.headers.get('cross-origin-resource-policy'), 'cross-origin');
    await get.arrayBuffer();
  });

  test('PNG dan WebP diterima; gambar besar diperkecil ke batas dimensi', async () => {
    const png = await sharp({ create: { width: 3000, height: 100, channels: 4, background: '#00f' } }).png().toBuffer();
    const r1 = await upload(png, { name: 'a.png', type: 'image/png' });
    assert.equal(r1.res.status, 201);
    const meta = await sharp(await readFile(path.join(UPLOADS_DIR, path.basename(r1.json.data.url)))).metadata();
    assert.equal(meta.width, 2560);
    const webp = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#0f0' } }).webp().toBuffer();
    const r2 = await upload(webp, { name: 'a.webp', type: 'image/webp' });
    assert.equal(r2.res.status, 201);
  });

  test('file palsu (.jpg berisi teks/HTML) -> 422, tidak tersimpan', async () => {
    const r = await upload(Buffer.from('<html><script>alert(1)</script></html>'), { name: 'foto.jpg' });
    assert.equal(r.res.status, 422);
    assert.equal(r.json.error.code, 'VALIDATION_ERROR');
    assert.ok(Array.isArray(r.json.error.details.file));
  });

  test('header JPEG valid tetapi isi rusak -> 422', async () => {
    const good = await jpegWithExif();
    const r = await upload(Buffer.concat([good.subarray(0, 40), randomBytes(50)]), { name: 'rusak.jpg' });
    assert.equal(r.res.status, 422);
  });

  test('tipe tidak didukung (GIF, PDF) walau MIME/ekstensi dipalsukan -> 415', async () => {
    const gif = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#fff' } }).gif().toBuffer();
    const r1 = await upload(gif, { name: 'a.jpg', type: 'image/jpeg' });
    assert.equal(r1.res.status, 415);
    assert.equal(r1.json.error.code, 'UNSUPPORTED_MEDIA_TYPE');
    const r2 = await upload(Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n'.padEnd(2000, ' ')), { name: 'a.png', type: 'image/png' });
    assert.equal(r2.res.status, 415);
  });

  test('> 5 MB -> 413 standar', async () => {
    const r = await upload(Buffer.alloc(5 * 1024 * 1024 + 1024, 1), { name: 'besar.jpg' });
    assert.equal(r.res.status, 413);
    assert.equal(r.json.error.code, 'PAYLOAD_TOO_LARGE');
  });

  test('dimensi piksel berlebihan (decompression bomb) -> 422', async () => {
    const bomb = await sharp({ create: { width: 7000, height: 7000, channels: 3, background: '#000' } }).png({ compressionLevel: 9 }).toBuffer();
    assert.ok(bomb.length < 5 * 1024 * 1024, 'prasyarat: PNG kecil');
    const r = await upload(bomb, { name: 'bomb.png', type: 'image/png' });
    assert.equal(r.res.status, 422);
  });

  test('tanpa file / field salah / body bukan multipart -> 422', async () => {
    assert.equal((await upload(null)).res.status, 422);
    const wrong = await upload(await jpegWithExif(), { field: 'image' });
    assert.equal(wrong.res.status, 422);
    assert.ok(wrong.json.error.details.file);
    const res = await fetch(`${ctx.base}/api/admin/uploads`, {
      method: 'POST',
      headers: {
        Cookie: `access_token=${token}`,
        'X-Requested-With': 'XMLHttpRequest',
        Origin: FRONTEND,
        'Content-Type': 'application/json',
      },
      body: '{}',
    });
    assert.equal(res.status, 422);
  });
});

describe('GET /uploads', () => {
  test('tanpa listing direktori dan tanpa akses selain <uuid>.webp', async () => {
    for (const p of ['/uploads', '/uploads/', '/uploads/.gitkeep', '/uploads/..%2fpackage.json', '/uploads/abc.webp']) {
      const res = await fetch(`${ctx.base}${p}`);
      assert.equal(res.status, 404, p);
      await res.text();
    }
  });
});
