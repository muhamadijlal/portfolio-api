// Seed CV (DB-3c). Mengisi HANYA kolom CV dari seed/cv-data.json (di-gitignore, memuat telepon).
// Idempotent: baris yang sudah ada di-UPDATE, baris khusus-CV dicari lewat kunci alami lalu dibuat bila belum ada.
// Jalankan lewat `npm run db:seed:cv` (dibungkus assert-local-db.js). Tidak pernah mencetak telepon.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(readFileSync(path.join(ROOT, "seed", "cv-data.json"), "utf8"));

// Gerbang PM-2: berkas harus bertanda disetujui pemilik.
if (!String(data._meta?.status).startsWith("DISETUJUI")) {
  console.error("DITOLAK: seed/cv-data.json belum bertanda DISETUJUI (PM-2).");
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const stats = {};
const bump = (k, op) => {
  stats[k] ??= { updated: 0, created: 0 };
  stats[k][op]++;
};
const day = (s) => (s ? new Date(`${s}T00:00:00.000Z`) : null);
const THESIS_PREFIX = /^\s*Thesis\s*&\s*Journal:\s*/i; // keputusan PM-2 (b): judul saja, template menambah awalan
const CERT_TITLE = "Junior Web Developer Training and Certification"; // keputusan PM-2 (c)

async function seedSite(tx) {
  const s = data.site_settings;
  const r = await tx.siteSetting.updateMany({
    where: { id: 1 },
    data: { phone: s.phone, cvSummary: s.cv_summary, cvLocation: s.cv_location, cvLanguages: s.cv_languages },
  });
  if (r.count !== 1) throw new Error("site_settings (id=1) belum ada; jalankan db:seed dulu.");
  bump("site_settings", "updated");
}

async function seedJourney(tx) {
  for (const e of data.journey.entries) {
    // Baris DB-3a dicari lewat (kind, start_date); harus tepat satu.
    const rows = await tx.journeyEntry.findMany({ where: { kind: e.kind, startDate: day(e.start_date) } });
    if (rows.length !== 1) throw new Error(`journey ${e.kind} ${e.start_date}: ditemukan ${rows.length} baris, harapan 1`);
    const cert = e.kind === "Certification";
    await tx.journeyEntry.update({
      where: { id: rows[0].id },
      data: {
        cvDetails: e.cv_details,
        gpa: e.gpa,
        thesis: e.thesis ? e.thesis.replace(THESIS_PREFIX, "").trim() : null,
        showInCv: e.show_in_cv,
        // PM-2 (a): lokasi sertifikasi tetap "Bekasi" dari DB-3a (tidak ditimpa); lainnya sesuai berkas.
        ...(cert ? { title: CERT_TITLE } : { location: e.location }),
      },
    });
    bump("journey", "updated");
  }
}

const cvProjectCols = (r) => ({
  showInCv: r.show_in_cv,
  cvSection: r.cv_section,
  cvTitle: r.cv_title,
  cvDescription: r.cv_description ?? null,
  cvSortOrder: r.cv_sort_order,
});

async function seedProjects(tx) {
  for (const r of data.projects.site_rows_cv) {
    const found = await tx.project.findUnique({ where: { slug: r.slug } });
    if (!found) throw new Error(`proyek situs "${r.slug}" belum ada; jalankan db:seed dulu.`);
    // show_in_cv=false: kolom CV dibiarkan (CHECK hanya mewajibkan cv_section/cv_title bila true).
    await tx.project.update({
      where: { id: found.id },
      data: r.show_in_cv ? cvProjectCols(r) : { showInCv: false },
    });
    bump("projects(situs)", "updated");
  }
  for (const r of data.projects.cv_only_rows) {
    // Kunci alami baris khusus-CV: show_in_site=false + title.
    const found = await tx.project.findFirst({ where: { showInSite: false, title: r.title } });
    const cols = { ...cvProjectCols(r), title: r.title, showInSite: false };
    if (found) await tx.project.update({ where: { id: found.id }, data: cols });
    else await tx.project.create({ data: { ...cols, slug: null, isActive: true } });
    bump("projects(khusus-CV)", found ? "updated" : "created");
  }
}

async function seedTech(tx) {
  for (const r of data.tech_stack.cv_only_rows) {
    const found = await tx.techStack.findFirst({ where: { showInSite: false, name: r.name } });
    const cols = {
      name: r.name,
      logo: null,
      showInSite: false,
      showInCv: true,
      cvGroup: r.cv_group,
      cvRowLabel: r.cv_row_label ?? null,
      cvRowText: r.cv_row_text,
      cvSortOrder: r.cv_sort_order,
    };
    if (found) await tx.techStack.update({ where: { id: found.id }, data: cols });
    else await tx.techStack.create({ data: { ...cols, isActive: true, sortOrder: 0 } });
    bump("tech_stack(khusus-CV)", found ? "updated" : "created");
  }
}

try {
  // Satu transaksi: gagal CHECK/lookup di tengah jalan tidak meninggalkan data setengah jadi.
  await prisma.$transaction(async (tx) => {
    await seedSite(tx);
    await seedJourney(tx);
    await seedProjects(tx);
    await seedTech(tx);
  });
  console.table(stats);
} finally {
  await prisma.$disconnect();
}
