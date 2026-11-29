// Tes HTTP admin CRUD (BE-4/4b/4c) terhadap DB lokal portfolio_dev.
// Data tes dibuat lewat API dengan penanda unik dan DIHAPUS di akhir (tabel: projects, tech_stack, journey,
// principles, blog_posts, blog_categories, plus user tes). Data seed tidak diubah/dihapus.
// Tautan sosial dan pengaturan situs (singleton seed) dites dengan repo palsu di memori, bukan data seed.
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
import { hashPassword } from '../src/utils/password.js';
import { computeReadingMinutes } from '../src/utils/reading-time.js';
import { blogContent } from '../seed/data/blogContent.js';
import { FRONTEND, startApp } from './helpers.js';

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
const tag = randomUUID().slice(0, 8); // penanda data tes
const email = `admin-crud-${tag}@example.test`;
const IMG = `/uploads/${randomUUID()}.webp`;

const created = { project: [], techStack: [], journey: [], principle: [], blogPost: [], blogCategory: [] };
let ctx;
let userId;
let jar = '';

async function call(path, { method = 'GET', body, cookie = jar, base = ctx.base, raw } = {}) {
  const h = {};
  if (body !== undefined || raw !== undefined) h['Content-Type'] = 'application/json';
  if (cookie) h.Cookie = cookie;
  if (method !== 'GET') {
    h['X-Requested-With'] = 'XMLHttpRequest';
    h.Origin = FRONTEND;
  }
  const res = await fetch(`${base}${path}`, { method, headers: h, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}
const A = '/api/admin';
const expect422 = (r, path, fragment) => {
  assert.equal(r.status, 422, JSON.stringify(r.json));
  assert.equal(r.json.error.code, 'VALIDATION_ERROR');
  assert.ok(r.json.error.details[path], `harus ada error "${path}": ${JSON.stringify(r.json.error.details)}`);
  if (fragment) assert.match(r.json.error.details[path].join(' '), fragment);
};
const track = (kind, r) => {
  if (r.json?.data?.id) created[kind].push(r.json.data.id);
  return r;
};

before(async () => {
  if (skip) return;
  const user = await getPrisma().user.create({ data: { email, passwordHash: await hashPassword(PASSWORD), role: 'ADMIN' } });
  userId = user.id;
  // Repo palsu untuk site/social: app memasang routes palsu di /fake/admin (guard asli).
  ctx = await startApp({}, (app) => app.use('/fake/admin', createAdminRoutes(fakeServices())));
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

// ---------------------------------------------------------------- repo palsu (site & social)
function fakeServices() {
  let site = {
    brand: 'B', fullName: 'F', role: 'R', roles: ['a'], location: 'L', email: 'a@b.id', heroBio: 'h', aboutText: 'x',
    portrait: null, portraitLight: null, updatedAt: new Date(),
  };
  const siteRepo = {
    get: async () => site,
    update: async (d) => (site = { ...site, ...d, updatedAt: new Date() }),
  };
  let nextId = 1;
  const rows = [];
  const socialRepo = {
    list: async () => [...rows].sort((a, b) => a.sortOrder - b.sortOrder),
    findById: async (id) => rows.find((r) => r.id === id) ?? null,
    findByKey: async (key) => rows.find((r) => r.key === key) ?? null,
    nextOrder: async () => rows.length + 1,
    create: async (d) => {
      const r = { id: nextId++, ...d };
      rows.push(r);
      return r;
    },
    update: async (id, d) => Object.assign(rows.find((r) => r.id === id), d),
    delete: async (id) => rows.splice(rows.findIndex((r) => r.id === id), 1),
  };
  return {
    site: createSiteAdminService(siteRepo),
    socialLinks: createSocialAdminService(socialRepo),
    projects: createProjectAdminService(),
    techStack: createTechStackAdminService(),
    journey: createJourneyAdminService(),
    principles: createPrincipleAdminService(),
    blogCategories: createCategoryAdminService(),
    blogPosts: createBlogAdminService(),
  };
}

// ---------------------------------------------------------------- auth
describe('autentikasi route admin', { skip }, () => {
  const paths = ['meta', 'projects', 'tech-stack', 'journey', 'principles', 'blog-posts', 'blog-categories', 'social-links', 'site-settings'];
  test('tanpa login: 401 untuk GET semua route (asli dan palsu)', async () => {
    for (const p of paths) {
      assert.equal((await call(`${A}/${p}`, { cookie: '' })).status, 401, p);
      assert.equal((await call(`/fake/admin/${p}`, { cookie: '' })).status, 401, `fake ${p}`);
    }
  });
  test('tanpa login: 401 untuk POST/PUT/PATCH/DELETE; tanpa header CSRF: 403', async () => {
    for (const p of ['projects', 'tech-stack', 'journey', 'principles', 'blog-posts', 'blog-categories', 'social-links']) {
      assert.equal((await call(`${A}/${p}`, { method: 'POST', body: {}, cookie: '' })).status, 401, p);
      assert.equal((await call(`${A}/${p}/1`, { method: 'PUT', body: {}, cookie: '' })).status, 401, p);
      assert.equal((await call(`${A}/${p}/1`, { method: 'DELETE', cookie: '' })).status, 401, p);
    }
    assert.equal((await call(`${A}/site-settings`, { method: 'PATCH', body: { brand: 'x' }, cookie: '' })).status, 401);
    const res = await fetch(`${ctx.base}${A}/projects`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: jar }, body: '{}' });
    assert.equal(res.status, 403);
  });
  test('meta: batas, allowlist bahasa, logo, enum', async () => {
    const r = await call(`${A}/meta`);
    assert.equal(r.status, 200);
    const d = r.json.data;
    assert.deepEqual(d.codeLanguages.map((l) => l.value), ['text', 'bash', 'js', 'jsx', 'json', 'http', 'nginx', 'sql', 'yaml', 'html', 'css']);
    assert.equal(typeof d.limits.blog.maxBlocks, 'number');
    assert.ok(d.techLogos.includes('laravel'));
    assert.deepEqual(d.enums.socialKeys, ['linkedin', 'github', 'email']);
  });
  test('body melebihi batas -> 413; JSON rusak -> 400', async () => {
    const r = await call(`${A}/principles`, { method: 'POST', raw: JSON.stringify({ title: 'x', body: 'y'.repeat(200_000) }) });
    assert.equal(r.status, 413);
    assert.equal(r.json.error.code, 'PAYLOAD_TOO_LARGE');
    assert.equal((await call(`${A}/principles`, { method: 'POST', raw: '{bad' })).status, 400);
  });
  test('id tidak valid / tidak ada -> 404', async () => {
    for (const id of ['abc', '0', '-1', '99999999999', '2147483647']) {
      assert.equal((await call(`${A}/projects/${id}`)).status, 404, id);
    }
  });
});

// ---------------------------------------------------------------- proyek
describe('proyek', { skip }, () => {
  const body = (over = {}) => ({
    title: `Tes ${tag}`, slug: `tes-${tag}`, category: 'Platform', type: 'webapp', year: '2026', summary: 'Ringkasan tes',
    stack: ['Laravel'], isActive: false, ...over,
  });

  test('buat (draf), baca, daftar, ubah, hapus; slug terkunci saat aktif; tampil publik hanya saat aktif', async () => {
    const c = track('project', await call(`${A}/projects`, { method: 'POST', body: body({ isActive: undefined }) }));
    assert.equal(c.status, 201, JSON.stringify(c.json));
    const p = c.json.data;
    assert.equal(p.isActive, false);
    assert.equal(p.title, `Tes ${tag}`);
    assert.ok(p.sortOrder >= 1 && p.cvSortOrder >= 1);
    assert.equal(p.links.length, 0);

    assert.equal((await call(`${A}/projects/${p.id}`)).json.data.slug, `tes-${tag}`);
    assert.ok((await call(`${A}/projects`)).json.data.some((x) => x.id === p.id));
    // draf tidak muncul di publik
    assert.equal((await call(`/api/projects/tes-${tag}`)).status, 404);

    // slug bisa diubah selama draf; detail + gambar + tautan
    const u1 = await call(`${A}/projects/${p.id}`, {
      method: 'PUT',
      body: body({ slug: `tes-${tag}-v2`, image: IMG, role: 'Dev', links: [{ label: 'Live', href: 'https://example.test' }], highlights: ['a'] }),
    });
    assert.equal(u1.status, 200, JSON.stringify(u1.json));
    assert.equal(u1.json.data.slug, `tes-${tag}-v2`);
    assert.equal(u1.json.data.image, IMG);
    assert.equal(u1.json.data.sortOrder, p.sortOrder, 'urutan tidak berubah saat update');

    // aktifkan -> publik 200, slug terkunci
    const act = await call(`${A}/projects/${p.id}`, { method: 'PUT', body: body({ slug: `tes-${tag}-v2`, isActive: true }) });
    assert.equal(act.status, 200);
    assert.equal((await call(`/api/projects/tes-${tag}-v2`)).status, 200);
    const locked = await call(`${A}/projects/${p.id}`, { method: 'PUT', body: body({ slug: `tes-${tag}-v3`, isActive: true }) });
    expect422(locked, 'slug', /terkunci/);
    // meski body sekaligus menonaktifkan, slug tetap terkunci (berdasarkan status tersimpan)
    expect422(await call(`${A}/projects/${p.id}`, { method: 'PUT', body: body({ slug: `tes-${tag}-v3`, isActive: false }) }), 'slug', /terkunci/);
    // tanpa mengubah slug boleh
    const same = await call(`${A}/projects/${p.id}`, { method: 'PUT', body: body({ slug: `tes-${tag}-v2`, title: 'Judul baru', isActive: true }) });
    assert.equal(same.status, 200);
    // nonaktifkan -> slug boleh diubah lagi; publik 404
    assert.equal((await call(`${A}/projects/${p.id}`, { method: 'PUT', body: body({ slug: `tes-${tag}-v2`, isActive: false }) })).status, 200);
    assert.equal((await call(`/api/projects/tes-${tag}-v2`)).status, 404);
    const u3 = await call(`${A}/projects/${p.id}`, { method: 'PUT', body: body({ slug: `tes-${tag}-v3`, isActive: false }) });
    assert.equal(u3.json.data.slug, `tes-${tag}-v3`);

    const del = await call(`${A}/projects/${p.id}`, { method: 'DELETE' });
    assert.deepEqual(del.json, { success: true, data: null });
    assert.equal((await call(`${A}/projects/${p.id}`)).status, 404);
    assert.equal((await call(`${A}/projects/${p.id}`, { method: 'DELETE' })).status, 404);
  });

  test('slug ganda -> 409; baris CV-saja tidak muncul di publik', async () => {
    const a = track('project', await call(`${A}/projects`, { method: 'POST', body: body({ slug: `dup-${tag}` }) }));
    assert.equal(a.status, 201);
    const b = await call(`${A}/projects`, { method: 'POST', body: body({ slug: `dup-${tag}` }) });
    assert.equal(b.status, 409);
    assert.ok(b.json.error.details.slug);
    // update ke slug milik proyek lain -> 409
    const c = track('project', await call(`${A}/projects`, { method: 'POST', body: body({ slug: `dup2-${tag}` }) }));
    assert.equal((await call(`${A}/projects/${c.json.data.id}`, { method: 'PUT', body: body({ slug: `dup-${tag}` }) })).status, 409);

    const cvOnly = track('project', await call(`${A}/projects`, {
      method: 'POST',
      body: { title: `CV ${tag}`, showInSite: false, showInCv: true, cvSection: 'EARLIER', cvTitle: `CV ${tag}`, cvDescription: 'Desc', isActive: true },
    }));
    assert.equal(cvOnly.status, 201, JSON.stringify(cvOnly.json));
    assert.equal(cvOnly.json.data.slug, null);
    const pub = await call('/api/projects');
    assert.ok(!pub.json.data.some((x) => x.title === `CV ${tag}`));
  });

  test('422 per field', async () => {
    expect422(await call(`${A}/projects`, { method: 'POST', body: { title: '' } }), 'title', /Wajib/);
    expect422(await call(`${A}/projects`, { method: 'POST', body: body({ slug: 'Bad Slug' }) }), 'slug');
    expect422(await call(`${A}/projects`, { method: 'POST', body: body({ unknown: 1 }) }), 'unknown', /tidak dikenal/);
    expect422(await call(`${A}/projects`, { method: 'POST', body: body({ image: 'https://evil.test/a.webp' }) }), 'image');
    expect422(await call(`${A}/projects`, { method: 'POST', body: body({ summary: undefined }) }), 'summary');
    expect422(await call(`${A}/projects/1`, { method: 'PUT', body: body({ isActive: undefined }) }), 'isActive');
    assert.equal((await call(`${A}/projects/2147483646`, { method: 'PUT', body: body() })).status, 404);
  });
});

// ---------------------------------------------------------------- tech stack
describe('tech stack', { skip }, () => {
  test('CRUD baris situs; logo wajib dari TECH_LOGOS; baris CV-saja dengan logo null', async () => {
    const c = track('techStack', await call(`${A}/tech-stack`, { method: 'POST', body: { name: `T ${tag}`, logo: 'laravel', isActive: true } }));
    assert.equal(c.status, 201, JSON.stringify(c.json));
    const id = c.json.data.id;
    assert.equal(c.json.data.logo, 'laravel');
    expect422(await call(`${A}/tech-stack`, { method: 'POST', body: { name: 'x', logo: 'cobol' } }), 'logo');
    expect422(await call(`${A}/tech-stack/${id}`, { method: 'PUT', body: { name: 'x', logo: null, isActive: true } }), 'logo');
    expect422(await call(`${A}/tech-stack`, { method: 'POST', body: { name: 'x', logo: 'git', showInCv: true } }), 'cvGroup');

    const upd = await call(`${A}/tech-stack/${id}`, {
      method: 'PUT',
      body: { name: `T ${tag} 2`, logo: 'react', isActive: true, showInCv: true, cvGroup: 'FRONTEND', cvRowText: 'React, Vite' },
    });
    assert.equal(upd.status, 200, JSON.stringify(upd.json));
    assert.equal(upd.json.data.cvGroup, 'FRONTEND');

    const cvOnly = track('techStack', await call(`${A}/tech-stack`, {
      method: 'POST',
      body: { name: `CV ${tag}`, showInSite: false, showInCv: true, cvGroup: 'DATABASE', cvRowLabel: 'Design', cvRowText: 'ERD', isActive: true },
    }));
    assert.equal(cvOnly.status, 201, JSON.stringify(cvOnly.json));
    assert.equal(cvOnly.json.data.logo, null);
    // baris CV-saja tidak ada di publik
    assert.ok(!(await call('/api/tech-stack')).json.data.some((t) => t.name === `CV ${tag}`));

    assert.equal((await call(`${A}/tech-stack/${id}`, { method: 'DELETE' })).status, 200);
    assert.equal((await call(`${A}/tech-stack/${id}`)).status, 404);
  });
});

// ---------------------------------------------------------------- journey
describe('journey', { skip }, () => {
  const body = (over = {}) => ({ kind: 'Work', title: `Dev ${tag}`, place: 'PT Tes', startDate: '2024-04', isActive: false, ...over });
  test('periode bulan disimpan tanggal 1; end null = Present; urutan tanggal divalidasi', async () => {
    const c = track('journey', await call(`${A}/journey`, { method: 'POST', body: body({ cvDetails: ['Poin A'], showInCv: true }) }));
    assert.equal(c.status, 201, JSON.stringify(c.json));
    const j = c.json.data;
    assert.equal(j.startDate, '2024-04');
    assert.equal(j.endDate, null);
    assert.deepEqual(j.cvDetails, ['Poin A']);
    const row = await getPrisma().journeyEntry.findUnique({ where: { id: j.id } });
    assert.equal(row.startDate.toISOString().slice(0, 10), '2024-04-01');
    assert.equal(row.endDate, null);

    const u = await call(`${A}/journey/${j.id}`, { method: 'PUT', body: body({ kind: 'Education', gpa: '3.70', thesis: 'Judul', startDate: '2018-01', endDate: '2022-12' }) });
    assert.equal(u.status, 200, JSON.stringify(u.json));
    assert.equal(u.json.data.endDate, '2022-12');
    const row2 = await getPrisma().journeyEntry.findUnique({ where: { id: j.id } });
    assert.equal(row2.endDate.toISOString().slice(0, 10), '2022-12-01');

    expect422(await call(`${A}/journey/${j.id}`, { method: 'PUT', body: body({ endDate: '2024-03' }) }), 'endDate', /sebelum/);
    expect422(await call(`${A}/journey`, { method: 'POST', body: body({ startDate: '2024-13' }) }), 'startDate');
    expect422(await call(`${A}/journey`, { method: 'POST', body: body({ startDate: '2024-04-01' }) }), 'startDate');
    expect422(await call(`${A}/journey`, { method: 'POST', body: body({ kind: 'Hobby' }) }), 'kind');
    // draf tidak tampil di publik
    assert.ok(!(await call('/api/journey')).json.data.some((x) => x.title === `Dev ${tag}`));
    assert.equal((await call(`${A}/journey/${j.id}`, { method: 'DELETE' })).status, 200);
  });
});

// ---------------------------------------------------------------- prinsip
describe('prinsip', { skip }, () => {
  test('CRUD + validasi', async () => {
    const c = track('principle', await call(`${A}/principles`, { method: 'POST', body: { title: `P ${tag}`, body: 'Isi', isActive: true } }));
    assert.equal(c.status, 201);
    const id = c.json.data.id;
    assert.equal((await call(`${A}/principles/${id}`, { method: 'PUT', body: { title: 'Baru', body: 'Isi 2', isActive: false } })).json.data.isActive, false);
    expect422(await call(`${A}/principles`, { method: 'POST', body: { title: 'x' } }), 'body');
    expect422(await call(`${A}/principles`, { method: 'POST', body: { title: 'x', body: 'y', z: 1 } }), 'z');
    assert.equal((await call(`${A}/principles/${id}`, { method: 'DELETE' })).status, 200);
  });
});

// ---------------------------------------------------------------- kategori blog (BE-4c) & artikel (BE-4b)
describe('kategori blog', { skip }, () => {
  test('CRUD, slug/nama unik (409), hapus yang dipakai -> 409', async () => {
    const c = track('blogCategory', await call(`${A}/blog-categories`, { method: 'POST', body: { name: `Kat ${tag}`, slug: `kat-${tag}` } }));
    assert.equal(c.status, 201, JSON.stringify(c.json));
    const cat = c.json.data;
    assert.equal(cat.postCount, 0);
    assert.equal((await call(`${A}/blog-categories`, { method: 'POST', body: { name: `Kat ${tag}`, slug: `lain-${tag}` } })).status, 409);
    const dupSlug = await call(`${A}/blog-categories`, { method: 'POST', body: { name: `Lain ${tag}`, slug: `kat-${tag}` } });
    assert.equal(dupSlug.status, 409);
    assert.ok(dupSlug.json.error.details.slug);
    expect422(await call(`${A}/blog-categories`, { method: 'POST', body: { name: 'x', slug: 'Bad Slug' } }), 'slug');
    // ubah dirinya sendiri dengan slug yang sama -> boleh
    const u = await call(`${A}/blog-categories/${cat.id}`, { method: 'PUT', body: { name: `Kat ${tag} B`, slug: `kat-${tag}` } });
    assert.equal(u.status, 200, JSON.stringify(u.json));
    assert.ok((await call(`${A}/blog-categories`)).json.data.some((x) => x.id === cat.id));

    // dipakai tulisan -> tidak bisa dihapus (A11)
    const post = track('blogPost', await call(`${A}/blog-posts`, { method: 'POST', body: { slug: `pk-${tag}`, title: 'T', excerpt: 'E', categoryId: cat.id } }));
    assert.equal(post.status, 201, JSON.stringify(post.json));
    assert.equal((await call(`${A}/blog-categories/${cat.id}`)).json.data.postCount, 1);
    const del = await call(`${A}/blog-categories/${cat.id}`, { method: 'DELETE' });
    assert.equal(del.status, 409);
    assert.equal(del.json.error.code, 'CONFLICT');
    assert.match(del.json.error.message, /dipakai 1 tulisan/);
    // setelah tulisan dihapus -> bisa
    assert.equal((await call(`${A}/blog-posts/${post.json.data.id}`, { method: 'DELETE' })).status, 200);
    assert.equal((await call(`${A}/blog-categories/${cat.id}`, { method: 'DELETE' })).status, 200);
    assert.equal((await call(`${A}/blog-categories/${cat.id}`)).status, 404);
  });
});

describe('artikel blog', { skip }, () => {
  let catId;
  before(async () => {
    if (skip) return;
    catId = track('blogCategory', await call(`${A}/blog-categories`, { method: 'POST', body: { name: `ArtKat ${tag}`, slug: `artkat-${tag}` } })).json.data.id;
  });
  const content = blogContent['struktur-folder-react'];
  const body = (over = {}) => ({ slug: `art-${tag}`, title: `Artikel ${tag}`, excerpt: 'Ringkasan', categoryId: catId, tone: 'cobalt', content, isActive: false, ...over });

  test('draf: reading_minutes otomatis, published_at null; konten tersimpan tanpa transform', async () => {
    const c = track('blogPost', await call(`${A}/blog-posts`, { method: 'POST', body: body({ isActive: undefined }) }));
    assert.equal(c.status, 201, JSON.stringify(c.json));
    const d = c.json.data;
    assert.equal(d.isActive, false);
    assert.equal(d.publishedAt, null);
    assert.equal(d.readingMinutes, computeReadingMinutes(content));
    assert.deepEqual(d.content, content);
    assert.equal(d.category.id, catId);
    // klien tidak boleh mengirim field turunan
    expect422(await call(`${A}/blog-posts/${d.id}`, { method: 'PUT', body: body({ readingMinutes: 99 }) }), 'readingMinutes', /tidak dikenal/);
    expect422(await call(`${A}/blog-posts/${d.id}`, { method: 'PUT', body: body({ publishedAt: '2026-01-01T00:00:00Z' }) }), 'publishedAt', /tidak dikenal/);
    // daftar tanpa content, bisa difilter kategori
    const list = (await call(`${A}/blog-posts?categoryId=${catId}`)).json.data;
    assert.ok(list.some((x) => x.id === d.id));
    assert.ok(list.every((x) => !('content' in x)));
    expect422(await call(`${A}/blog-posts?categoryId=abc`), 'categoryId');
    expect422(await call(`${A}/blog-posts?foo=1`), 'foo');
  });

  test('marks inline: round-trip PUT/PATCH/GET admin dan publik apa adanya; 422 berjalur', async () => {
    const marked = [
      { type: 'p', text: 'Halo dunia tebal', marks: [{ type: 'bold', from: 11, to: 16 }, { type: 'link', from: 0, to: 4, href: 'https://example.com/a?b=1' }] },
      { type: 'quote', text: 'polos `bukan kode`', marks: [] },
      { type: 'list', items: ['lama', { text: 'baru miring', marks: [{ type: 'italic', from: 5, to: 11 }] }] },
    ];
    const c = track('blogPost', await call(`${A}/blog-posts`, { method: 'POST', body: body({ slug: `mk-${tag}`, content: marked }) }));
    assert.equal(c.status, 201, JSON.stringify(c.json));
    const id = c.json.data.id;
    assert.deepEqual(c.json.data.content, marked);
    assert.deepEqual((await call(`${A}/blog-posts/${id}`)).json.data.content, marked);
    const put = await call(`${A}/blog-posts/${id}`, { method: 'PUT', body: body({ slug: `mk-${tag}`, content: marked }) });
    assert.deepEqual(put.json.data.content, marked);
    const act = await call(`${A}/blog-posts/${id}`, { method: 'PATCH', body: { isActive: true } });
    assert.equal(act.status, 200, JSON.stringify(act.json));
    assert.deepEqual(act.json.data.content, marked);
    assert.deepEqual((await call(`/api/blog/mk-${tag}`)).json.data.post.content, marked);
    // 422 berjalur
    const bad = await call(`${A}/blog-posts/${id}`, {
      method: 'PUT',
      body: body({ slug: `mk-${tag}`, content: [{ type: 'p', text: 'abc' }, { type: 'list', items: [{ text: 'x', marks: [{ type: 'bold', from: 0, to: 9 }] }] }] }),
    });
    expect422(bad, 'content.1.items.0.marks.0.to');
  });

  test('aktivasi pertama mengisi published_at dalam update yang sama; tidak dikosongkan lagi; slug terkunci', async () => {
    const c = track('blogPost', await call(`${A}/blog-posts`, { method: 'POST', body: body({ slug: `akt-${tag}` }) }));
    const id = c.json.data.id;
    const before = Date.now();
    const act = await call(`${A}/blog-posts/${id}`, { method: 'PUT', body: body({ slug: `akt-${tag}`, isActive: true }) });
    assert.equal(act.status, 200, JSON.stringify(act.json));
    const published = act.json.data.publishedAt;
    assert.ok(published && Date.parse(published) >= before - 1000);
    // tampil publik dengan blok apa adanya
    const pub = await call(`/api/blog/akt-${tag}`);
    assert.equal(pub.status, 200);
    assert.deepEqual(pub.json.data.post.content, content);
    assert.equal(pub.json.data.post.publishedAt, published);

    // slug terkunci saat aktif
    expect422(await call(`${A}/blog-posts/${id}`, { method: 'PUT', body: body({ slug: `akt2-${tag}`, isActive: true }) }), 'slug', /terkunci/);
    // tarik jadi draf: published_at dipertahankan, publik 404
    const draft = await call(`${A}/blog-posts/${id}`, { method: 'PUT', body: body({ slug: `akt-${tag}`, isActive: false }) });
    assert.equal(draft.json.data.publishedAt, published);
    assert.equal((await call(`/api/blog/akt-${tag}`)).status, 404);
    // aktifkan lagi: tanggal terbit tetap yang pertama
    const again = await call(`${A}/blog-posts/${id}`, { method: 'PUT', body: body({ slug: `akt-${tag}`, isActive: true }) });
    assert.equal(again.json.data.publishedAt, published);
    // draf -> slug boleh berubah (Q35: hanya terkunci selama aktif)
    await call(`${A}/blog-posts/${id}`, { method: 'PUT', body: body({ slug: `akt-${tag}`, isActive: false }) });
    const renamed = await call(`${A}/blog-posts/${id}`, { method: 'PUT', body: body({ slug: `akt3-${tag}`, isActive: false }) });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.json.data.slug, `akt3-${tag}`);
    assert.equal(renamed.json.data.publishedAt, published);
  });

  test('buat langsung aktif: published_at terisi', async () => {
    const c = track('blogPost', await call(`${A}/blog-posts`, { method: 'POST', body: body({ slug: `lsg-${tag}`, isActive: true }) }));
    assert.equal(c.status, 201, JSON.stringify(c.json));
    assert.ok(c.json.data.publishedAt);
  });

  test('422 blok berjalur content.<i>.<field>; tipe tak dikenal; aktif tanpa blok; kategori tak ada', async () => {
    const bad = (blocks) => call(`${A}/blog-posts`, { method: 'POST', body: body({ slug: `bad-${tag}`, content: blocks }) });
    expect422(await bad([{ type: 'p', text: 'ok' }, { type: 'code', lang: 'cobol', code: 'x' }]), 'content.1.lang');
    expect422(await bad([{ type: 'image', src: IMG, alt: '' }]), 'content.0.alt');
    expect422(await bad([{ type: 'image', src: 'https://evil.test/a.png', alt: 'x' }]), 'content.0.src');
    expect422(await bad([{ type: 'list', items: [] }]), 'content.0.items');
    expect422(await bad([{ type: 'h2', text: 'a' }, { type: 'embed', url: 'x' }]), 'content.1.type', /tidak dikenal/);
    expect422(await bad([{ type: 'p', text: 'a', html: '<b>' }]), 'content.0.html', /tidak dikenal/);
    expect422(await bad(Array(101).fill({ type: 'p', text: 'a' })), 'content', /Maksimal/);
    expect422(await call(`${A}/blog-posts`, { method: 'POST', body: body({ slug: `bad-${tag}`, content: [], isActive: true }) }), 'content', /minimal satu blok/);
    expect422(await call(`${A}/blog-posts`, { method: 'POST', body: body({ slug: `bad-${tag}`, categoryId: 2147483000 }) }), 'categoryId', /tidak ditemukan/);
    expect422(await call(`${A}/blog-posts`, { method: 'POST', body: body({ slug: 'Bad_Slug' }) }), 'slug');
  });

  test('isi code disimpan sebagai teks apa adanya (tanpa HTML)', async () => {
    const code = '<script>alert(1)</script>\n  indent & <b>';
    const c = track('blogPost', await call(`${A}/blog-posts`, {
      method: 'POST', body: body({ slug: `code-${tag}`, content: [{ type: 'code', lang: 'html', code }] }),
    }));
    assert.equal(c.status, 201, JSON.stringify(c.json));
    assert.equal(c.json.data.content[0].code, code);
    assert.equal((await call(`${A}/blog-posts/${c.json.data.id}`)).json.data.content[0].code, code);
  });
});

// ---------------------------------------------------------------- site & social (repo palsu)
describe('pengaturan situs umum (repo palsu)', { skip }, () => {
  const S = '/fake/admin/site-settings';
  test('GET tanpa phone/cv_*; PATCH parsial; validasi', async () => {
    const g = await call(S);
    assert.equal(g.status, 200);
    assert.doesNotMatch(JSON.stringify(g.json), /phone|cv[A-Z_]/);
    const p = await call(S, { method: 'PATCH', body: { brand: '  Baru  ', roles: ['X', 'Y'], portrait: IMG } });
    assert.equal(p.status, 200, JSON.stringify(p.json));
    assert.equal(p.json.data.brand, 'Baru');
    assert.deepEqual(p.json.data.roles, ['X', 'Y']);
    assert.equal(p.json.data.fullName, 'F', 'field lain tidak berubah');
    expect422(await call(S, { method: 'PATCH', body: {} }), '_');
    expect422(await call(S, { method: 'PATCH', body: { phone: '0812' } }), 'phone', /tidak dikenal/);
    expect422(await call(S, { method: 'PATCH', body: { cvSummary: 'x' } }), 'cvSummary', /tidak dikenal/);
    expect422(await call(S, { method: 'PATCH', body: { email: 'x' } }), 'email');
    expect422(await call(S, { method: 'PATCH', body: { aboutText: 'a **b' } }), 'aboutText');
    expect422(await call(S, { method: 'PATCH', body: { portrait: 'https://evil.test/x.webp' } }), 'portrait');
    expect422(await call(S, { method: 'PATCH', body: { heroBio: 'x'.repeat(401) } }), 'heroBio', /Maksimal/);
  });
  test('GET /api/admin/site-settings (DB, hanya baca): tanpa phone/cv_*', async () => {
    const g = await call(`${A}/site-settings`);
    assert.equal(g.status, 200);
    assert.deepEqual(Object.keys(g.json.data).sort(), [
      'aboutText', 'brand', 'email', 'fullName', 'heroBio', 'location', 'portrait', 'portraitLight', 'role', 'roles', 'updatedAt',
    ]);
  });
});

describe('tautan sosial (repo palsu)', { skip }, () => {
  const L = '/fake/admin/social-links';
  test('CRUD; key dibatasi dan unik; href sesuai key; key tidak bisa diubah', async () => {
    const c = await call(L, { method: 'POST', body: { key: 'github', label: 'GitHub', href: 'https://github.com/x' } });
    assert.equal(c.status, 201, JSON.stringify(c.json));
    const id = c.json.data.id;
    assert.equal((await call(L, { method: 'POST', body: { key: 'github', label: 'G2', href: 'https://github.com/y' } })).status, 409);
    expect422(await call(L, { method: 'POST', body: { key: 'twitter', label: 'X', href: 'https://x.com' } }), 'key');
    expect422(await call(L, { method: 'POST', body: { key: 'email', label: 'E', href: 'https://a.id' } }), 'href');
    expect422(await call(`${L}/${id}`, { method: 'PUT', body: { key: 'linkedin', label: 'G', href: 'https://a.id' } }), 'key', /tidak dikenal/);
    expect422(await call(`${L}/${id}`, { method: 'PUT', body: { label: 'G', href: 'mailto:a@b.id' } }), 'href');
    const u = await call(`${L}/${id}`, { method: 'PUT', body: { label: 'GH', href: 'https://github.com/z', isActive: false } });
    assert.equal(u.json.data.label, 'GH');
    assert.equal(u.json.data.isActive, false);
    assert.equal((await call(`${L}/${id}`, { method: 'DELETE' })).status, 200);
    assert.equal((await call(`${L}/${id}`)).status, 404);
  });
});
