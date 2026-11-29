// Verifikasi DB-4: kesetaraan data DB vs mock (portfolio-v2/src/data/*, hanya dibaca) dan vs seed/cv-data.json.
// Jalankan: npm run verify:parity (hanya localhost/portfolio_dev). Hanya MEMBACA database.
// Telepon tidak pernah dicetak: hanya hasil banding (boolean) dan pemeriksaan kebocoran.
// Exit 1 bila ada selisih yang TIDAK terdaftar sebagai selisih yang diketahui/disengaja.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { disconnectPrisma, getPrisma } from "../src/config/prisma.js";
import { createProjectService } from "../src/services/project.service.js";
import { createBlogService } from "../src/services/blog.service.js";
import { createContentService } from "../src/services/content.service.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const V2 = path.resolve(ROOT, "../portfolio-v2/src");
const load = (p) => import(pathToFileURL(path.join(V2, p)).href);
const { projects, projectTypes } = await load("data/projects.js");
const { projectDetails } = await load("data/projectDetails.js");
const { blogPosts } = await load("data/blogPosts.js");
const { blogContent } = await load("data/blogContent.js");
const { about, techStack, journey, principles } = await load("data/content.js");
const { SITE } = await load("constants/site.js");
const cv = JSON.parse(readFileSync(path.join(ROOT, "seed", "cv-data.json"), "utf8"));

const db = getPrisma();
const projectService = createProjectService();
const blogService = createBlogService();
const contentService = createContentService();

// Kanonik: urutan kunci objek tidak berpengaruh (JSONB tidak menjaga urutan kunci).
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === "object"
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
const known = []; // selisih yang diketahui/disengaja
const unknown = []; // selisih tak terduga => gagal
let checks = 0;
const counts = {};

// Banding satu nilai. `reason` mendaftarkan selisih sebagai diketahui.
function cmp(entity, item, field, expected, actual, reason) {
  checks++;
  counts[entity] = (counts[entity] ?? 0) + 1;
  if (same(expected, actual)) return;
  const row = { entity, item, field, mock: expected, db: actual };
  (reason ? known : unknown).push(reason ? { ...row, reason } : row);
}
const note = (entity, item, field, expected, actual, reason) => {
  checks++;
  counts[entity] = (counts[entity] ?? 0) + 1;
  known.push({ entity, item, field, mock: expected, db: actual, reason });
};

// ------------------------------------------------------------------ Bagian 1: situs vs mock
const SITE_REASON_ID = "id = id DB sebagai string, bukan id mock";
const IMG = "properti tambahan (image/gallery/coverImage) tidak ada di mock";

// projectTypes
cmp("projectTypes", "-", "daftar", projectTypes, projectService.getProjectTypes());

// projects (daftar publik: aktif + show_in_site)
const apiProjects = await projectService.getProjects();
const bySlug = new Map(apiProjects.map((p) => [p.slug, p]));
for (const m of projects) {
  const a = bySlug.get(m.slug);
  if (!a) {
    if (m.slug === "travoypark") note("projects", m.slug, "ada di /api/projects", true, false, "p7 travoypark = draf (tahun 'TODO cek', is_active=false)");
    else unknown.push({ entity: "projects", item: m.slug, field: "hilang", mock: true, db: false });
    continue;
  }
  note("projects", m.slug, "id", m.id, a.id, SITE_REASON_ID);
  if (typeof a.id !== "string") unknown.push({ entity: "projects", item: m.slug, field: "id bukan string", mock: "string", db: typeof a.id });
  for (const f of ["slug", "title", "category", "type", "year", "summary", "stack", "isFeatured", "tone", "size"]) {
    cmp("projects", m.slug, f, m[f], a[f]);
  }
  cmp("projects", m.slug, "image", undefined, a.image === null ? undefined : a.image, IMG);
}
const extraProjects = apiProjects.filter((a) => !projects.some((m) => m.slug === a.slug)).map((a) => a.slug);
cmp("projects", "-", "slug tambahan di API", [], extraProjects);
const mockOrder = projects.map((m) => m.slug).filter((s) => bySlug.has(s));
cmp("projects", "-", "urutan", mockOrder, apiProjects.map((p) => p.slug));
cmp("projects", "-", "featured (urutan Selected Work)",
  projects.filter((m) => m.isFeatured).map((m) => m.slug),
  (await projectService.getProjects({ featuredOnly: true })).map((p) => p.slug));

