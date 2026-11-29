// Tes penyusun data CV (BE-9). Unit: data palsu. DB: portfolio_dev read-only; telepon asli hanya dibandingkan, tidak dicetak.
import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';
import { disconnectPrisma, getPrisma } from '../src/config/prisma.js';
import { assembleCvData, buildCvData, formatMonthPeriod, formatYearPeriod } from '../src/services/cv.service.js';
import { renderCvHtml } from '../templates/cv/render.js';

const FAKE_PHONE = '+00 000 0000 0009';
const d = (s) => new Date(`${s}T00:00:00.000Z`);

const raw = (over = {}) => ({
  settings: {
    fullName: ' Jane Doe ', email: 'jane@example.test', cvSummary: 'Ringkasan.', cvLocation: 'Kota, Provinsi',
    cvLanguages: ['Indonesian', ' ', 'English'], phone: FAKE_PHONE,
  },
  journey: [
    { id: 1, kind: 'Work', title: 'Lama', place: 'A', location: null, startDate: d('2020-10-01'), endDate: d('2021-10-01'), sortOrder: 0, gpa: null, thesis: null, cvDetails: ['x', ' '] },
    { id: 2, kind: 'Work', title: 'Baru', place: 'B', location: 'ID', startDate: d('2024-04-01'), endDate: null, sortOrder: 0, gpa: null, thesis: null, cvDetails: [] },
    { id: 3, kind: 'Education', title: 'Informatics', place: 'Univ', location: null, startDate: d('2018-01-01'), endDate: d('2022-12-01'), sortOrder: 0, gpa: '3.70', thesis: 'Judul.', cvDetails: [] },
    { id: 4, kind: 'Certification', title: 'Cert', place: 'Org', location: 'Bekasi', startDate: d('2021-09-01'), endDate: d('2021-10-01'), sortOrder: 0, gpa: null, thesis: null, cvDetails: ['b1'] },
  ],
  projects: [
    { id: 1, title: 't1', cvSection: 'JMTO', cvTitle: 'Dua', cvDescription: 'D2', cvSortOrder: 2 },
    { id: 2, title: 't2', cvSection: 'JMTO', cvTitle: 'Satu', cvDescription: 'D1', cvSortOrder: 1 },
    { id: 3, title: 't3', cvSection: 'PERSONAL', cvTitle: null, cvDescription: null, cvSortOrder: 1 },
    { id: 4, title: 't4', cvSection: 'EARLIER', cvTitle: 'Lama app', cvDescription: null, cvSortOrder: 1 },
  ],
  skills: [
    { id: 1, cvGroup: 'TOOLS', cvRowLabel: null, cvRowText: 'Git', cvSortOrder: 1 },
    { id: 2, cvGroup: 'BACKEND', cvRowLabel: null, cvRowText: 'Node', cvSortOrder: 1 },
    { id: 3, cvGroup: 'DATABASE', cvRowLabel: 'Design', cvRowText: 'B', cvSortOrder: 2 },
    { id: 4, cvGroup: 'DATABASE', cvRowLabel: 'RDBMS', cvRowText: 'A', cvSortOrder: 1 },
    { id: 5, cvGroup: 'FRONTEND', cvRowLabel: null, cvRowText: '  ', cvSortOrder: 1 },
  ],
  githubUrl: 'https://github.com/example',
  ...over,
});

