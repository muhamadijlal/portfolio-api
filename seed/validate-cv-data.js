// Validasi bentuk seed/cv-data.json terhadap kolom/enum/CHECK DB-1. Tidak menyentuh database.
// Jalankan: node seed/validate-cv-data.js
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const dir = dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(readFileSync(join(dir, "cv-data.json"), "utf8"));

const JOURNEY_KIND = ["Work", "Certification", "Education"];
const CV_SECTION = ["JMTO", "PERSONAL", "EARLIER"];
const CV_GROUP = ["BACKEND", "FRONTEND", "DATABASE", "TOOLS"];
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const errors = [];
const err = (m) => errors.push(m);
const str = (v) => typeof v === "string" && v.trim().length > 0;
const monthDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-01$/.test(v) && !Number.isNaN(Date.parse(v));

if (!/^(DRAF|DISETUJUI)/.test(String(data._meta?.status))) err("_meta.status harus berawalan DRAF atau DISETUJUI");

// site_settings
const s = data.site_settings ?? {};
for (const k of ["phone", "cv_summary", "cv_location"]) if (!str(s[k])) err(`site_settings.${k} wajib`);
if (!Array.isArray(s.cv_languages) || !s.cv_languages.every(str)) err("site_settings.cv_languages harus array string");

// journey
const j = data.journey?.entries ?? [];
if (j.length !== 5) err(`journey: harapan 5 entri, ada ${j.length}`);
j.forEach((e, i) => {
  const p = `journey[${i}]`;
  if (!JOURNEY_KIND.includes(e.kind)) err(`${p}.kind tidak valid`);
  if (!str(e.title) || !str(e.place)) err(`${p} title/place wajib`);
  if (!monthDate(e.start_date)) err(`${p}.start_date harus YYYY-MM-01`);
  if (e.end_date !== null && !monthDate(e.end_date)) err(`${p}.end_date null atau YYYY-MM-01`);
  if (e.end_date && e.end_date < e.start_date) err(`${p}: end_date < start_date`);
  if (typeof e.show_in_cv !== "boolean") err(`${p}.show_in_cv boolean`);
  if (!Array.isArray(e.cv_details) || !e.cv_details.every(str)) err(`${p}.cv_details array string`);
  if (e.gpa != null && !str(e.gpa)) err(`${p}.gpa teks`);
});

// projects
const rows = data.projects?.site_rows_cv ?? [];
const only = data.projects?.cv_only_rows ?? [];
const slugs = new Set();
if (rows.length !== 14) err(`projects.site_rows_cv: harapan 14, ada ${rows.length}`);
if (only.length !== 9) err(`projects.cv_only_rows: harapan 9, ada ${only.length}`);
const cvRow = (r, p) => {
  if (!CV_SECTION.includes(r.cv_section)) err(`${p}.cv_section tidak valid`);
  if (!str(r.cv_title)) err(`${p}.cv_title wajib`);
  if (!Number.isInteger(r.cv_sort_order)) err(`${p}.cv_sort_order integer`);
  if (r.cv_description != null && !str(r.cv_description)) err(`${p}.cv_description null atau teks`);
};
rows.forEach((r, i) => {
  const p = `site_rows_cv[${i}]`;
  if (!SLUG.test(r.slug ?? "")) err(`${p}.slug tidak valid`);
  if (slugs.has(r.slug)) err(`${p}: slug ganda ${r.slug}`);
  slugs.add(r.slug);
  if (typeof r.show_in_cv !== "boolean") err(`${p}.show_in_cv boolean`);
  if (r.show_in_cv) cvRow(r, p); // CHECK: show_in_cv -> cv_section + cv_title
});
only.forEach((r, i) => {
  const p = `cv_only_rows[${i}]`;
  if (!str(r.title)) err(`${p}.title wajib`);
  if (r.show_in_site !== false || r.show_in_cv !== true) err(`${p}: harus show_in_site=false, show_in_cv=true (CHECK show_in_site OR show_in_cv)`);
  if ("slug" in r && r.slug != null) err(`${p}: baris khusus-CV tanpa slug`);
  cvRow(r, p);
});
const seen = new Set();
for (const r of [...rows.filter((x) => x.show_in_cv), ...only]) {
  const key = `${r.cv_section}:${r.cv_sort_order}`;
  if (seen.has(key)) err(`projects: cv_sort_order ganda ${key}`);
  seen.add(key);
}

// tech_stack
const t = data.tech_stack?.cv_only_rows ?? [];
if (t.length !== 7) err(`tech_stack.cv_only_rows: harapan 7, ada ${t.length}`);
const tseen = new Set();
t.forEach((r, i) => {
  const p = `tech_stack[${i}]`;
  if (!str(r.name)) err(`${p}.name wajib`);
  if (r.show_in_site !== false || r.show_in_cv !== true) err(`${p}: show_in_site=false, show_in_cv=true`);
  if (r.logo !== null) err(`${p}.logo harus null untuk baris khusus-CV`);
  if (!CV_GROUP.includes(r.cv_group)) err(`${p}.cv_group tidak valid`);
  if (!str(r.cv_row_text)) err(`${p}.cv_row_text wajib (CHECK)`);
  if (r.cv_row_label != null && !str(r.cv_row_label)) err(`${p}.cv_row_label null atau teks`);
  if (!Number.isInteger(r.cv_sort_order)) err(`${p}.cv_sort_order integer`);
  const key = `${r.cv_group}:${r.cv_sort_order}`;
  if (tseen.has(key)) err(`tech_stack: cv_sort_order ganda ${key}`);
  tseen.add(key);
});

if (errors.length) {
  console.error(`GAGAL (${errors.length}):\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
console.log(`OK: journey ${j.length}, proyek situs ${rows.length} (+${only.length} khusus-CV), skill CV ${t.length}`);
