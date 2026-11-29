import { AppError } from '../utils/app-error.js';
import { cvRepository } from '../repositories/cv.repository.js';

// Penyusun objek CvData (docs/database.md bagian 9) dari data mentah DB. Tanpa I/O pada assembleCvData.
const EN_DASH = '–';
const GROUP_ORDER = ['BACKEND', 'FRONTEND', 'DATABASE', 'TOOLS'];
const GROUP_LABEL = { BACKEND: 'Backend', FRONTEND: 'Frontend', DATABASE: 'Database', TOOLS: 'Tools' };

const txt = (v) => (typeof v === 'string' ? v.trim() : '');
const pad2 = (n) => String(n).padStart(2, '0');
// Kolom @db.Date dibaca sebagai UTC tengah malam.
const month = (d) => `${pad2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
const year = (d) => String(d.getUTCFullYear());

export const formatMonthPeriod = (start, end) => `${month(start)} ${EN_DASH} ${end ? month(end) : 'Present'}`;
export const formatYearPeriod = (start, end) => `${year(start)} ${EN_DASH} ${end ? year(end) : 'Present'}`;

// start_date terbaru dulu; seri -> sort_order lalu id (deterministik).
const byRecent = (a, b) => b.startDate - a.startDate || a.sortOrder - b.sortOrder || a.id - b.id;
const byCvOrder = (a, b) => a.cvSortOrder - b.cvSortOrder || a.id - b.id;

const entry = (j) => ({
  title: txt(j.title),
  organization: txt(j.place),
  location: txt(j.location),
  period: formatMonthPeriod(j.startDate, j.endDate),
  bullets: (j.cvDetails ?? []).map(txt).filter(Boolean),
});

function education(j) {
  const e = { period: formatYearPeriod(j.startDate, j.endDate), major: txt(j.title), institution: txt(j.place) };
  if (txt(j.gpa)) e.gpa = txt(j.gpa);
  if (txt(j.thesis)) e.thesis = txt(j.thesis);
  return e;
}

const projectsOf = (projects, section) =>
  projects.filter((p) => p.cvSection === section).sort(byCvOrder);

function skills(rows) {
  return GROUP_ORDER.map((g) => ({
    label: GROUP_LABEL[g],
    rows: rows
      .filter((r) => r.cvGroup === g && txt(r.cvRowText))
      .sort(byCvOrder)
      .map((r) => (txt(r.cvRowLabel) ? { label: txt(r.cvRowLabel), text: txt(r.cvRowText) } : { text: txt(r.cvRowText) })),
  })).filter((g) => g.rows.length > 0);
}

function httpsUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

/**
 * @param {{settings, journey, projects, skills, githubUrl}} raw keluaran cvRepository.load
 * @param {'public'|'full'} variant
 */
export function assembleCvData(raw, variant) {
  if (variant !== 'public' && variant !== 'full') throw AppError.badRequest("variant harus 'public' atau 'full'");
  const s = raw.settings ?? {};
  const header = { fullName: txt(s.fullName), location: txt(s.cvLocation), email: txt(s.email) };
  const github = raw.githubUrl ? httpsUrl(raw.githubUrl) : null;
  // Label = URL tanpa skema dan slash akhir (ATS membaca teks); link tetap ke URL lengkap.
  if (github) header.github = { label: github.replace(/^https:\/\//, '').replace(/\/+$/, ''), url: github };
  // Telepon hanya varian full; pada public kunci tidak dibuat sama sekali.
  if (variant === 'full' && txt(s.phone)) header.phone = txt(s.phone);

  const ofKind = (kind) => raw.journey.filter((j) => j.kind === kind).sort(byRecent);
  const experience = ofKind('Work').map(entry);

  const missing = [];
  if (!header.fullName) missing.push('header.fullName');
  if (!header.location) missing.push('header.location');
  if (!header.email) missing.push('header.email');
  if (!txt(s.cvSummary)) missing.push('summary');
  if (experience.length === 0) missing.push('experience');
  if (missing.length) {
    throw new AppError(409, 'CV_INCOMPLETE', `Data CV belum lengkap: ${missing.join(', ')}`, {
      fields: missing,
    });
  }

  const item = (p) => ({ title: txt(p.cvTitle) || txt(p.title), description: txt(p.cvDescription) });
  const earlierItems = projectsOf(raw.projects, 'EARLIER').map((p) => {
    const t = txt(p.cvTitle);
    return txt(p.cvDescription) ? `${t}: ${txt(p.cvDescription)}` : t;
  }).filter(Boolean);

  const cv = {
    variant,
    header,
    summary: txt(s.cvSummary),
    education: ofKind('Education').map(education),
    experience,
    projectExperience: projectsOf(raw.projects, 'JMTO').map(item),
    personalProjects: projectsOf(raw.projects, 'PERSONAL').map(item),
  };
  // Subjudul memakai default template; section kosong tidak dibuat.
  if (earlierItems.length) cv.earlierProjects = { items: earlierItems };
  cv.certifications = ofKind('Certification').map(entry);
  cv.skills = skills(raw.skills);
  cv.languages = (s.cvLanguages ?? []).map(txt).filter(Boolean);
  return cv;
}

export const cvService = {
  // Generate saat diminta (tanpa cache, A14).
  async buildCvData({ variant }, db) {
    if (variant !== 'public' && variant !== 'full') throw AppError.badRequest("variant harus 'public' atau 'full'");
    const raw = await cvRepository.load({ includePhone: variant === 'full' }, db);
    return assembleCvData(raw, variant);
  },
};

export const buildCvData = (opts, db) => cvService.buildCvData(opts, db);
