import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import express from 'express';
import { createPublicRoutes } from '../src/routes/public.routes.js';
import { errorHandler, notFoundHandler } from '../src/middlewares/error.middleware.js';
import { createBlogService } from '../src/services/blog.service.js';
import { createContentService } from '../src/services/content.service.js';
import { createProjectService } from '../src/services/project.service.js';
import {
  PHONE, about, blogContent, blogPosts, blogRows, frontendJourney, journey, journeyRows,
  principles, projectDetails, projectRows, projects, siteRow, SITE, techStack,
} from './public-fixtures.js';

// Repo palsu yang meniru kontrak repository (filter + urutan seperti query asli).
const byOrder = (a, b) => a.sortOrder - b.sortOrder || a.id - b.id;
const pRows = projectRows();
const bRows = blogRows();
const jRows = journeyRows();
const fake = {
  project: {
    list: async ({ featuredOnly } = {}) =>
      pRows.filter((r) => r.isActive && r.showInSite && (!featuredOnly || r.isFeatured)).sort(byOrder),
    findBySlug: async (slug) => pRows.find((r) => r.isActive && r.showInSite && r.slug === slug) ?? null,
  },
  blog: {
    list: async ({ limit, excludeSlug } = {}) => {
      const l = bRows.filter((r) => r.isActive && r.slug !== excludeSlug).sort((a, b) => b.publishedAt - a.publishedAt);
      return limit === undefined ? l : l.slice(0, limit);
    },
    findBySlug: async (slug) => bRows.find((r) => r.isActive && r.slug === slug) ?? null,
    listCategories: async () => [{ id: 1, name: 'Backend', slug: 'backend' }],
  },
  content: {
    getSite: async () => siteRow,
    listSocials: async () => SITE.SOCIALS.map((s) => ({ key: s.id, label: s.label, href: s.href })),
    listTechStack: async () => techStack.map((t) => ({ name: t.name, logo: t.logo })),
    listJourney: async () => jRows.filter((r) => r.isActive).sort(byOrder),
    listPrinciples: async () => principles.map((p) => ({ title: p.title, body: p.body })),
  },
};

let server;
let base;
before(async () => {
  const app = express();
  app.use('/api', createPublicRoutes({
    projects: createProjectService(fake.project),
    blog: createBlogService(fake.blog),
    content: createContentService(fake.content),
  }));
  app.use(notFoundHandler);
  app.use(errorHandler);
  server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); server.closeAllConnections(); });

const get = async (path) => {
  const res = await fetch(base + path);
  const text = await res.text();
  return { status: res.status, text, body: JSON.parse(text) };
};
// Beda yang diketahui dan disetujui: id mock "p1"/"b1" menjadi id DB sebagai string ("1"); hanya key React.
const withId = (o, i) => ({ ...o, id: String(i + 1) });
const strip = (o, ...keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));

describe('proyek', () => {
  test('daftar = mock (tanpa nonaktif / khusus-CV), format sukses', async () => {
    const { status, body } = await get('/api/projects');
    assert.equal(status, 200);
    assert.equal(body.success, true);
    assert.deepEqual(body.data.map((p) => strip(p, 'image')), projects.map(withId));
    assert.ok(body.data.every((p) => p.image === null));
  });
  test('featured=true = subset isFeatured', async () => {
    const { body } = await get('/api/projects?featured=true');
    assert.deepEqual(body.data.map((p) => strip(p, 'image')), projects.map(withId).filter((p) => p.isFeatured));
  });
  test('featured salah -> 422', async () => {
    const { status, body } = await get('/api/projects?featured=x');
    assert.equal(status, 422);
    assert.ok(body.error.details.featured);
  });
  test('tipe proyek = mock', async () => {
    const { body } = await get('/api/projects/types');
    assert.deepEqual(body.data, [
      { id: 'all', label: 'All' }, { id: 'webapp', label: 'Web App' }, { id: 'dashboard', label: 'Dashboard' },
      { id: 'integration', label: 'Integration' }, { id: 'personal', label: 'Personal' },
    ]);
  });
  test('detail = {...proyek, ...detail} dan next berputar', async () => {
    for (const [i, p] of projects.entries()) {
      const { status, body } = await get(`/api/projects/${p.slug}`);
      assert.equal(status, 200, p.slug);
      const expectProject = { ...withId(p, i), links: [], ...projectDetails[p.slug] };
      assert.deepEqual(strip(body.data.project, 'image', 'gallery'), expectProject, p.slug);
      assert.deepEqual(strip(body.data.next, 'image'), withId(projects[(i + 1) % projects.length], (i + 1) % projects.length), p.slug);
    }
  });
  test('slug nonaktif, khusus-CV, tak dikenal, atau format salah -> 404 standar', async () => {
    for (const slug of ['nonaktif', 'tidak-ada', 'BAD_SLUG', 'types-x']) {
      const { status, body } = await get(`/api/projects/${slug}`);
      assert.equal(status, 404, slug);
      assert.equal(body.success, false);
      assert.equal(body.error.code, 'NOT_FOUND');
    }
  });
  test('kolom CV tidak bocor', async () => {
    for (const path of ['/api/projects', `/api/projects/${projects[0].slug}`]) {
      const { text } = await get(path);
      assert.doesNotMatch(text, /cv|showInCv|showInSite|isActive|sortOrder|CV-ONLY/i);
    }
  });
});

