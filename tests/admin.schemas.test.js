// Tes schema Zod admin (BE-4, BE-4b): murni, tanpa DB.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { TECH_LOGO_KEYS } from '../src/constants/tech-logos.js';
import { blockSchema, contentSchema } from '../src/schemas/blog-block.schema.js';
import { blogCategorySchema, blogPostCreateSchema } from '../src/schemas/blog.schema.js';
import { journeyCreateSchema } from '../src/schemas/journey.schema.js';
import { CODE_LANG_VALUES, LIMITS } from '../src/schemas/limits.js';
import { projectCreateSchema, projectUpdateSchema } from '../src/schemas/project.schema.js';
import { siteUpdateSchema, socialLinkCreateSchema } from '../src/schemas/site.schema.js';
import { techStackCreateSchema } from '../src/schemas/tech-stack.schema.js';
import { AppError } from '../src/utils/app-error.js';
import { computeReadingMinutes } from '../src/utils/reading-time.js';
import { parseWith } from '../src/utils/validate.js';
import { blogContent } from '../seed/data/blogContent.js';
import { techStack as seedTechStack } from '../seed/data/content.js';

const UUID = '98c6d522-3ff4-464f-bce1-b8bb712cbaef';
const IMG = `/uploads/${UUID}.webp`;

// Hasil parse atau details 422.
function run(schema, data) {
  try {
    return { data: parseWith(schema, data) };
  } catch (e) {
    assert.ok(e instanceof AppError && e.status === 422, `harus 422, dapat ${e}`);
    return { details: e.details };
  }
}
const valid = (schema, data) => {
  const r = run(schema, data);
  assert.equal(r.details, undefined, JSON.stringify(r.details));
  return r.data;
};
const invalid = (schema, data, path, fragment) => {
  const r = run(schema, data);
  assert.ok(r.details, 'harus gagal validasi');
  assert.ok(r.details[path], `harus ada error di "${path}", dapat ${JSON.stringify(r.details)}`);
  if (fragment) assert.match(r.details[path].join(' '), fragment);
};

const projectBase = { title: 'RAMS', slug: 'rams', category: 'Platform', type: 'webapp', year: '2024', summary: 'Ringkasan' };

