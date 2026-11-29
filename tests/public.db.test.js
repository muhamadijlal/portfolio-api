// Tes terhadap PostgreSQL lokal (portfolio_dev). Dilewati bila DATABASE_URL tidak ada / bukan lokal.
// Data seed hanya DIBACA. Data tes dibuat di dalam transaksi yang selalu di-rollback.
import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';
import { disconnectPrisma, getPrisma } from '../src/config/prisma.js';
import { blogRepository } from '../src/repositories/blog.repository.js';
import { contentRepository } from '../src/repositories/content.repository.js';
import { projectRepository } from '../src/repositories/project.repository.js';
import { createBlogService } from '../src/services/blog.service.js';
import { createContentService } from '../src/services/content.service.js';
import { createProjectService } from '../src/services/project.service.js';
import { about, frontendJourney, journey, principles, projects, techStack } from './public-fixtures.js';

try {
  process.loadEnvFile('.env');
} catch {
  /* tanpa .env: pakai env proses */
}
const url = process.env.DATABASE_URL ?? '';
const skip = !/@(localhost|127\.0\.0\.1)[:/]/.test(url) ? 'DATABASE_URL lokal tidak tersedia' : false;

after(disconnectPrisma);

const ROLLBACK = Symbol('rollback');
// Jalankan fn(tx) lalu batalkan semua perubahan.
async function inRollback(fn) {
  try {
    await getPrisma().$transaction(async (tx) => {
      await fn(tx);
      throw ROLLBACK;
    });
  } catch (e) {
    if (e !== ROLLBACK) throw e;
  }
}
const strip = (o, ...keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));

describe('seed di DB (hanya baca) setara mock', { skip }, () => {
  const content = createContentService(contentRepository);

  test('about, tech stack, principles = mock', async () => {
    assert.deepEqual(await content.getAbout(), about);
    assert.deepEqual(await content.getTechStack(), techStack);
    assert.deepEqual(await content.getPrinciples(), principles);
  });
  test('journey disusun seperti frontend = mock (pendidikan en dash, Q47)', async () => {
    const d = await content.getJourney();
    assert.deepEqual(
      d.map(frontendJourney),
      journey.map((j) => {
        if (j.kind === 'Education') return { ...j, period: j.period.replace('—', '–') };
        // PM-2 (Q55): judul sertifikasi memakai versi PDF untuk situs dan CV.
        if (j.kind === 'Certification') return { ...j, title: 'Junior Web Developer Training and Certification' };
        return j;
      }),
    );
  });
  test('site settings: tanpa phone/cv, SOCIALS = mock', async () => {
    const s = await content.getSiteSettings();
    assert.deepEqual(Object.keys(s).sort(), [
      'BRAND', 'EMAIL', 'FULL_NAME', 'LOCATION', 'PORTRAIT', 'PORTRAIT_LIGHT', 'ROLE', 'ROLES', 'SOCIALS', 'heroBio',
    ]);
    assert.deepEqual(s.SOCIALS.map((x) => x.id), ['linkedin', 'github', 'email']);
    assert.doesNotMatch(JSON.stringify(s), /phone|cv_/i);
  });
  test('proyek aktif tampil sesuai mock; yang draf/nonaktif tidak', async () => {
    const svc = createProjectService(projectRepository);
    const list = await svc.getProjects();
    const slugs = list.map((p) => p.slug);
    assert.ok(slugs.length > 0);
    // Urutan relatif sama dengan mock, dan field sama persis dengan mock untuk yang tampil.
    const mock = projects.filter((p) => slugs.includes(p.slug));
    assert.deepEqual(list.map((p) => strip(p, 'id', 'image')), mock.map((p) => strip(p, 'id')));
    const all = await getPrisma().project.findMany({ where: { OR: [{ isActive: false }, { showInSite: false }] }, select: { slug: true } });
    for (const r of all) assert.ok(!slugs.includes(r.slug), `${r.slug} tidak boleh tampil`);
    assert.equal(await svc.getProjectBySlug('slug-tidak-ada'), null);
  });
  test('tanpa tulisan aktif -> daftar kosong, detail null', async () => {
    const blog = createBlogService(blogRepository);
    const active = await getPrisma().blogPost.count({ where: { isActive: true } });
    if (active === 0) assert.deepEqual(await blog.getPosts(), []);
    assert.equal(await blog.getPostBySlug('rest-api-ramah-frontend-x'), null);
  });
});

