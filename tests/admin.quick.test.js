// Tes BE-5: urut-ulang batch atomik + toggle ringan, terhadap DB lokal portfolio_dev.
// Data tes dibuat lewat API dengan penanda unik dan DIHAPUS di akhir. Urut-ulang mensyaratkan himpunan id
// SAMA PERSIS dengan seluruh baris lensa; agar baris seed tidak ikut berubah, urut-ulang yang sukses dites
// lewat route palsu (/fake/admin) yang repo-nya dibatasi ke baris tes (opsi `scope`). Pada route asli
// (/api/admin) hanya penolakan yang dites, dan baris seed diverifikasi tidak berubah.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { disconnectPrisma, getPrisma } from '../src/config/prisma.js';
import { createAdminRoutes } from '../src/routes/admin.routes.js';
import { createBlogAdminService } from '../src/services/admin-blog.service.js';
import {
  createCategoryAdminService, createJourneyAdminService, createPrincipleAdminService, createProjectAdminService,
  createSiteAdminService, createSocialAdminService, createTechStackAdminService,
} from '../src/services/admin-content.service.js';
import { createQuickServices } from '../src/services/admin-quick.service.js';
import { hashPassword } from '../src/utils/password.js';
import { signAccessToken } from '../src/utils/tokens.js';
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

const PASSWORD = 'tes-password-admin-123';
const tag = randomUUID().slice(0, 8);
const email = `admin-quick-${tag}@example.test`;
const created = { project: [], techStack: [], journey: [], principle: [], blogPost: [], blogCategory: [] };
const CREATED_KEY = { project: 'project', techStack: 'techStack', journeyEntry: 'journey', principle: 'principle' };
let failAt = null; // indeks update yang dibuat gagal (tes atomik)
let ctx;
let userId;
let jar = '';
const A = '/api/admin';
const F = '/fake/admin';

