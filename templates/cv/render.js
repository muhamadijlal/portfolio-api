// Render murni CV -> string HTML penuh. Tanpa dependensi, tanpa I/O selain membaca style.css saat impor.
// Semua teks dari data di-escape; tidak ada HTML mentah dari data (lihat escapeHtml / lihat 'a' href).
import { readFileSync } from "node:fs";

const CSS = readFileSync(new URL("./style.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").trim();

export const FONT_FILES = ["Carlito-Regular.ttf", "Carlito-Bold.ttf", "Carlito-Italic.ttf"];

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);

const NBSP = " ";
const EN_DASH = "–";
const SECTION_TITLES = {
  about: "About Me",
  education: "Education",
  experience: "Experience",
  projectExperience: "Project Experience (PT Jasamarga Tollroad Operator)",
  personal: "Personal Project",
  certifications: "Training & Certification",
  skills: "Skill",
  languages: "Languages",
};
const DEFAULT_EARLIER_SUBTITLE = "Earlier projects (Laravel, MySQL, Bootstrap):";

const nonEmpty = (v) => typeof v === "string" && v.trim() !== "";
const list = (v) => (Array.isArray(v) ? v : []);

// Periode datang sudah terformat; template hanya mengikat dash dengan NBSP agar tidak terpecah.
const period = (p) => esc(String(p).replace(/\s*–\s*/g, `${NBSP}${EN_DASH}${NBSP}`));

function requireField(cond, name) {
  if (!cond) throw new Error(`CvData tidak lengkap: ${name} wajib diisi`);
}

function validate(cv) {
  requireField(cv && typeof cv === "object", "cvData");
  requireField(cv.variant === "public" || cv.variant === "full", "variant ('public' | 'full')");
  const h = cv.header;
  requireField(h && nonEmpty(h.fullName), "header.fullName");
  requireField(nonEmpty(h.location), "header.location");
  requireField(nonEmpty(h.email), "header.email");
  requireField(nonEmpty(cv.summary), "summary");
  requireField(list(cv.experience).length > 0, "experience (minimal 1 entri)");
}

function safeHttpsUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

function renderHeader(cv) {
  const h = cv.header;
  const items = [esc(h.location)];
  // Telepon HANYA untuk varian full; varian public mengabaikan kunci ini sama sekali.
  if (cv.variant === "full" && nonEmpty(h.phone)) items.push(esc(h.phone));
  items.push(`<a href="mailto:${esc(h.email)}">${esc(h.email)}</a>`);
  if (h.github && nonEmpty(h.github.label)) {
    const href = safeHttpsUrl(h.github.url);
    items.push(href ? `<a href="${esc(href)}">${esc(h.github.label)}</a>` : esc(h.github.label));
  }
  const contact = items.map((i) => `<span class="ci">${i}</span>`).join('<span class="sep"> | </span>');
  return `<header class="cv-header">
<h1 class="cv-name">${esc(h.fullName.toUpperCase())}</h1>
<p class="cv-contact">${contact}</p>
</header>`;
}

const bullet = (inner, cls = "") =>
  `<li${cls ? ` class="${cls}"` : ""}><span class="m">•</span>${inner}</li>`;

function bulletList(items) {
  return items.length ? `<ul class="bullets">\n${items.join("\n")}\n</ul>` : "";
}

function renderEntries(entries) {
  return list(entries)
    .map((e) => {
      const org = nonEmpty(e.location) ? `${esc(e.organization)} | ${esc(e.location)}` : esc(e.organization);
      const bullets = bulletList(list(e.bullets).filter(nonEmpty).map((b) => bullet(esc(b))));
      return `<div class="entry">
<div class="entry-head">
<h3 class="entry-title">${esc(e.title)}</h3>
<p class="entry-org">${org}</p>
<p class="entry-period">${period(e.period)}</p>
</div>
${bullets}
</div>`;
    })
    .join("\n");
}

function renderEducation(items) {
  return list(items)
    .map((e) => {
      const gpa = nonEmpty(e.gpa) ? `\n<p class="edu-gpa">GPA ${esc(e.gpa)}</p>` : "";
      const thesis = nonEmpty(e.thesis) ? `\n<p class="edu-thesis">Thesis &amp; Journal: ${esc(e.thesis)}</p>` : "";
      return `<div class="edu">
<p class="edu-period">${period(e.period)}</p>
<p class="edu-title">${esc(e.major)} ${EN_DASH} ${esc(e.institution)}</p>${gpa}${thesis}
</div>`;
    })
    .join("\n");
}

