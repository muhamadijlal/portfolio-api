import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { routes } from '../src/routes/index.js';

// Tes anti-basi (BE-7): setiap route Express harus tercantum di "Indeks endpoint" docs/api.md
// sebagai `METHOD /path` (sintaks path Express, mis. `/api/admin/projects/:id`), dan sebaliknya.

const apiDoc = readFileSync(new URL('../docs/api.md', import.meta.url), 'utf8');
const authDoc = readFileSync(new URL('../docs/auth.md', import.meta.url), 'utf8');

// Route statis (express.static) bukan `route`, jadi didaftarkan manual: tes di bawah memastikan
// router /uploads memang dipasang di index.js sehingga daftar ini tidak bisa menyimpang diam-diam.
const MANUAL = ['GET /uploads/:uuid.webp'];

function join(a, b) {
  const p = `${a}${b === '/' ? '' : b}`.replace(/\/{2,}/g, '/');
  return p.length > 1 ? p.replace(/\/$/, '') : p;
}

function collect(stack, prefix, out, mounts) {
  for (const layer of stack) {
    if (layer.route) {
      const path = join(prefix, layer.route.path);
      for (const m of Object.keys(layer.route.methods)) if (m !== '_all') out.add(`${m.toUpperCase()} ${path}`);
    } else if (layer.handle?.stack) {
      const next = join(prefix, layer.rawPath ?? '/');
      mounts.add(next);
      collect(layer.handle.stack, next, out, mounts);
    }
  }
}

const found = new Set();
const mounts = new Set();
collect(routes.stack, '', found, mounts);

const indexSection = apiDoc.split(/^## Indeks endpoint$/m)[1]?.split(/^## /m)[0] ?? '';
const documented = new Set(
  [...indexSection.matchAll(/`((?:GET|POST|PUT|PATCH|DELETE) \/[^`\s]*)`/g)].map((m) => m[1]),
);

test('daftar route terbaca dari Express', () => {
  assert.ok(found.size > 60, `hanya ${found.size} route terbaca`);
  assert.ok(mounts.has('/uploads'), 'router /uploads tidak terpasang');
  assert.ok(found.has('GET /health'));
  assert.ok(found.has('GET /api/cv'));
});

test('setiap route Express tercantum di docs/api.md (Indeks endpoint)', () => {
  const missing = [...found].filter((r) => !documented.has(r));
  assert.deepEqual(missing, [], `Route belum terdokumentasi di docs/api.md: ${missing.join(', ')}`);
});

test('tidak ada endpoint di dokumen yang tidak ada di kode', () => {
  const known = new Set([...found, ...MANUAL]);
  const stale = [...documented].filter((r) => !known.has(r));
  assert.deepEqual(stale, [], `Endpoint basi di docs/api.md: ${stale.join(', ')}`);
});

test('endpoint auth juga dirinci di docs/auth.md', () => {
  for (const r of [...found].filter((x) => x.includes(' /api/auth/'))) {
    const [method, path] = r.split(' ');
    assert.ok(authDoc.includes(`${method} ${path}`), `${r} tidak ada di docs/auth.md`);
  }
});

test('dokumen tidak memuat nomor telepon asli', () => {
  // Pola nomor: +kode negara, atau diawali 0 / 62 dengan >= 9 digit (spasi/strip diabaikan).
  for (const [name, text] of [['api.md', apiDoc], ['auth.md', authDoc]]) {
    const hits = [...text.matchAll(/(?<![\w./:-])\+?\d[\d\s().-]{7,}\d/g)]
      .map((m) => m[0].trim())
      .filter((s) => s.replace(/\D/g, '').length >= 9 && /^(\+|0|62)/.test(s));
    assert.deepEqual(hits, [], `${name} memuat pola nomor telepon: ${hits.join(' | ')}`);
  }
});