describe('proyek', () => {
  test('valid: field opsional default, teks di-trim', () => {
    const d = valid(projectCreateSchema, { ...projectBase, title: '  RAMS  ' });
    assert.equal(d.title, 'RAMS');
    assert.deepEqual([d.isActive, d.showInSite, d.showInCv, d.isFeatured, d.tone, d.size], [false, true, false, false, 'slate', 'sm']);
    assert.deepEqual([d.stack, d.highlights, d.links, d.image, d.role], [[], [], [], null, null]);
  });
  test('field tak dikenal ditolak (.strict)', () => {
    invalid(projectCreateSchema, { ...projectBase, id: 5 }, 'id', /tidak dikenal/);
    invalid(projectCreateSchema, { ...projectBase, sortOrder: 1 }, 'sortOrder', /tidak dikenal/);
    invalid(projectCreateSchema, { ...projectBase, links: [{ label: 'a', href: 'https://a.id', x: 1 }] }, 'links.0.x', /tidak dikenal/);
  });
  test('slug harus cocok regex', () => {
    for (const s of ['Rams', 'ra--ms', '-rams', 'rams-', 'ra ms', 'rá']) invalid(projectCreateSchema, { ...projectBase, slug: s }, 'slug');
    valid(projectCreateSchema, { ...projectBase, slug: 'rams-2' });
  });
  test('batas panjang, wajib, tipe, enum, karakter kontrol', () => {
    invalid(projectCreateSchema, { ...projectBase, title: 'x'.repeat(LIMITS.project.title + 1) }, 'title', /Maksimal/);
    invalid(projectCreateSchema, { ...projectBase, title: '   ' }, 'title', /Wajib/);
    invalid(projectCreateSchema, { ...projectBase, title: 'a\u0000b' }, 'title', /kontrol/);
    invalid(projectCreateSchema, { ...projectBase, type: 'x' }, 'type');
    invalid(projectCreateSchema, { ...projectBase, tone: 'neon' }, 'tone');
    invalid(projectCreateSchema, { ...projectBase, stack: [1] }, 'stack.0');
    invalid(projectCreateSchema, 'bukan objek', '_');
  });
  test('baris situs wajib lengkap; CV wajib section+judul; harus tampil di suatu tempat', () => {
    const r = run(projectCreateSchema, { title: 'X' });
    for (const f of ['slug', 'category', 'type', 'year', 'summary']) assert.ok(r.details[f], f);
    invalid(projectCreateSchema, { title: 'X', showInSite: false }, 'showInSite');
    invalid(projectCreateSchema, { ...projectBase, showInCv: true }, 'cvSection');
    invalid(projectCreateSchema, { title: 'X', showInSite: false, showInCv: true, isFeatured: true, cvSection: 'EARLIER', cvTitle: 'X' }, 'isFeatured');
    // baris CV-saja ringkas
    const d = valid(projectCreateSchema, { title: 'GetContact CLI', showInSite: false, showInCv: true, cvSection: 'EARLIER', cvTitle: 'GetContact CLI' });
    assert.equal(d.slug, null);
  });
  test('URL gambar hanya dari server sendiri; tautan harus http(s)', () => {
    valid(projectCreateSchema, { ...projectBase, image: IMG });
    for (const bad of ['https://evil.test/a.webp', '/images/a.jpg', `/uploads/${UUID}.png`, '/uploads/../x.webp', `//evil.test/uploads/${UUID}.webp`, '/uploads/abc.webp']) {
      invalid(projectCreateSchema, { ...projectBase, image: bad }, 'image');
    }
    invalid(projectCreateSchema, { ...projectBase, links: [{ label: 'x', href: 'javascript:alert(1)' }] }, 'links.0.href');
    invalid(projectCreateSchema, { ...projectBase, links: [{ label: 'x', href: 'https://u:p@a.id' }] }, 'links.0.href');
    valid(projectCreateSchema, { ...projectBase, links: [{ label: 'Live', href: 'https://a.id/x' }] });
  });
  test('update wajib mengirim isActive', () => {
    invalid(projectUpdateSchema, projectBase, 'isActive', /Wajib/);
    valid(projectUpdateSchema, { ...projectBase, isActive: true });
  });
});