// Pemisah lead-in ditentukan per kelompok; tidak ditambah bila judul sudah berakhir tanda baca.
function leadIn(title, separator) {
  const t = String(title).trim();
  return /[.–:!]$/.test(t) ? t : `${t}${separator}`;
}

function projectItems(items, separator) {
  return list(items).map((p) =>
    bullet(`<span class="lead">${esc(leadIn(p.title, separator))}</span> ${esc(p.description)}`, "proj"),
  );
}

function renderSkills(groups) {
  return list(groups)
    .filter((g) => list(g.rows).length > 0)
    .map((g) => {
      const rows = g.rows
        .map((r) =>
          nonEmpty(r.label)
            ? `<div class="skill-row"><span class="row-label">${esc(r.label)}:</span> ${esc(r.text)}</div>`
            : `<div class="skill-row">${esc(r.text)}</div>`,
        )
        .join("\n");
      return `<div class="skill-group">
<div class="skill-label">${esc(g.label)}:</div>
<div class="skill-rows">
${rows}
</div>
</div>`;
    })
    .join("\n");
}

const section = (title, body) => `<section class="cv-section">\n<h2>${esc(title)}</h2>\n${body}\n</section>`;

function renderSections(cv) {
  const out = [];
  out.push(section(SECTION_TITLES.about, `<p class="about">${esc(cv.summary)}</p>`));

  if (list(cv.education).length) out.push(section(SECTION_TITLES.education, renderEducation(cv.education)));
  out.push(section(SECTION_TITLES.experience, renderEntries(cv.experience)));

  if (list(cv.projectExperience).length) {
    out.push(
      section(SECTION_TITLES.projectExperience, bulletList(projectItems(cv.projectExperience, "."))),
    );
  }

  const personal = list(cv.personalProjects);
  const earlier = list(cv.earlierProjects?.items).filter(nonEmpty);
  if (personal.length || earlier.length) {
    let body = personal.length ? bulletList(projectItems(personal, " –")) : "";
    if (earlier.length) {
      const subtitle = nonEmpty(cv.earlierProjects.subtitle) ? cv.earlierProjects.subtitle : DEFAULT_EARLIER_SUBTITLE;
      body += `${body ? "\n" : ""}<h3 class="sub">${esc(subtitle)}</h3>\n${bulletList(earlier.map((t) => bullet(esc(t), "proj")))}`;
    }
    out.push(section(SECTION_TITLES.personal, body));
  }

  if (list(cv.certifications).length) out.push(section(SECTION_TITLES.certifications, renderEntries(cv.certifications)));

  const skills = renderSkills(cv.skills);
  if (skills) out.push(section(SECTION_TITLES.skills, skills));

  const langs = list(cv.languages).filter(nonEmpty);
  if (langs.length) out.push(section(SECTION_TITLES.languages, `<p>${esc(langs.join(", "))}</p>`));

  return out.join("\n");
}

/**
 * @param {object} cvData objek CvData (docs/database.md bagian 9).
 * @param {{ fontBaseUrl?: string }} [options] fontBaseUrl = awalan URL folder font (default "fonts/",
 *   relatif terhadap templates/cv/). BE-10b memberi URL file:// absolut. Harus diakhiri "/".
 * @returns {string} dokumen HTML lengkap, CSS inline, tanpa skrip.
 */
export function renderCvHtml(cvData, { fontBaseUrl = "fonts/" } = {}) {
  validate(cvData);
  if (/["\\\r\n<>]/.test(fontBaseUrl) || !fontBaseUrl.endsWith("/")) {
    throw new Error("fontBaseUrl tidak valid (harus berakhir '/', tanpa kutip, backslash, atau tanda kurung sudut)");
  }
  const css = CSS.replaceAll('url("fonts/', `url("${fontBaseUrl}`);
  const title = `${cvData.header.fullName} ${EN_DASH} CV`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<style>
${css}
</style>
</head>
<body>
${renderHeader(cvData)}
${renderSections(cvData)}
</body>
</html>
`;
}