describe('cv-data unit (data palsu)', () => {
  test('format tanggal: en dash, Present, pendidikan tahun saja', () => {
    assert.equal(formatMonthPeriod(d('2024-04-01'), null), '04/2024 – Present');
    assert.equal(formatMonthPeriod(d('2023-03-01'), d('2024-04-01')), '03/2023 – 04/2024');
    assert.equal(formatYearPeriod(d('2018-01-01'), d('2022-12-01')), '2018 – 2022');
  });

  test('label GitHub: tanpa skema dan slash akhir', () => {
    const cv = assembleCvData(raw({ githubUrl: 'https://github.com/muhamadijlal/' }), 'public');
    assert.equal(cv.header.github.label, 'github.com/muhamadijlal');
    assert.equal(cv.header.github.url, 'https://github.com/muhamadijlal/');
  });

  test('urutan, kontrak, dan trim', () => {
    const cv = assembleCvData(raw(), 'public');
    assert.deepEqual(Object.keys(cv), ['variant', 'header', 'summary', 'education', 'experience', 'projectExperience', 'personalProjects', 'earlierProjects', 'certifications', 'skills', 'languages']);
    assert.equal(cv.header.fullName, 'Jane Doe');
    assert.deepEqual(cv.header.github, { label: 'github.com/example', url: 'https://github.com/example' });
    assert.deepEqual(cv.experience.map((e) => e.title), ['Baru', 'Lama']); // start_date terbaru dulu
    assert.equal(cv.experience[0].period, '04/2024 – Present');
    assert.deepEqual(cv.experience[1].bullets, ['x']);
    assert.equal(cv.experience[1].location, '');
    assert.deepEqual(cv.education, [{ period: '2018 – 2022', major: 'Informatics', institution: 'Univ', gpa: '3.70', thesis: 'Judul.' }]);
    assert.deepEqual(cv.projectExperience.map((p) => p.title), ['Satu', 'Dua']);
    assert.deepEqual(cv.personalProjects, [{ title: 't3', description: '' }]);
    assert.deepEqual(cv.earlierProjects, { items: ['Lama app'] });
    assert.equal(cv.certifications[0].location, 'Bekasi');
    assert.deepEqual(cv.skills.map((g) => g.label), ['Backend', 'Database', 'Tools']); // urutan tetap, grup kosong dibuang
    assert.deepEqual(cv.skills[1].rows, [{ label: 'RDBMS', text: 'A' }, { label: 'Design', text: 'B' }]);
    assert.deepEqual(cv.skills[0].rows, [{ text: 'Node' }]);
    assert.deepEqual(cv.languages, ['Indonesian', 'English']);
    assert.doesNotThrow(() => renderCvHtml(cv));
  });

  test('varian public tanpa kunci phone dan tanpa nilainya; full memuat', () => {
    const pub = assembleCvData(raw(), 'public');
    assert.equal('phone' in pub.header, false);
    assert.equal(JSON.stringify(pub).includes(FAKE_PHONE), false);
    assert.equal(assembleCvData(raw(), 'full').header.phone, FAKE_PHONE);
    assert.equal('phone' in assembleCvData(raw({ settings: { ...raw().settings, phone: null } }), 'full').header, false);
  });

  test('earlier dengan deskripsi; section kosong tidak dibuat', () => {
    const r = raw({ projects: [{ id: 9, title: 'x', cvSection: 'EARLIER', cvTitle: 'App', cvDescription: 'desc', cvSortOrder: 0 }], githubUrl: 'http://insecure' });
    const cv = assembleCvData(r, 'public');
    assert.deepEqual(cv.earlierProjects.items, ['App: desc']);
    assert.deepEqual(cv.projectExperience, []);
    assert.equal('github' in cv.header, false);
    assert.equal('earlierProjects' in assembleCvData(raw({ projects: [] }), 'public'), false);
  });

  test('field wajib kosong -> CV_INCOMPLETE dengan daftar field', () => {
    const r = raw();
    r.settings = { ...r.settings, fullName: ' ', cvLocation: null, email: '', cvSummary: null };
    r.journey = r.journey.filter((j) => j.kind !== 'Work');
    assert.throws(() => assembleCvData(r, 'public'), (e) => {
      assert.equal(e.status, 409);
      assert.equal(e.code, 'CV_INCOMPLETE');
      assert.deepEqual(e.details.fields, ['header.fullName', 'header.location', 'header.email', 'summary', 'experience']);
      return true;
    });
    assert.throws(() => assembleCvData({ ...raw(), settings: null }, 'public'), { code: 'CV_INCOMPLETE' });
    assert.throws(() => assembleCvData(raw(), 'other'), { status: 400 });
  });
});

function localDevDb() {
  try {
    const u = new URL(process.env.DATABASE_URL ?? '');
    return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(u.hostname) && u.pathname === '/portfolio_dev';
  } catch {
    return false;
  }
}
const skip = !localDevDb() && 'butuh DATABASE_URL ke localhost/portfolio_dev';

describe('cv-data terhadap seed portfolio_dev (read-only)', { skip }, () => {
  after(() => disconnectPrisma());

  test('struktur snapshot varian public, lolos renderCvHtml, tanpa telepon', async () => {
    const real = await getPrisma().siteSetting.findUnique({ where: { id: 1 }, select: { phone: true } });
    const cv = await buildCvData({ variant: 'public' });
    assert.equal('phone' in cv.header, false);
    assert.deepEqual(Object.keys(cv.header).sort(), ['email', 'fullName', 'github', 'location']);
    assert.deepEqual(
      {
        education: cv.education.length, experience: cv.experience.length, jmto: cv.projectExperience.length,
        personal: cv.personalProjects.length, earlier: cv.earlierProjects.items.length, certs: cv.certifications.length,
        skills: cv.skills.map((g) => `${g.label}:${g.rows.length}`), languages: cv.languages.length,
      },
      { education: 1, experience: 3, jmto: 7, personal: 4, earlier: 5, certs: 1, skills: ['Backend:1', 'Frontend:1', 'Database:4', 'Tools:1'], languages: 2 },
    );
    assert.deepEqual(cv.experience.map((e) => e.period), ['04/2024 – Present', '03/2023 – 04/2024', '10/2020 – 10/2021']);
    assert.equal(cv.education[0].period, '2018 – 2022');
    assert.ok(cv.education[0].gpa && cv.education[0].thesis && !cv.education[0].thesis.startsWith('Thesis'));
    const html = renderCvHtml(cv);
    assert.ok(html.startsWith('<!doctype html>'));
    if (real?.phone) {
      assert.equal(JSON.stringify(cv).includes(real.phone), false);
      assert.equal(html.includes(real.phone), false);
    }
  });

  test('varian full memuat phone dari DB dan lolos render', async () => {
    const real = await getPrisma().siteSetting.findUnique({ where: { id: 1 }, select: { phone: true } });
    const cv = await buildCvData({ variant: 'full' });
    assert.equal(cv.header.phone, real?.phone?.trim() || undefined);
    const html = renderCvHtml(cv);
    if (real?.phone) assert.ok(html.includes(real.phone.trim()));
  });
});