async function call(path, { method = 'GET', body, cookie = jar, csrf = true } = {}) {
  const h = {};
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (cookie) h.Cookie = cookie;
  if (method !== 'GET' && csrf) {
    h['X-Requested-With'] = 'XMLHttpRequest';
    h.Origin = FRONTEND;
  }
  const res = await fetch(`${ctx.base}${path}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}
const expect422 = (r, field, fragment) => {
  assert.equal(r.status, 422, JSON.stringify(r.json));
  assert.equal(r.json.error.code, 'VALIDATION_ERROR');
  assert.ok(r.json.error.details[field], `harus ada error "${field}": ${JSON.stringify(r.json.error.details)}`);
  if (fragment) assert.match(r.json.error.details[field].join(' '), fragment);
};
async function make(kind, path, body) {
  const r = await call(`${A}/${path}`, { method: 'POST', body });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  created[kind].push(r.json.data.id);
  return r.json.data;
}
const ids = (rows) => rows.map((r) => r.id);
const pub = (p) => call(`/api${p}`, { cookie: '' });

before(async () => {
  if (skip) return;
  const user = await getPrisma().user.create({ data: { email, passwordHash: await hashPassword(PASSWORD), role: 'ADMIN' } });
  userId = user.id;
  const real = {
    projects: createProjectAdminService(), techStack: createTechStackAdminService(), journey: createJourneyAdminService(),
    principles: createPrincipleAdminService(), blogCategories: createCategoryAdminService(), blogPosts: createBlogAdminService(),
    socialLinks: createSocialAdminService(), site: createSiteAdminService(),
  };
  const quick = createQuickServices({
    reorderOptions: (model) => ({
      scope: { id: { in: created[CREATED_KEY[model]] ?? [] } }, // baris seed tak pernah ikut
      onUpdate: async (_id, i) => {
        if (failAt === i) throw new Error('kegagalan sengaja (tes atomik)');
      },
    }),
  });
  ctx = await startApp({}, (app) => app.use(F, createAdminRoutes({ ...real, quick })));
  const res = await fetch(`${ctx.base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest', Origin: FRONTEND },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  assert.equal(res.status, 200);
  jar = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
});

after(async () => {
  if (skip) return;
  const db = getPrisma();
  await ctx.close();
  await db.blogPost.deleteMany({ where: { id: { in: created.blogPost } } });
  await db.blogCategory.deleteMany({ where: { id: { in: created.blogCategory } } });
  await db.project.deleteMany({ where: { id: { in: created.project } } });
  await db.techStack.deleteMany({ where: { id: { in: created.techStack } } });
  await db.journeyEntry.deleteMany({ where: { id: { in: created.journey } } });
  await db.principle.deleteMany({ where: { id: { in: created.principle } } });
  await db.user.deleteMany({ where: { id: userId } });
  await disconnectPrisma();
});

const site = (n, over = {}) => ({
  title: `Q${n} ${tag}`, slug: `q${n}-${tag}`, category: 'Tes', type: 'webapp', year: '2026', summary: 'Ringkasan', isActive: false, ...over,
});
const cvOnly = (n, section, over = {}) => ({
  title: `CV${n} ${tag}`, showInSite: false, showInCv: true, cvSection: section, cvTitle: `CV ${n}`, ...over,
});

describe('autentikasi & otorisasi', { skip }, () => {
  test('tanpa login 401; tanpa header CSRF 403; role bukan ADMIN 403', async () => {
    const targets = [['PUT', 'projects/order'], ['PUT', 'tech-stack/order'], ['PUT', 'journey/order'], ['PUT', 'principles/order'],
      ['PUT', 'social-links/order'], ['PATCH', 'projects/1'], ['PATCH', 'tech-stack/1'], ['PATCH', 'journey/1'],
      ['PATCH', 'principles/1'], ['PATCH', 'social-links/1'], ['PATCH', 'blog-posts/1']];
    for (const [m, p] of targets) {
      for (const base of [A, F]) {
        assert.equal((await call(`${base}/${p}`, { method: m, body: {}, cookie: '' })).status, 401, `${m} ${base}/${p}`);
        assert.equal((await call(`${base}/${p}`, { method: m, body: {}, csrf: false })).status, 403, `csrf ${m} ${base}/${p}`);
      }
    }
    const token = signAccessToken({ id: userId, role: 'USER' }, testEnv().jwt);
    for (const base of [A, F]) {
      const r = await call(`${base}/projects/order`, { method: 'PUT', body: { lens: 'site', ids: [1] }, cookie: `access_token=${token}` });
      assert.equal(r.status, 403, base);
    }
  });
});

describe('urut-ulang proyek', { skip }, () => {
  const s = []; // proyek situs
  const cvJ = []; // CV-saja bagian JMTO
  let cvE; // CV-saja bagian EARLIER
  before(async () => {
    if (skip) return;
    for (const n of [1, 2, 3]) s.push(await make('project', 'projects', site(n)));
    for (const n of [4, 5, 6]) cvJ.push(await make('project', 'projects', cvOnly(n, 'JMTO')));
    cvE = await make('project', 'projects', cvOnly(7, 'EARLIER'));
  });
  const adminRows = async () => (await call(`${A}/projects`)).json.data.filter((p) => created.project.includes(p.id));

  test('lensa situs: urutan baru tersimpan, baris CV-saja tak tersentuh', async () => {
    const before = Object.fromEntries((await adminRows()).map((p) => [p.id, p]));
    const want = [s[2].id, s[0].id, s[1].id];
    const r = await call(`${F}/projects/order`, { method: 'PUT', body: { lens: 'site', ids: want } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual(r.json.data, { lens: 'site', ids: want });
    const now = Object.fromEntries((await adminRows()).map((p) => [p.id, p]));
    assert.deepEqual(want.map((id) => now[id].sortOrder), [1, 2, 3]);
    for (const p of [...cvJ, cvE]) {
      assert.equal(now[p.id].sortOrder, before[p.id].sortOrder);
      assert.equal(now[p.id].cvSortOrder, before[p.id].cvSortOrder);
    }
  });

  test('lensa CV per bagian: hanya cv_sort_order bagian itu', async () => {
    const before = Object.fromEntries((await adminRows()).map((p) => [p.id, p]));
    const want = [cvJ[2].id, cvJ[0].id, cvJ[1].id];
    assert.equal((await call(`${F}/projects/order`, { method: 'PUT', body: { lens: 'cv', cvSection: 'JMTO', ids: want } })).status, 200);
    const now = Object.fromEntries((await adminRows()).map((p) => [p.id, p]));
    assert.deepEqual(want.map((id) => now[id].cvSortOrder), [1, 2, 3]);
    assert.equal(now[cvJ[0].id].sortOrder, before[cvJ[0].id].sortOrder, 'sort_order situs tak berubah');
    assert.equal(now[cvE.id].cvSortOrder, before[cvE.id].cvSortOrder, 'bagian lain tak berubah');
    for (const p of s) assert.equal(now[p.id].cvSortOrder, before[p.id].cvSortOrder);
  });

  test('validasi: duplikat, id asing, kurang (409), field/lensa salah', async () => {
    const put = (body) => call(`${F}/projects/order`, { method: 'PUT', body });
    const before = JSON.stringify(await adminRows());
    expect422(await put({ lens: 'site', ids: [s[0].id, s[1].id, s[0].id] }), 'ids.2', /lebih dari sekali/);
    expect422(await put({ lens: 'site', ids: [s[0].id, s[1].id, s[2].id, cvJ[0].id] }), 'ids.3', /tidak ada pada/);
    expect422(await put({ lens: 'site', ids: [s[0].id, s[1].id, 2147483000] }), 'ids.2');
    expect422(await put({ lens: 'cv', cvSection: 'EARLIER', ids: [cvE.id, cvJ[0].id] }), 'ids.1');
    const missing = await put({ lens: 'site', ids: [s[0].id, s[1].id] });
    assert.equal(missing.status, 409);
    assert.equal(missing.json.error.code, 'CONFLICT');
    assert.match(missing.json.error.details.ids[0], new RegExp(String(s[2].id)));
    expect422(await put({ lens: 'cv', ids: [cvE.id] }), 'cvSection');
    expect422(await put({ lens: 'cv', cvSection: 'XYZ', ids: [cvE.id] }), 'cvSection');
    expect422(await put({ lens: 'both', ids: [1] }), 'lens');
    expect422(await put({ lens: 'site', ids: [] }), 'ids');
    expect422(await put({ lens: 'site', ids: ['1'] }), 'ids.0');
    expect422(await put({ lens: 'site', ids: [1], extra: 1 }), 'extra', /tidak dikenal/);
    expect422(await put({ lens: 'site', cvSection: 'JMTO', ids: [1] }), 'cvSection', /tidak dikenal/);
    assert.equal(JSON.stringify(await adminRows()), before, 'tak ada yang berubah setelah semua penolakan');
  });

  test('atomik: gagal di tengah -> tak ada perubahan', async () => {
    const before = JSON.stringify(await adminRows());
    failAt = 1; // update ke-2 melempar setelah update ke-1 sudah ditulis di dalam transaksi
    const r = await call(`${F}/projects/order`, { method: 'PUT', body: { lens: 'site', ids: [s[1].id, s[2].id, s[0].id] } });
    failAt = null;
    assert.equal(r.status, 500);
    assert.equal(JSON.stringify(await adminRows()), before);
  });

  test('route asli: himpunan tes saja != seluruh baris lensa -> 409 dan data seed utuh', async () => {
    const seed = async () => JSON.stringify((await call(`${A}/projects`)).json.data.filter((p) => !created.project.includes(p.id)));
    const before = await seed();
    const r = await call(`${A}/projects/order`, { method: 'PUT', body: { lens: 'site', ids: ids(s) } });
    assert.equal(r.status, 409, JSON.stringify(r.json));
    assert.equal(await seed(), before);
  });

  test('tercermin di endpoint publik: urutan situs dan aktif/nonaktif', async () => {
    const want = [s[1].id, s[2].id, s[0].id];
    assert.equal((await call(`${F}/projects/order`, { method: 'PUT', body: { lens: 'site', ids: want } })).status, 200);
    for (const p of s) assert.equal((await call(`${A}/projects/${p.id}`, { method: 'PATCH', body: { isActive: true } })).status, 200);
    const list = (await pub('/projects')).json.data;
    const slugs = list.map((p) => p.slug).filter((x) => x.endsWith(`-${tag}`));
    assert.deepEqual(slugs, [s[1], s[2], s[0]].map((p) => p.slug));
    assert.equal(list.some((p) => String(p.title).startsWith('CV')), false, 'CV-saja tak tampil');
    assert.equal((await call(`${A}/projects/${s[0].id}`, { method: 'PATCH', body: { isActive: false } })).status, 200);
    assert.equal((await pub(`/projects/${s[0].slug}`)).status, 404);
    assert.equal((await pub(`/projects/${s[1].slug}`)).status, 200);
  });
});

describe('toggle proyek', { skip }, () => {
  let p;
  let c;
  before(async () => {
    if (skip) return;
    p = await make('project', 'projects', site(11));
    c = await make('project', 'projects', cvOnly(12, 'PERSONAL'));
  });
  const patch = (id, body) => call(`${A}/projects/${id}`, { method: 'PATCH', body });

  test('isActive & isFeatured: respons DTO penuh dan terbaca di publik', async () => {
    const r = await patch(p.id, { isActive: true, isFeatured: true });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.data.isActive, true);
    assert.equal(r.json.data.isFeatured, true);
    assert.equal(r.json.data.slug, p.slug);
    const pubRow = (await pub('/projects')).json.data.find((x) => x.slug === p.slug);
    assert.equal(pubRow.isFeatured, true);
    assert.equal((await patch(p.id, { isFeatured: false })).json.data.isFeatured, false);
  });
  test('slug tetap terkunci setelah aktif lewat toggle', async () => {
    const put = await call(`${A}/projects/${p.id}`, { method: 'PUT', body: site(11, { slug: `baru-${tag}`, isActive: true }) });
    expect422(put, 'slug', /terkunci/);
  });
  test('aturan lintas-field BE-4 dihormati', async () => {
    expect422(await patch(c.id, { isFeatured: true }), 'isFeatured');
    expect422(await patch(c.id, { showInCv: false }), 'showInCv', /situs, di CV/);
    const r = await patch(p.id, { showInCv: true });
    expect422(r, 'cvSection');
    expect422(r, 'cvTitle');
    assert.equal((await call(`${A}/projects/${p.id}`)).json.data.showInCv, false);
    const full = await call(`${A}/projects/${p.id}`, {
      method: 'PUT', body: site(11, { isActive: true, showInCv: true, cvSection: 'JMTO', cvTitle: 'Judul CV' }),
    });
    assert.equal(full.status, 200, JSON.stringify(full.json));
    assert.equal((await patch(p.id, { showInCv: false })).json.data.showInCv, false);
    assert.equal((await patch(p.id, { showInCv: true })).json.data.showInCv, true);
  });
  test('body tidak valid: kosong, field asing, tipe salah, id tak ada/rusak', async () => {
    expect422(await patch(p.id, {}), '_', /minimal satu/);
    expect422(await patch(p.id, { slug: 'x' }), 'slug', /tidak dikenal/);
    expect422(await patch(p.id, { title: 'x' }), 'title', /tidak dikenal/);
    expect422(await patch(p.id, { isActive: 'true' }), 'isActive');
    assert.equal((await patch(2147483000, { isActive: true })).status, 404);
    assert.equal((await patch('abc', { isActive: true })).status, 404);
  });
});

describe('urut-ulang & toggle tech stack', { skip }, () => {
  const s = [];
  const cv = [];
  before(async () => {
    if (skip) return;
    for (const n of [1, 2]) s.push(await make('techStack', 'tech-stack', { name: `TS${n} ${tag}`, logo: 'laravel', isActive: true }));
    for (const n of [3, 4]) {
      cv.push(await make('techStack', 'tech-stack', {
        name: `TC${n} ${tag}`, showInSite: false, showInCv: true, cvGroup: 'TOOLS', cvRowText: 'a, b',
      }));
    }
  });
  test('lensa situs dan lensa CV per grup', async () => {
    const rows = async () => (await call(`${A}/tech-stack`)).json.data.filter((t) => created.techStack.includes(t.id));
    assert.equal((await call(`${F}/tech-stack/order`, { method: 'PUT', body: { lens: 'site', ids: [s[1].id, s[0].id] } })).status, 200);
    assert.equal((await call(`${F}/tech-stack/order`, { method: 'PUT', body: { lens: 'cv', cvGroup: 'TOOLS', ids: [cv[1].id, cv[0].id] } })).status, 200);
    const m = Object.fromEntries((await rows()).map((t) => [t.id, t]));
    assert.deepEqual([m[s[1].id].sortOrder, m[s[0].id].sortOrder], [1, 2]);
    assert.deepEqual([m[cv[1].id].cvSortOrder, m[cv[0].id].cvSortOrder], [1, 2]);
    expect422(await call(`${F}/tech-stack/order`, { method: 'PUT', body: { lens: 'cv', cvGroup: 'BACKEND', ids: [cv[0].id] } }), 'ids.0');
    const pubNames = (await pub('/tech-stack')).json.data.map((t) => t.name).filter((x) => x.endsWith(tag));
    assert.deepEqual(pubNames, [`TS2 ${tag}`, `TS1 ${tag}`]);
  });
  test('toggle: showInCv butuh kolom CV; baris CV-saja tak boleh keluar dari CV; isActive tercermin', async () => {
    const patch = (id, b) => call(`${A}/tech-stack/${id}`, { method: 'PATCH', body: b });
    const r = await patch(s[0].id, { showInCv: true });
    expect422(r, 'cvGroup');
    expect422(r, 'cvRowText');
    expect422(await patch(cv[0].id, { showInCv: false }), 'showInCv');
    expect422(await patch(s[0].id, { isFeatured: true }), 'isFeatured', /tidak dikenal/);
    assert.equal((await patch(s[0].id, { isActive: false })).json.data.isActive, false);
    assert.equal((await pub('/tech-stack')).json.data.some((t) => t.name === `TS1 ${tag}`), false);
  });
});

describe('journey dan principles', { skip }, () => {
  const j = [];
  const pr = [];
  before(async () => {
    if (skip) return;
    for (const n of [1, 2, 3]) {
      j.push(await make('journey', 'journey', { kind: 'Work', title: `J${n} ${tag}`, place: 'PT', startDate: '2024-04', isActive: true }));
    }
    for (const n of [1, 2, 3]) pr.push(await make('principle', 'principles', { title: `P${n} ${tag}`, body: 'Isi', isActive: true }));
  });
  test('reorder (tanpa lensa) dan tercermin di publik', async () => {
    const jWant = [j[2].id, j[0].id, j[1].id];
    const pWant = [pr[1].id, pr[2].id, pr[0].id];
    assert.equal((await call(`${F}/journey/order`, { method: 'PUT', body: { ids: jWant } })).status, 200);
    assert.equal((await call(`${F}/principles/order`, { method: 'PUT', body: { ids: pWant } })).status, 200);
    const jr = (await call(`${A}/journey`)).json.data.filter((x) => created.journey.includes(x.id));
    assert.deepEqual(ids(jr), jWant);
    const pubP = (await pub('/principles')).json.data.map((x) => x.title).filter((t) => t.endsWith(tag));
    assert.deepEqual(pubP, [pr[1], pr[2], pr[0]].map((x) => x.title));
    expect422(await call(`${F}/journey/order`, { method: 'PUT', body: { lens: 'site', ids: jWant } }), 'lens', /tidak dikenal/);
    assert.equal((await call(`${F}/journey/order`, { method: 'PUT', body: { ids: [j[0].id] } })).status, 409);
    assert.equal((await call(`${A}/principles/order`, { method: 'PUT', body: { ids: ids(pr) } })).status, 409);
  });
  test('atomik journey', async () => {
    const snap = async () => JSON.stringify((await call(`${A}/journey`)).json.data.filter((x) => created.journey.includes(x.id)));
    const before = await snap();
    failAt = 2;
    const r = await call(`${F}/journey/order`, { method: 'PUT', body: { ids: [j[0].id, j[1].id, j[2].id] } });
    failAt = null;
    assert.equal(r.status, 500);
    assert.equal(await snap(), before);
  });
  test('toggle isActive/showInCv journey, isActive principle', async () => {
    const r = await call(`${A}/journey/${j[0].id}`, { method: 'PATCH', body: { showInCv: true, isActive: false } });
    assert.equal(r.status, 200);
    assert.equal(r.json.data.showInCv, true);
    assert.equal(r.json.data.isActive, false);
    assert.equal((await pub('/journey')).json.data.some((x) => x.title === `J1 ${tag}`), false);
    const p = await call(`${A}/principles/${pr[0].id}`, { method: 'PATCH', body: { isActive: false } });
    assert.equal(p.json.data.isActive, false);
    expect422(await call(`${A}/principles/${pr[0].id}`, { method: 'PATCH', body: { showInCv: true } }), 'showInCv', /tidak dikenal/);
  });
});

describe('social-links (validasi saja, seed tak disentuh)', { skip }, () => {
  test('422/404 sebelum menyentuh data', async () => {
    expect422(await call(`${A}/social-links/order`, { method: 'PUT', body: { ids: [1, 1] } }), 'ids.1');
    expect422(await call(`${A}/social-links/1`, { method: 'PATCH', body: {} }), '_');
    assert.equal((await call(`${A}/social-links/2147483000`, { method: 'PATCH', body: { isActive: false } })).status, 404);
  });
});

describe('toggle tulisan blog', { skip }, () => {
  let cat;
  const post = (n, over = {}) => ({
    slug: `qp${n}-${tag}`, title: `Post ${n}`, excerpt: 'Ringkas', categoryId: cat.id, isActive: false, ...over,
  });
  before(async () => {
    if (skip) return;
    cat = await make('blogCategory', 'blog-categories', { name: `Kat ${tag}`, slug: `kat-${tag}` });
  });
  test('aktif butuh >= 1 blok; published_at otomatis, tetap saat ditarik, tak berubah saat aktif ulang', async () => {
    const empty = await make('blogPost', 'blog-posts', post(1));
    const patch = (id, b) => call(`${A}/blog-posts/${id}`, { method: 'PATCH', body: b });
    expect422(await patch(empty.id, { isActive: true }), 'content', /minimal satu blok/);
    assert.equal((await call(`${A}/blog-posts/${empty.id}`)).json.data.publishedAt, null);

    const full = await make('blogPost', 'blog-posts', post(2, { content: [{ type: 'p', text: 'Halo dunia' }] }));
    assert.equal(full.publishedAt, null);
    const on = await patch(full.id, { isActive: true });
    assert.equal(on.status, 200, JSON.stringify(on.json));
    assert.equal(on.json.data.isActive, true);
    const at = on.json.data.publishedAt;
    assert.ok(at);
    assert.equal((await pub(`/blog/${full.slug}`)).status, 200);
    const off = await patch(full.id, { isActive: false });
    assert.equal(off.json.data.publishedAt, at);
    assert.equal((await pub(`/blog/${full.slug}`)).status, 404);
    const again = await patch(full.id, { isActive: true });
    assert.equal(again.json.data.publishedAt, at);
    const put = await call(`${A}/blog-posts/${full.id}`, {
      method: 'PUT', body: post(2, { slug: `ganti-${tag}`, isActive: true, content: [{ type: 'p', text: 'x' }] }),
    });
    expect422(put, 'slug', /terkunci/);
    expect422(await patch(full.id, { slug: 'x' }), 'slug', /tidak dikenal/);
  });
});