// detail proyek
for (const m of projects) {
  const r = await projectService.getProjectBySlug(m.slug);
  if (!r) {
    if (m.slug === "travoypark") note("projectDetails", m.slug, "ada", true, false, "p7 travoypark = draf, slug nonaktif -> 404");
    else unknown.push({ entity: "projectDetails", item: m.slug, field: "hilang", mock: true, db: false });
    continue;
  }
  const d = projectDetails[m.slug] ?? {};
  for (const f of ["role", "overview", "challenge", "solution", "highlights"]) cmp("projectDetails", m.slug, f, d[f] ?? null, r.project[f] ?? null);
  cmp("projectDetails", m.slug, "links", d.links ?? [], r.project.links);
  cmp("projectDetails", m.slug, "gallery", undefined, r.project.gallery.length ? r.project.gallery : undefined, IMG);
}

// blog: layanan publik hanya melayani yang aktif; isi dibanding langsung dari tabel.
const apiPosts = await blogService.getPosts();
const catRows = await db.blogCategory.findMany({ orderBy: { name: "asc" } });
const postRows = await db.blogPost.findMany({ include: { category: true } });
const DRAFT = "tulisan nonaktif = draf (publishedAt mock '[date]', judul TODO)";
cmp("blog", "-", "jumlah di /api/blog", blogPosts.length, apiPosts.length, apiPosts.length === 0 ? DRAFT : undefined);
cmp("blog", "-", "kategori", ["Backend", "DevOps", "Frontend"], catRows.map((c) => c.name));
for (const b of blogPosts) {
  const r = postRows.find((x) => x.slug === b.slug);
  if (!r) { unknown.push({ entity: "blog", item: b.slug, field: "hilang di DB", mock: true, db: false }); continue; }
  for (const f of ["title", "excerpt", "tone", "readingMinutes"]) cmp("blog", b.slug, f, b[f], r[f]);
  cmp("blog", b.slug, "category", b.category, r.category.name);
  cmp("blog", b.slug, "content (blok)", blogContent[b.slug] ?? [], r.content);
  cmp("blog", b.slug, "isActive/publishedAt", { isActive: true, publishedAt: b.publishedAt }, { isActive: r.isActive, publishedAt: r.publishedAt }, DRAFT);
  note("blog", b.slug, "id", b.id, String(r.id), SITE_REASON_ID);
}

// about, tech stack
cmp("about", "-", "text", about.text, (await contentService.getAbout()).text);
cmp("techStack", "-", "name+logo (urutan)", techStack, await contentService.getTechStack());

// journey: period/title/place disusun seperti aturan docs/api.md (Q47/Q52).
const mm = (s) => `${s.slice(5, 7)}/${s.slice(0, 4)}`;
const view = (j) => {
  const end = j.endDate;
  if (j.kind === "Education") {
    return {
      period: `${j.startDate.slice(0, 4)} – ${end ? end.slice(0, 4) : "Present"}`,
      title: j.gpa ? `${j.title} · GPA ${j.gpa}` : j.title,
      place: j.place,
    };
  }
  return {
    period: `${mm(j.startDate)} — ${end ? mm(end) : "Present"}`,
    title: j.title,
    place: j.kind === "Certification" && j.location ? `${j.place} · ${j.location}` : j.place,
  };
};
const apiJourney = await contentService.getJourney();
cmp("journey", "-", "jumlah", journey.length, apiJourney.length);
journey.forEach((m, i) => {
  const a = apiJourney[i];
  if (!a) return;
  const v = view(a);
  note("journey", m.id, "id", m.id, a.id, SITE_REASON_ID);
  cmp("journey", m.id, "kind", m.kind, a.kind);
  cmp("journey", m.id, "place", m.place, v.place);
  cmp("journey", m.id, "isCurrent", m.isCurrent, a.endDate === null);
  cmp("journey", m.id, "period", m.period, v.period, m.kind === "Education" ? "periode pendidikan memakai en dash '2018 – 2022' (Q47)" : undefined);
  cmp("journey", m.id, "title", m.title, v.title,
    m.kind === "Certification" ? "judul sertifikasi = versi PDF (keputusan pemilik PM-2 c)" : undefined);
});

// principles
const apiPrinciples = await contentService.getPrinciples();
cmp("principles", "-", "id+title+body", principles, apiPrinciples);

// pengaturan situs
const site = await contentService.getSiteSettings();
for (const k of ["BRAND", "FULL_NAME", "ROLE", "ROLES", "LOCATION", "EMAIL", "SOCIALS"]) cmp("site", "SITE", k, SITE[k], site[k]);
cmp("site", "SITE", "PORTRAIT", SITE.PORTRAIT, site.PORTRAIT, "potret dimigrasi ke /uploads/<uuid>.webp");
cmp("site", "SITE", "PORTRAIT_LIGHT", SITE.PORTRAIT_LIGHT, site.PORTRAIT_LIGHT, "potret dimigrasi ke /uploads/<uuid>.webp");
const heroSrc = readFileSync(path.join(V2, "features/hero/components/HeroSection.jsx"), "utf8").replace(/\s+/g, " ");
cmp("site", "heroBio", "teks di HeroSection.jsx", true, heroSrc.includes(site.heroBio));
note("site", "SITE", "CV_URL", SITE.CV_URL, undefined, "tidak di API: tombol Download CV mengarah ke endpoint CV");
note("site", "SITE", "MARQUEE", SITE.MARQUEE, undefined, "tetap di kode frontend (keputusan arsitektur)");

