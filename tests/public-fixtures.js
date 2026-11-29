// Fixture tes publik: baris "seperti dari DB" dibangun dari snapshot mock di seed/data.
// Sengaja diberi kolom CV/telepon sebagai umpan kebocoran, plus baris nonaktif / khusus-CV.
import { blogContent } from '../seed/data/blogContent.js';
import { blogPosts } from '../seed/data/blogPosts.js';
import { about, journey, principles, techStack } from '../seed/data/content.js';
import { projectDetails } from '../seed/data/projectDetails.js';
import { projects } from '../seed/data/projects.js';
import { SITE } from '../seed/data/site.js';

export const PHONE = '+62 812-0000-9999';
export { about, blogContent, blogPosts, journey, principles, projectDetails, projects, SITE, techStack };

const CV_BAIT = { showInCv: true, cvSection: 'JMTO', cvTitle: 'CV-ONLY-TITLE', cvDescription: 'cv-desc', cvSortOrder: 3 };

export function projectRows() {
  const rows = projects.map((p, i) => ({
    ...p, id: i + 1, ...(projectDetails[p.slug] ?? {}), image: null, gallery: [],
    isActive: true, showInSite: true, sortOrder: i, ...CV_BAIT,
  }));
  rows.push({ ...rows[0], id: 900, slug: 'nonaktif', title: 'Nonaktif', isActive: false, sortOrder: -1 });
  rows.push({ ...rows[0], id: 901, slug: null, title: 'Khusus CV', showInSite: false, sortOrder: -2 });
  return rows;
}

export function blogRows() {
  const base = Date.UTC(2026, 5, 30);
  const rows = blogPosts.map((b, i) => ({
    id: i + 1, slug: b.slug, title: b.title, excerpt: b.excerpt, tone: b.tone,
    category: { name: b.category }, readingMinutes: b.readingMinutes, coverImage: null,
    publishedAt: new Date(base - i * 86400000), // urutan array = terbaru dulu
    content: blogContent[b.slug] ?? [], isActive: true,
  }));
  rows.push({ ...rows[0], id: 900, slug: 'draf', isActive: false, publishedAt: new Date(base + 86400000) });
  return rows;
}

const parseMonth = (s, edge) => {
  if (/^present$/i.test(s)) return null;
  let m = /^(\d{2})\/(\d{4})$/.exec(s);
  if (m) return new Date(Date.UTC(+m[2], +m[1] - 1, 1));
  m = /^(\d{4})$/.exec(s);
  return new Date(Date.UTC(+m[1], edge === 'start' ? 0 : 11, 1));
};

export function journeyRows() {
  const rows = journey.map((j, i) => {
    const [a, b] = j.period.split(/\s*[—–-]\s*/);
    let { title, place } = j;
    let gpa = null;
    let location = null;
    if (j.kind === 'Education') [, title, gpa] = /^(.*?)\s*·\s*GPA\s+([\d.]+)$/.exec(title);
    if (j.kind === 'Certification') [place, location] = place.split(/\s*·\s*/);
    return {
      id: i + 1, kind: j.kind, title, place, location, gpa, startDate: parseMonth(a, 'start'),
      endDate: parseMonth(b, 'end'), isActive: true, sortOrder: i, showInCv: true, cvDetails: ['cv-bullet'],
    };
  });
  rows.push({ ...rows[0], id: 900, title: 'Nonaktif', isActive: false, sortOrder: -1 });
  return rows;
}

export const siteRow = {
  id: 1, brand: SITE.BRAND, fullName: SITE.FULL_NAME, role: SITE.ROLE, roles: SITE.ROLES,
  location: SITE.LOCATION, email: SITE.EMAIL, heroBio: 'Hero bio.', aboutText: about.text,
  portrait: '/uploads/a.webp', portraitLight: null,
  phone: PHONE, cvSummary: 'cv-summary', cvLocation: 'cv-loc', cvLanguages: ['id'],
};

// Aturan tampilan journey (Q7/Q47/Q52) seperti yang akan ditulis frontend; dipakai untuk uji kesetaraan.
export function frontendJourney(j) {
  const mmYYYY = (d) => `${d.slice(5, 7)}/${d.slice(0, 4)}`;
  const isCurrent = j.endDate === null;
  const edu = j.kind === 'Education';
  const period = edu
    ? `${j.startDate.slice(0, 4)} – ${isCurrent ? 'Present' : j.endDate.slice(0, 4)}`
    : `${mmYYYY(j.startDate)} — ${isCurrent ? 'Present' : mmYYYY(j.endDate)}`;
  return {
    id: j.id.startsWith('j') ? j.id : `j${j.id}`,
    kind: j.kind,
    period,
    title: edu && j.gpa ? `${j.title} · GPA ${j.gpa}` : j.title,
    place: j.kind === 'Certification' && j.location ? `${j.place} · ${j.location}` : j.place,
    isCurrent,
  };
}