describe('blog', () => {
  const expected = (b, i) => ({ ...b, id: String(i + 1), publishedAt: new Date(Date.UTC(2026, 5, 30) - i * 86400000).toISOString() });
  test('daftar = mock, terbaru dulu, draf tidak muncul', async () => {
    const { body } = await get('/api/blog');
    assert.deepEqual(body.data.map((p) => strip(p, 'coverImage')), blogPosts.map(expected));
  });
  test('limit (terbaru) dan validasinya', async () => {
    assert.equal((await get('/api/blog?limit=2')).body.data.length, 2);
    for (const q of ['0', 'abc', '51', '-1']) assert.equal((await get(`/api/blog?limit=${q}`)).status, 422, q);
  });
  test('detail: content apa adanya (nama tipe mock) + related', async () => {
    const { body } = await get(`/api/blog/${blogPosts[0].slug}`);
    assert.deepEqual(body.data.post.content, blogContent[blogPosts[0].slug]);
    assert.deepEqual(strip(body.data.post, 'content', 'coverImage'), expected(blogPosts[0], 0));
    assert.deepEqual(body.data.related.map((p) => p.slug), blogPosts.slice(1, 4).map((p) => p.slug));
    assert.ok(!body.data.related.some((p) => p.slug === blogPosts[0].slug));
    assert.equal((await get(`/api/blog/${blogPosts[0].slug}?related=1`)).body.data.related.length, 1);
    assert.equal((await get(`/api/blog/${blogPosts[0].slug}?related=99`)).status, 422);
  });
  test('draf / tak dikenal -> 404', async () => {
    for (const slug of ['draf', 'tidak-ada', 'Bad_Slug']) assert.equal((await get(`/api/blog/${slug}`)).status, 404, slug);
  });
  test('kategori', async () => {
    const { body } = await get('/api/blog/categories');
    assert.deepEqual(body.data, [{ id: '1', name: 'Backend', slug: 'backend' }]);
  });
});

describe('konten', () => {
  test('about = mock', async () => assert.deepEqual((await get('/api/about')).body.data, about));
  test('tech stack = mock', async () => assert.deepEqual((await get('/api/tech-stack')).body.data, techStack));
  test('principles = mock (id "01")', async () => assert.deepEqual((await get('/api/principles')).body.data, principles));
  test('journey: tanggal mentah; disusun seperti frontend = mock', async () => {
    const { body } = await get('/api/journey');
    const d = body.data;
    assert.equal(d.length, journey.length); // baris nonaktif tidak ada
    assert.deepEqual(d[0], { id: '1', kind: 'Work', title: d[0].title, place: d[0].place, location: null, gpa: null, startDate: '2024-04-01', endDate: null });
    // Pengecualian Q47: pendidikan memakai en dash (mock em dash).
    assert.deepEqual(d.map(frontendJourney), journey.map((j) => (j.kind === 'Education' ? { ...j, period: j.period.replace('—', '–') } : j)));
    assert.ok(!('period' in d[0]) && !('isCurrent' in d[0]));
    assert.doesNotMatch(JSON.stringify(d), /cv-bullet|showInCv|cvDetails/);
  });
  test('site settings = SITE tanpa telepon / cv', async () => {
    const { body, text } = await get('/api/site-settings');
    const { BRAND, FULL_NAME, ROLE, ROLES, LOCATION, EMAIL, SOCIALS } = SITE;
    assert.deepEqual(body.data, {
      BRAND, FULL_NAME, ROLE, ROLES, LOCATION, EMAIL, PORTRAIT: '/uploads/a.webp', PORTRAIT_LIGHT: null,
      SOCIALS, heroBio: 'Hero bio.',
    });
    assert.ok(!text.includes(PHONE) && !/phone|cv/i.test(text));
  });
  test('tidak ada nomor telepon di respons publik manapun', async () => {
    for (const p of ['/api/projects', '/api/blog', '/api/about', '/api/tech-stack', '/api/journey', '/api/principles', '/api/site-settings']) {
      const { text } = await get(p);
      assert.ok(!text.includes(PHONE) && !/phone/i.test(text), p);
    }
  });
});

describe('umum', () => {
  test('method selain GET tidak ada -> 404', async () => {
    const res = await fetch(`${base}/api/projects`, { method: 'POST' });
    assert.equal(res.status, 404);
  });
  test('rute publik tak dikenal -> 404 standar', async () => {
    const { status, body } = await get('/api/nope');
    assert.equal(status, 404);
    assert.equal(body.error.code, 'NOT_FOUND');
  });
});