// kebocoran: tidak ada telepon / kolom CV di respons layanan publik
const phone = cv.site_settings.phone;
const publicDump = JSON.stringify([apiProjects, apiPosts, apiJourney, apiPrinciples, site, await contentService.getTechStack(),
  await Promise.all(projects.map((m) => projectService.getProjectBySlug(m.slug)))]);
const digits = (s) => s.replace(/\D/g, "");
cmp("bocor", "publik", "telepon tidak ada di respons publik", true,
  !publicDump.includes(phone) && !digits(publicDump).includes(digits(phone)));
cmp("bocor", "publik", "tanpa kolom CV (cv_/cvDetails/showInCv/phone)", true, !/"(cv[A-Z_]\w*|showInCv|phone|cvDetails|thesis)"/.test(publicDump));

// ------------------------------------------------------------------ Bagian 2: CV vs cv-data.json
const day = (s) => (s ? new Date(`${s}T00:00:00.000Z`) : null);
const iso = (d) => (d ? d.toISOString().slice(0, 10) : null);
const THESIS_PREFIX = /^\s*Thesis\s*&\s*Journal:\s*/i;
const CERT_TITLE = "Junior Web Developer Training and Certification";

const s = await db.siteSetting.findUnique({ where: { id: 1 } });
cmp("cv.site", "site_settings", "phone cocok berkas (nilai tidak dicetak)", true, s.phone === cv.site_settings.phone);
for (const [f, c] of [["cvSummary", "cv_summary"], ["cvLocation", "cv_location"], ["cvLanguages", "cv_languages"]]) {
  cmp("cv.site", "site_settings", c, cv.site_settings[c], s[f]);
}

const jRows = await db.journeyEntry.findMany({ where: { showInCv: true } });
cmp("cv.journey", "-", "jumlah entri show_in_cv", cv.journey.entries.length, jRows.length);
for (const e of cv.journey.entries) {
  const r = jRows.find((x) => x.kind === e.kind && iso(x.startDate) === e.start_date);
  const id = `${e._siteRef} ${e.kind}`;
  if (!r) { unknown.push({ entity: "cv.journey", item: id, field: "hilang di DB", mock: true, db: false }); continue; }
  const cert = e.kind === "Certification";
  cmp("cv.journey", id, "end_date", e.end_date, iso(r.endDate));
  cmp("cv.journey", id, "title", cert ? CERT_TITLE : e.title, r.title);
  cmp("cv.journey", id, "place", e.place, r.place, cert ? "place tetap 'BPPTIK Kominfo' (PM-2): berkas 'BPPTIK KOMINFO'" : undefined);
  cmp("cv.journey", id, "location", e.location, r.location, cert ? "lokasi sertifikasi tetap 'Bekasi' (PM-2 a): berkas 'Bekasi, West Java'" : undefined);
  cmp("cv.journey", id, "gpa", e.gpa, r.gpa);
  cmp("cv.journey", id, "thesis", e.thesis ? e.thesis.replace(THESIS_PREFIX, "").trim() : null, r.thesis,
    undefined);
  cmp("cv.journey", id, "jumlah bullet", e.cv_details.length, r.cvDetails.length);
  cmp("cv.journey", id, "cv_details", e.cv_details, r.cvDetails);
  if (e.thesis) note("cv.journey", id, "thesis", e.thesis.slice(0, 40) + "...", r.thesis.slice(0, 40) + "...", "awalan 'Thesis & Journal:' dibuang (PM-2 b); template menambahnya");
}