describe('filter & urutan dengan data sementara (rollback)', { skip }, () => {
  test('proyek: nonaktif / bukan-situs tersaring, next hanya proyek aktif+situs dan berputar', async () => {
    await inRollback(async (tx) => {
      const mk = (slug, sortOrder, extra = {}) =>
        tx.project.create({
          data: {
            title: slug, slug, category: 'c', type: 'webapp', year: '2026', summary: 's', sortOrder,
            showInCv: true, cvSection: 'JMTO', cvTitle: 'CV-ONLY', ...extra,
          },
        });
      await tx.project.deleteMany(); // hanya di dalam transaksi ini; di-rollback
      await mk('a-satu', 1);
      await mk('b-nonaktif', 2, { isActive: false });
      await mk('c-bukan-situs', 3, { slug: null, showInSite: false });
      await mk('d-dua', 4);
      await mk('e-tiga', 5);
      const svc = createProjectService({
        list: (o) => projectRepository.list(o, tx),
        findBySlug: (s) => projectRepository.findBySlug(s, tx),
      });
      assert.deepEqual((await svc.getProjects()).map((p) => p.slug), ['a-satu', 'd-dua', 'e-tiga']);
      assert.equal((await svc.getProjectBySlug('a-satu')).next.slug, 'd-dua'); // lompat yang nonaktif
      assert.equal((await svc.getProjectBySlug('e-tiga')).next.slug, 'a-satu'); // berputar
      assert.equal(await svc.getProjectBySlug('b-nonaktif'), null);
      const detail = await svc.getProjectBySlug('a-satu');
      assert.doesNotMatch(JSON.stringify(detail), /cv|CV-ONLY|isActive|showInSite/i);
    });
  });

  test('blog: hanya aktif, terbaru dulu, related tanpa diri sendiri, kategori hanya yang punya tulisan aktif', async () => {
    await inRollback(async (tx) => {
      const cat = await tx.blogCategory.create({ data: { name: 'KatTes', slug: 'kat-tes' } });
      await tx.blogCategory.create({ data: { name: 'KatDraf', slug: 'kat-draf' } });
      const content = [{ type: 'p', text: 'x' }, { type: 'code', lang: 'js', code: '<b>x</b>' }];
      const mk = (slug, isActive, publishedAt, categoryId = cat.id) =>
        tx.blogPost.create({
          data: { slug, title: slug, excerpt: 'e', categoryId, content, isActive, publishedAt },
        });
      await mk('tua', true, new Date('2026-01-01T00:00:00Z'));
      await mk('baru', true, new Date('2026-03-01T00:00:00Z'));
      await mk('tengah', true, new Date('2026-02-01T00:00:00Z'));
      const draftCat = await tx.blogCategory.findUnique({ where: { name: 'KatDraf' } });
      await mk('draf', false, null, draftCat.id);
      const repo = {
        list: (o) => blogRepository.list(o, tx),
        findBySlug: (s) => blogRepository.findBySlug(s, tx),
        listCategories: () => blogRepository.listCategories(tx),
      };
      const svc = createBlogService(repo);
      const slugs = (await svc.getPosts()).filter((p) => ['tua', 'baru', 'tengah', 'draf'].includes(p.slug)).map((p) => p.slug);
      assert.deepEqual(slugs, ['baru', 'tengah', 'tua']);
      const d = await svc.getPostBySlug('baru', 1);
      assert.deepEqual(d.post.content, content); // apa adanya, kode tetap teks
      assert.equal(d.post.category, 'KatTes');
      assert.equal(d.post.publishedAt, '2026-03-01T00:00:00.000Z');
      assert.equal(d.related.length, 1);
      assert.notEqual(d.related[0].slug, 'baru');
      assert.equal(await svc.getPostBySlug('draf'), null);
      const cats = (await svc.getCategories()).map((c) => c.name);
      assert.ok(cats.includes('KatTes') && !cats.includes('KatDraf'));
    });
  });

  test('tech stack, journey, principles, social: baris nonaktif / khusus-CV tersaring', async () => {
    await inRollback(async (tx) => {
      await tx.techStack.deleteMany();
      await tx.techStack.create({ data: { name: 'Tampil', logo: 'php', sortOrder: 2 } });
      await tx.techStack.create({ data: { name: 'Pertama', logo: 'git', sortOrder: 1 } });
      await tx.techStack.create({ data: { name: 'Nonaktif', logo: 'git', isActive: false } });
      await tx.techStack.create({
        data: { name: 'KhususCV', showInSite: false, showInCv: true, cvGroup: 'TOOLS', cvRowText: 'x' },
      });
      await tx.journeyEntry.deleteMany();
      await tx.journeyEntry.create({
        data: { kind: 'Work', title: 'Aktif', place: 'P', startDate: new Date('2024-01-01'), cvDetails: ['rahasia-cv'], showInCv: true },
      });
      await tx.journeyEntry.create({
        data: { kind: 'Work', title: 'Nonaktif', place: 'P', startDate: new Date('2024-01-01'), isActive: false },
      });
      await tx.principle.deleteMany();
      await tx.principle.create({ data: { title: 'B', body: 'b', sortOrder: 2 } });
      await tx.principle.create({ data: { title: 'A', body: 'a', sortOrder: 1 } });
      await tx.principle.create({ data: { title: 'X', body: 'x', sortOrder: 0, isActive: false } });
      await tx.socialLink.deleteMany();
      await tx.socialLink.create({ data: { key: 'github', label: 'GitHub', href: 'https://example.com', sortOrder: 1 } });
      await tx.socialLink.create({ data: { key: 'linkedin', label: 'L', href: 'https://example.org', sortOrder: 0, isActive: false } });
      await tx.siteSetting.update({ where: { id: 1 }, data: { phone: '+62-800-RAHASIA' } });

      const db = (repo) => ({ ...Object.fromEntries(Object.entries(repo).map(([k, f]) => [k, () => f(tx)])) });
      const svc = createContentService(db(contentRepository));
      assert.deepEqual((await svc.getTechStack()).map((t) => t.name), ['Pertama', 'Tampil']);
      const j = await svc.getJourney();
      assert.deepEqual(j.map((x) => x.title), ['Aktif']);
      assert.deepEqual(j[0].startDate, '2024-01-01');
      assert.equal(j[0].endDate, null);
      assert.doesNotMatch(JSON.stringify(j), /rahasia-cv/);
      assert.deepEqual(await svc.getPrinciples(), [
        { id: '01', title: 'A', body: 'a' }, { id: '02', title: 'B', body: 'b' },
      ]);
      const s = await svc.getSiteSettings();
      assert.deepEqual(s.SOCIALS, [{ id: 'github', label: 'GitHub', href: 'https://example.com' }]);
      assert.doesNotMatch(JSON.stringify(s), /RAHASIA|phone/i);
    });
  });
});