describe('tech stack', () => {
  test('logo harus kunci TECH_LOGOS; wajib untuk baris situs; nullable untuk CV-saja', () => {
    valid(techStackCreateSchema, { name: 'Laravel', logo: 'laravel' });
    invalid(techStackCreateSchema, { name: 'X', logo: 'tidak-ada' }, 'logo', /tidak dikenal/);
    invalid(techStackCreateSchema, { name: 'X' }, 'logo', /wajib/i);
    const d = valid(techStackCreateSchema, { name: 'CV Skill: Design', showInSite: false, showInCv: true, cvGroup: 'DATABASE', cvRowLabel: 'Design', cvRowText: 'ERD, dbdiagram' });
    assert.equal(d.logo, null);
  });
  test('CV wajib group + teks; enum group; strict', () => {
    invalid(techStackCreateSchema, { name: 'X', logo: 'git', showInCv: true }, 'cvGroup');
    invalid(techStackCreateSchema, { name: 'X', logo: 'git', showInCv: true, cvGroup: 'DATABASE' }, 'cvRowText');
    invalid(techStackCreateSchema, { name: 'X', logo: 'git', showInCv: true, cvGroup: 'OTHER', cvRowText: 'a' }, 'cvGroup');
    invalid(techStackCreateSchema, { name: 'X', logo: 'git', sortOrder: 1 }, 'sortOrder');
  });
  test('daftar kunci = seed dan = TECH_LOGOS frontend (bila repo frontend ada)', () => {
    for (const t of seedTechStack) assert.ok(TECH_LOGO_KEYS.includes(t.logo), t.logo);
    let src;
    try {
      src = readFileSync(new URL('../../portfolio-v2/src/constants/techLogos.js', import.meta.url), 'utf8');
    } catch {
      return; // repo frontend tidak ada di mesin ini
    }
    const keys = [...src.matchAll(/^  ["a-zA-Z0-9_]+(?=: \{)/gm)].map((m) => m[0].trim().replaceAll('"', ''));
    assert.deepEqual([...keys].sort(), [...TECH_LOGO_KEYS].sort());
  });
});

describe('journey', () => {
  const base = { kind: 'Work', title: 'Dev', place: 'PT X', startDate: '2024-04' };
  test('valid: YYYY-MM, endDate null = Present', () => {
    const d = valid(journeyCreateSchema, base);
    assert.equal(d.endDate, null);
    valid(journeyCreateSchema, { ...base, endDate: '2024-04' });
  });
  test('format bulan, urutan tanggal, enum, batas poin CV', () => {
    for (const bad of ['2024-13', '2024-00', '2024-4', '2024-04-01', '24-04', 'April 2024']) {
      invalid(journeyCreateSchema, { ...base, startDate: bad }, 'startDate');
    }
    invalid(journeyCreateSchema, { ...base, endDate: '2024-03' }, 'endDate', /sebelum/);
    invalid(journeyCreateSchema, { ...base, kind: 'Other' }, 'kind');
    invalid(journeyCreateSchema, { ...base, cvDetails: Array(LIMITS.journey.cvDetailsMax + 1).fill('x') }, 'cvDetails');
    invalid(journeyCreateSchema, { ...base, foo: 1 }, 'foo');
  });
});

describe('situs & tautan sosial', () => {
  test('patch parsial valid; kosong ditolak; phone/cv_* ditolak', () => {
    const d = valid(siteUpdateSchema, { brand: ' Haidar ', roles: ['A', 'B'], email: 'a@b.id', portrait: IMG });
    assert.equal(d.brand, 'Haidar');
    invalid(siteUpdateSchema, {}, '_');
    invalid(siteUpdateSchema, { phone: '0812' }, 'phone', /tidak dikenal/);
    invalid(siteUpdateSchema, { cvSummary: 'x' }, 'cvSummary', /tidak dikenal/);
    invalid(siteUpdateSchema, { email: 'bukan-email' }, 'email');
    invalid(siteUpdateSchema, { roles: [] }, 'roles');
    invalid(siteUpdateSchema, { roles: Array(LIMITS.site.rolesMax + 1).fill('x') }, 'roles');
    invalid(siteUpdateSchema, { portrait: 'https://evil.test/p.webp' }, 'portrait');
  });
  test('about: penanda ** harus berpasangan', () => {
    valid(siteUpdateSchema, { aboutText: 'a **b** c' });
    invalid(siteUpdateSchema, { aboutText: 'a **b c' }, 'aboutText', /berpasangan/);
  });
  test('tautan sosial: key dibatasi; href sesuai key', () => {
    valid(socialLinkCreateSchema, { key: 'github', label: 'GitHub', href: 'https://github.com/x' });
    valid(socialLinkCreateSchema, { key: 'email', label: 'Email', href: 'mailto:a@b.id' });
    invalid(socialLinkCreateSchema, { key: 'twitter', label: 'X', href: 'https://x.com' }, 'key');
    invalid(socialLinkCreateSchema, { key: 'email', label: 'E', href: 'https://a.id' }, 'href');
    invalid(socialLinkCreateSchema, { key: 'github', label: 'G', href: 'mailto:a@b.id' }, 'href');
  });
});

describe('kategori blog', () => {
  test('valid / tidak valid', () => {
    valid(blogCategorySchema, { name: 'Backend', slug: 'backend' });
    invalid(blogCategorySchema, { name: 'Backend', slug: 'Back End' }, 'slug');
    invalid(blogCategorySchema, { name: '', slug: 'a' }, 'name');
    invalid(blogCategorySchema, { name: 'a', slug: 'a', x: 1 }, 'x');
  });
});

describe('blok artikel (BE-4b)', () => {
  const ok = (b) => valid(contentSchema, [b])[0];
  test('tiap tipe: valid', () => {
    assert.deepEqual(ok({ type: 'p', text: ' halo `kode` ' }), { type: 'p', text: 'halo `kode`' });
    ok({ type: 'h2', text: 'Judul' });
    ok({ type: 'h3', text: 'Sub' });
    ok({ type: 'list', items: ['a', 'b'] });
    ok({ type: 'code', lang: 'bash', code: 'echo hi' });
    ok({ type: 'quote', text: 'Kutipan' });
    assert.deepEqual(ok({ type: 'image', src: IMG, alt: 'Diagram' }), { type: 'image', src: IMG, alt: 'Diagram' });
    assert.equal(ok({ type: 'image', src: IMG, alt: 'x', caption: 'Cap' }).caption, 'Cap');
    assert.equal('caption' in ok({ type: 'image', src: IMG, alt: 'x', caption: '  ' }), false);
  });
  test('tiap tipe: tidak valid, error berjalur content.<i>.<field>', () => {
    const run1 = (blocks, path, fragment) => invalid(contentSchema, blocks, path, fragment);
    run1([{ type: 'p', text: '' }], '0.text', /Wajib/);
    run1([{ type: 'p', text: 'a' }, { type: 'h2', text: 'x'.repeat(LIMITS.blog.headingBlock + 1) }], '1.text', /Maksimal/);
    run1([{ type: 'h3' }], '0.text', /Wajib/);
    run1([{ type: 'list', items: [] }], '0.items', /Minimal/);
    run1([{ type: 'list', items: ['a', ' '] }], '0.items.1');
    run1([{ type: 'code', lang: 'cobol', code: 'x' }], '0.lang');
    run1([{ type: 'code', lang: 'js', code: '   ' }], '0.code', /Wajib/);
    run1([{ type: 'code', lang: 'js', code: 'x'.repeat(LIMITS.blog.codeBlock + 1) }], '0.code', /Maksimal/);
    run1([{ type: 'quote', text: ' ' }], '0.text');
    run1([{ type: 'image', src: IMG, alt: '' }], '0.alt', /Wajib/);
    run1([{ type: 'image', src: IMG }], '0.alt');
    run1([{ type: 'image', src: 'https://evil.test/a.webp', alt: 'x' }], '0.src');
    run1([{ type: 'image', src: IMG, alt: 'x', caption: 'c'.repeat(LIMITS.blog.imageCaption + 1) }], '0.caption');
  });
  test('tipe/blok tak dikenal & field asing ditolak', () => {
    invalid(contentSchema, [{ type: 'video', url: 'x' }], '0.type', /tidak dikenal/);
    invalid(contentSchema, [{ text: 'tanpa type' }], '0.type');
    invalid(contentSchema, ['bukan objek'], '0');
    invalid(contentSchema, [{ type: 'p', text: 'a', html: '<b>' }], '0.html', /tidak dikenal/);
    invalid(contentSchema, [{ type: 'code', lang: 'js', code: 'x', extra: 1 }], '0.extra');
    invalid(contentSchema, { type: 'p', text: 'a' }, '_');
  });
  test('isi code tidak pernah diubah/di-sanitasi (teks, bukan HTML), indentasi dipertahankan', () => {
    const code = '  <script>alert("x")</script>\n\t<b>&amp;</b>\n';
    assert.equal(ok({ type: 'code', lang: 'html', code }).code, code);
  });
  test('batas jumlah blok dan ukuran total', () => {
    const p = { type: 'p', text: 'a' };
    valid(contentSchema, Array(LIMITS.blog.maxBlocks).fill(p));
    invalid(contentSchema, Array(LIMITS.blog.maxBlocks + 1).fill(p), '_', /Maksimal/);
    const big = Array(30).fill({ type: 'code', lang: 'text', code: 'x'.repeat(LIMITS.blog.codeBlock) });
    invalid(contentSchema, big, '_', /terlalu besar/);
  });
  describe('marks inline', () => {
    const T = 'Halo dunia indah';
    const p = (marks, text = T) => [{ type: 'p', text, marks }];
    const m = (type, from, to, extra = {}) => ({ type, from, to, ...extra });
    const okMarks = (marks, text) => assert.deepEqual(valid(contentSchema, p(marks, text)), p(marks, text));

    test('valid per tipe mark, round-trip persis; marks [] dan tipe lain boleh tumpang tindih', () => {
      okMarks([m('bold', 0, 4)]);
      okMarks([m('italic', 5, 10)]);
      okMarks([m('code', 0, 16)]);
      okMarks([m('link', 0, 4, { href: 'https://example.com/path?q=1#h' })]);
      okMarks([m('bold', 0, 10), m('italic', 5, 16), m('code', 2, 6), m('link', 0, 4, { href: 'https://a.test' })]);
      okMarks([]);
      okMarks([m('link', 0, 4, { href: 'https://a.test' }), m('link', 4, 10, { href: 'https://b.test' })]); // bersebelahan
      const q = valid(contentSchema, [{ type: 'quote', text: 'kutip', marks: [m('bold', 0, 5)] }]);
      assert.deepEqual(q[0].marks, [m('bold', 0, 5)]);
    });
    test('bentuk lama tetap lolos: tanpa kunci marks, text di-trim; list string', () => {
      assert.deepEqual(valid(contentSchema, [{ type: 'p', text: '  a `b`  ' }]), [{ type: 'p', text: 'a `b`' }]);
      assert.deepEqual(valid(contentSchema, [{ type: 'list', items: [' a ', 'b'] }]), [{ type: 'list', items: ['a', 'b'] }]);
      assert.deepEqual(valid(contentSchema, [{ type: 'list', items: [{ text: ' a ' }] }]), [{ type: 'list', items: [{ text: 'a' }] }]);
    });
    test('list campuran string + objek, round-trip', () => {
      const l = [{ type: 'list', items: ['a', { text: 'b c', marks: [m('bold', 2, 3)] }, { text: 'd', marks: [] }] }];
      assert.deepEqual(valid(contentSchema, l), l);
    });
    test('from/to di luar rentang, to <= from, bukan bilangan bulat', () => {
      invalid(contentSchema, p([m('bold', 0, T.length + 1)]), '0.marks.0.to', /melebihi/);
      invalid(contentSchema, p([m('bold', 5, 5)]), '0.marks.0.to', /lebih besar/);
      invalid(contentSchema, p([m('bold', 6, 2)]), '0.marks.0.to');
      invalid(contentSchema, p([m('bold', -1, 2)]), '0.marks.0.from');
      invalid(contentSchema, p([m('bold', 0.5, 2)]), '0.marks.0.from', /bulat/);
      invalid(contentSchema, p([m('bold', 0, '5')]), '0.marks.0.to');
      invalid(contentSchema, p([m('bold', 0, 3)], ' Halo'), '0.text', /spasi/);
      invalid(contentSchema, [{ type: 'list', items: [{ text: 'ab', marks: [m('bold', 0, 3)] }] }], '0.items.0.marks.0.to', /melebihi/);
    });
    test('offset tidak boleh memotong pasangan surrogate; offset UTF-16', () => {
      okMarks([m('bold', 0, 2)], '😀x'); // satu emoji = 2 unit
      invalid(contentSchema, p([m('bold', 0, 1)], '😀x'), '0.marks.0.to', /surrogate/);
      invalid(contentSchema, p([m('bold', 1, 3)], '😀x'), '0.marks.0.from', /surrogate/);
    });
    test('tipe mark tak dikenal, field asing, href di non-link', () => {
      invalid(contentSchema, p([m('underline', 0, 3)]), '0.marks.0.type');
      invalid(contentSchema, p([m('bold', 0, 3, { color: 'red' })]), '0.marks.0.color', /tidak dikenal/);
      invalid(contentSchema, p([m('bold', 0, 3, { href: 'https://a.test' })]), '0.marks.0.href', /hanya boleh untuk mark link/);
      invalid(contentSchema, p([m('code', 0, 3, { href: 'https://a.test' })]), '0.marks.0.href');
      invalid(contentSchema, p('bold'), '0.marks');
      invalid(contentSchema, [{ type: 'list', items: [{ text: 'a', html: '<b>' }] }], '0.items.0.html', /tidak dikenal/);
      invalid(contentSchema, [{ type: 'list', items: [{ marks: [] }] }], '0.items.0.text');
      invalid(contentSchema, [{ type: 'list', items: [7] }], '0.items.0');
    });
    test('href link: wajib, hanya https valid', () => {
      invalid(contentSchema, p([m('link', 0, 4)]), '0.marks.0.href', /Wajib/);
      const bad = [
        'javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<b>', 'http://a.test', '//a.test', 'mailto:a@b.test',
        'ftp://a.test', 'vbscript:x', 'file:///etc/passwd', 'https:/a.test', 'https://', 'https:// a.test', 'https://a.test/ x',
        'https://a.test/\nx', 'https://a.test/\u0000', 'https://user:pass@a.test', 'https://user@a.test', ' https://a.test',
        'https://a.test ', 'a.test', '/relatif', '#hash', '', 'https:\\\\a.test', `https://a.test/${'x'.repeat(2048)}`,
      ];
      for (const href of bad) invalid(contentSchema, p([m('link', 0, 4, { href })]), '0.marks.0.href');
      invalid(contentSchema, p([m('link', 0, 4, { href: 123 })]), '0.marks.0.href');
    });
    test('dua link tidak boleh tumpang tindih', () => {
      const h = { href: 'https://a.test' };
      invalid(contentSchema, p([m('link', 0, 6, h), m('link', 5, 10, h)]), '0.marks.1.from', /tumpang tindih/);
      invalid(contentSchema, p([m('link', 5, 10, h), m('link', 0, 6, h)]), '0.marks.0.from', /tumpang tindih/);
      invalid(contentSchema, p([m('link', 0, 10, h), m('link', 2, 4, h)]), '0.marks.1.from');
      invalid(contentSchema, [{ type: 'list', items: [{ text: 'abcdef', marks: [m('link', 0, 4, h), m('link', 3, 5, h)] }] }], '0.items.0.marks.1.from');
    });
    test(`maks ${LIMITS.blog.marksMax} marks per blok/item`, () => {
      const many = (n) => Array.from({ length: n }, () => m('bold', 0, 1));
      okMarks(many(LIMITS.blog.marksMax));
      invalid(contentSchema, p(many(LIMITS.blog.marksMax + 1)), '0.marks', /Maksimal/);
      invalid(contentSchema, [{ type: 'list', items: [{ text: 'a', marks: many(LIMITS.blog.marksMax + 1) }] }], '0.items.0.marks');
    });
    test('tipe blok tanpa dukungan marks menolaknya (tak dikenal)', () => {
      invalid(contentSchema, [{ type: 'h2', text: 'a', marks: [] }], '0.marks', /tidak dikenal/);
      invalid(contentSchema, [{ type: 'h3', text: 'a', marks: [] }], '0.marks', /tidak dikenal/);
      invalid(contentSchema, [{ type: 'code', lang: 'js', code: 'x', marks: [] }], '0.marks', /tidak dikenal/);
      invalid(contentSchema, [{ type: 'image', src: IMG, alt: 'x', marks: [] }], '0.marks', /tidak dikenal/);
      invalid(contentSchema, [{ type: 'list', items: ['a'], marks: [] }], '0.marks', /tidak dikenal/);
    });
    test('ukuran total termasuk marks tetap dibatasi', () => {
      const big = Array(40).fill({ type: 'p', text: 'abcd', marks: Array(100).fill(m('code', 0, 4)) });
      assert.ok(JSON.stringify(big).length > LIMITS.blog.maxContentChars);
      invalid(contentSchema, big, '_', /terlalu besar/);
    });
    test('reading minutes: marks tidak menambah kata; item objek dihitung dari text', () => {
      const w = (n) => Array(n).fill('kata').join(' ');
      assert.equal(computeReadingMinutes([{ type: 'p', text: w(200), marks: [m('bold', 0, 4)] }]), 1);
      assert.equal(computeReadingMinutes([{ type: 'p', text: w(201), marks: [m('bold', 0, 4)] }]), 2);
      assert.equal(computeReadingMinutes([{ type: 'list', items: [w(100), { text: w(101), marks: [m('bold', 0, 4)] }] }]), 2);
      assert.equal(computeReadingMinutes([{ type: 'list', items: [w(100), { text: w(100), marks: [] }] }]), 1);
    });
  });
  test('konten mock lolos validasi TANPA transform', () => {
    for (const [slug, blocks] of Object.entries(blogContent)) {
      const out = valid(contentSchema, blocks);
      assert.deepEqual(out, blocks, slug);
      for (const b of blocks) assert.deepEqual(blockSchema.parse(b), b);
    }
  });
  test('allowlist bahasa sesuai keputusan Q37', () => {
    assert.deepEqual(CODE_LANG_VALUES, ['text', 'bash', 'js', 'jsx', 'json', 'http', 'nginx', 'sql', 'yaml', 'html', 'css']);
  });
});

describe('artikel', () => {
  const base = { slug: 'tulisan-baru', title: 'Judul', excerpt: 'Ringkas', categoryId: 1 };
  test('draf boleh tanpa blok; aktif wajib punya blok', () => {
    const d = valid(blogPostCreateSchema, base);
    assert.deepEqual([d.isActive, d.content, d.tone], [false, [], 'slate']);
    invalid(blogPostCreateSchema, { ...base, isActive: true }, 'content', /minimal satu blok/);
    valid(blogPostCreateSchema, { ...base, isActive: true, content: [{ type: 'p', text: 'x' }] });
  });
  test('slug, categoryId, field asing (readingMinutes/publishedAt tidak boleh dikirim)', () => {
    invalid(blogPostCreateSchema, { ...base, slug: 'Bad Slug' }, 'slug');
    invalid(blogPostCreateSchema, { ...base, categoryId: '1' }, 'categoryId');
    invalid(blogPostCreateSchema, { ...base, categoryId: 0 }, 'categoryId');
    invalid(blogPostCreateSchema, { ...base, readingMinutes: 5 }, 'readingMinutes', /tidak dikenal/);
    invalid(blogPostCreateSchema, { ...base, publishedAt: '2026-01-01' }, 'publishedAt', /tidak dikenal/);
    invalid(blogPostCreateSchema, { ...base, coverImage: 'https://x.test/a.webp' }, 'coverImage');
    invalid(blogPostCreateSchema, { ...base, content: [{ type: 'p', text: '' }] }, 'content.0.text');
  });
});

describe('reading_minutes (Q36)', () => {
  const words = (n) => Array(n).fill('kata').join(' ');
  test('p, h2, h3, list, quote dihitung; code dan caption tidak; /200 ke atas; min 1', () => {
    assert.equal(computeReadingMinutes([]), 1);
    assert.equal(computeReadingMinutes([{ type: 'p', text: words(1) }]), 1);
    assert.equal(computeReadingMinutes([{ type: 'p', text: words(200) }]), 1);
    assert.equal(computeReadingMinutes([{ type: 'p', text: words(201) }]), 2);
    assert.equal(
      computeReadingMinutes([
        { type: 'p', text: words(50) }, { type: 'h2', text: words(50) }, { type: 'h3', text: words(50) },
        { type: 'quote', text: words(30) }, { type: 'list', items: [words(10), words(11)] },
      ]),
      2, // 201 kata
    );
    assert.equal(
      computeReadingMinutes([
        { type: 'code', lang: 'js', code: words(5000) },
        { type: 'image', src: IMG, alt: words(500), caption: words(500) },
      ]),
      1,
    );
    assert.equal(computeReadingMinutes([{ type: 'p', text: words(200) }, { type: 'code', lang: 'js', code: words(900) }]), 1);
  });
});