const pRows = await db.project.findMany({ where: { showInCv: true } });
const pCvRows = [...cv.projects.site_rows_cv.filter((r) => r.show_in_cv), ...cv.projects.cv_only_rows];
cmp("cv.projects", "-", "jumlah butir show_in_cv", pCvRows.length, pRows.length);
for (const sec of ["JMTO", "PERSONAL", "EARLIER"]) {
  cmp("cv.projects", sec, "jumlah butir per bagian", pCvRows.filter((r) => r.cv_section === sec).length, pRows.filter((r) => r.cvSection === sec).length);
}
const projCols = (r) => ({ section: r.cv_section ?? r.cvSection, title: r.cv_title ?? r.cvTitle, desc: r.cv_description ?? r.cvDescription ?? null, order: r.cv_sort_order ?? r.cvSortOrder });
for (const r of cv.projects.site_rows_cv) {
  const row = await db.project.findUnique({ where: { slug: r.slug } });
  cmp("cv.projects", r.slug, "show_in_cv", r.show_in_cv, row?.showInCv);
  if (r.show_in_cv && row) {
    cmp("cv.projects", r.slug, "kolom CV", projCols(r), projCols(row));
    cmp("cv.projects", r.slug, "tampil di situs", true, row.showInSite);
  }
}
for (const r of cv.projects.cv_only_rows) {
  const row = pRows.find((x) => !x.showInSite && x.title === r.title);
  cmp("cv.projects", r.title.slice(0, 40), "ada (khusus-CV)", true, !!row);
  if (row) {
    cmp("cv.projects", r.title.slice(0, 40), "kolom CV", projCols(r), projCols(row));
    cmp("cv.projects", r.title.slice(0, 40), "slug null & tak tampil di situs", [null, false], [row.slug, row.showInSite]);
  }
}
const dupProj = await db.project.groupBy({ by: ["title"], where: { showInSite: false }, _count: true, having: { title: { _count: { gt: 1 } } } });
cmp("cv.projects", "-", "baris khusus-CV ganda", 0, dupProj.length);

const tRows = await db.techStack.findMany({ where: { showInCv: true } });
cmp("cv.tech", "-", "jumlah baris skill show_in_cv", cv.tech_stack.cv_only_rows.length, tRows.length);
for (const r of cv.tech_stack.cv_only_rows) {
  const row = tRows.find((x) => x.name === r.name);
  cmp("cv.tech", r.name, "ada", true, !!row);
  if (row) {
    cmp("cv.tech", r.name, "kolom CV",
      { group: r.cv_group, label: r.cv_row_label, text: r.cv_row_text, order: r.cv_sort_order, logo: null, site: false },
      { group: row.cvGroup, label: row.cvRowLabel, text: row.cvRowText, order: row.cvSortOrder, logo: row.logo, site: row.showInSite });
  }
}
cmp("cv.tech", "-", "15 baris situs show_in_cv=false", 15,
  await db.techStack.count({ where: { showInSite: true, showInCv: false } }));
const grp = (rows, k) => Object.fromEntries(["BACKEND", "FRONTEND", "DATABASE", "TOOLS"].map((g) => [g, rows.filter((r) => (r[k] ?? r.cvGroup) === g).length]));
cmp("cv.tech", "-", "baris per grup", grp(cv.tech_stack.cv_only_rows, "cv_group"), grp(tRows, "cvGroup"));

// CHECK constraint terpasang dan tervalidasi (data lolos semuanya)
const chk = await db.$queryRawUnsafe(`SELECT count(*)::int AS n FROM pg_constraint WHERE contype = 'c' AND conname LIKE 'chk\\_%' AND convalidated`);
cmp("db", "-", "CHECK chk_* tervalidasi", 16, chk[0].n);

// ------------------------------------------------------------------ laporan
const fmt = (v) => { const t = JSON.stringify(v); return t === undefined ? "(tidak ada)" : t.length > 70 ? `${t.slice(0, 67)}...` : t; };
console.log(`Pemeriksaan: ${checks}`);
console.table(Object.entries(counts).map(([entity, n]) => ({
  entity, pemeriksaan: n,
  diketahui: known.filter((k) => k.entity === entity).length,
  TAK_TERDUGA: unknown.filter((k) => k.entity === entity).length,
})));
console.log("\nSelisih diketahui/disengaja:");
const idRows = known.filter((k) => k.field === "id");
const idByEntity = idRows.reduce((o, k) => ({ ...o, [k.entity]: (o[k.entity] ?? 0) + 1 }), {});
console.log(`- [id] ${JSON.stringify(idByEntity)} . id: mock "p1"/"b1"/"j1" -> id DB sebagai string ("1"); ${SITE_REASON_ID}`);
for (const k of known.filter((x) => x.field !== "id")) console.log(`- [${k.entity}] ${k.item} . ${k.field}: mock=${fmt(k.mock)} db=${fmt(k.db)} -> ${k.reason}`);
if (unknown.length) {
  console.log("\nSELISIH TAK TERDUGA:");
  for (const k of unknown) console.log(`- [${k.entity}] ${k.item} . ${k.field}: harapan=${fmt(k.mock)} db=${fmt(k.db)}`);
}
await disconnectPrisma();
console.log(unknown.length ? `\nGAGAL: ${unknown.length} selisih tak terduga.` : "\nLULUS: tidak ada selisih tak terduga.");
process.exit(unknown.length ? 1 : 0);
