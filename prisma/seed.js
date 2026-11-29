// Seed non-CV (DB-3a). Idempotent: hanya MENAMBAH baris yang belum ada (kunci alami per tabel),
// tidak pernah menimpa/menghapus baris yang sudah ada (aman terhadap edit admin dan kolom CV DB-3c).
// Jalankan lewat `npm run db:seed` (dibungkus assert-local-db.js). Tidak mencetak kredensial.
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import sharp from "sharp";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.ts";

import { projects } from "../seed/data/projects.js";
import { projectDetails } from "../seed/data/projectDetails.js";
import { blogPosts } from "../seed/data/blogPosts.js";
import { blogContent } from "../seed/data/blogContent.js";
import { about, techStack, journey, principles } from "../seed/data/content.js";
import { SITE } from "../seed/data/site.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const UPLOADS = path.join(ROOT, "uploads");
const V2_IMAGES = path.resolve(ROOT, "../portfolio-v2/public/images");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const stats = {};
const bump = (k, created) => {
  stats[k] ??= { created: 0, skipped: 0 };
  stats[k][created ? "created" : "skipped"]++;
};

// Hero bio hardcoded di HeroSection.jsx (Q4); disalin di sini karena bukan bagian src/data.
const HERO_BIO =
  "I'm Haidar, a fullstack web developer helping teams build web apps that are fast, clean, and easy to maintain.";

// Placeholder "TODO cek" pada komentar projects.js: tahun Travoy Park belum dipastikan -> draf.
const TODO_CHECK_SLUGS = new Set(["travoypark"]);

// Format mock "MM/YYYY", "YYYY", atau "Present" -> Date (tanggal 1, UTC). null = Present.
function parseMonth(s, edge) {
  if (/^present$/i.test(s)) return null;
  let m = /^(\d{2})\/(\d{4})$/.exec(s);
  if (m) return new Date(Date.UTC(+m[2], +m[1] - 1, 1));
  m = /^(\d{4})$/.exec(s);
  if (m) return new Date(Date.UTC(+m[1], edge === "start" ? 0 : 11, 1)); // Q47/Q54: 01 mulai, 12 selesai
  throw new Error(`Format periode tidak dikenal: ${s}`);
}
function parsePeriod(period) {
  const [a, b] = period.split(/\s*[—–-]\s*/);
  return [parseMonth(a, "start"), parseMonth(b, "end")];
}

async function migrateImage(file) {
  const src = path.join(V2_IMAGES, file);
  if (!existsSync(src)) return null;
  await mkdir(UPLOADS, { recursive: true });
  const name = `${randomUUID()}.webp`;
  await sharp(src).rotate().webp({ quality: 82 }).toFile(path.join(UPLOADS, name)); // EXIF dibuang
  return `/uploads/${name}`;
}

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) throw new Error("ADMIN_EMAIL dan ADMIN_PASSWORD wajib diisi di .env.");
  if (password.length < 12 || password === "change-me") throw new Error("ADMIN_PASSWORD terlalu lemah / masih placeholder.");
  if (email === SITE.EMAIL.toLowerCase()) throw new Error("ADMIN_EMAIL tidak boleh sama dengan email publik situs.");
  const exists = await prisma.user.findUnique({ where: { email } });
  if (!exists) await prisma.user.create({ data: { email, passwordHash: await bcrypt.hash(password, 12), role: "ADMIN" } });
  bump("users", !exists);
}

async function seedSite() {
  const exists = await prisma.siteSetting.findUnique({ where: { id: 1 } });
  if (!exists) {
    await prisma.siteSetting.create({
      data: {
        id: 1,
        brand: SITE.BRAND,
        fullName: SITE.FULL_NAME,
        role: SITE.ROLE,
        roles: SITE.ROLES,
        location: SITE.LOCATION,
        email: SITE.EMAIL,
        heroBio: HERO_BIO,
        aboutText: about.text,
        portrait: await migrateImage("portrait.jpg"),
        portraitLight: await migrateImage("portrait-light.jpg"),
      },
    });
  }
  bump("site_settings", !exists);

  for (const [i, s] of SITE.SOCIALS.entries()) {
    const found = await prisma.socialLink.findUnique({ where: { key: s.id } });
    if (!found) await prisma.socialLink.create({ data: { key: s.id, label: s.label, href: s.href, sortOrder: i } });
    bump("social_links", !found);
  }
}

async function seedProjects() {
  for (const [i, p] of projects.entries()) {
    const found = await prisma.project.findUnique({ where: { slug: p.slug } });
    if (!found) {
      const d = projectDetails[p.slug] ?? {};
      await prisma.project.create({
        data: {
          title: p.title,
          slug: p.slug,
          category: p.category,
          type: p.type,
          year: p.year,
          summary: p.summary,
          stack: p.stack,
          tone: p.tone,
          size: p.size,
          role: d.role ?? null,
          overview: d.overview ?? null,
          challenge: d.challenge ?? null,
          solution: d.solution ?? null,
          highlights: d.highlights ?? [],
          links: d.links ?? [],
          isActive: !TODO_CHECK_SLUGS.has(p.slug),
          isFeatured: p.isFeatured,
          sortOrder: i,
          showInSite: true,
          // show_in_cv tetap false: CHECK mewajibkan cv_section + cv_title bila true; kolom CV diisi DB-3c.
          showInCv: false,
        },
      });
    }
    bump("projects", !found);
  }
}

async function seedTech() {
  for (const [i, t] of techStack.entries()) {
    const found = await prisma.techStack.findFirst({ where: { name: t.name, showInSite: true } });
    if (!found) await prisma.techStack.create({ data: { name: t.name, logo: t.logo, sortOrder: i, showInSite: true, showInCv: false } });
    bump("tech_stack", !found);
  }
}

async function seedJourney() {
  for (const [i, j] of journey.entries()) {
    const [startDate, endDate] = parsePeriod(j.period);
    let title = j.title;
    let gpa = null;
    let place = j.place;
    let location = null;
    if (j.kind === "Education") {
      // Q48/Q52: judul mock "Informatics Engineering · GPA 3.70" dipecah ke title + gpa.
      const m = /^(.*?)\s*·\s*GPA\s+([\d.]+)$/.exec(title);
      if (m) [, title, gpa] = m;
    }
    if (j.kind === "Certification") {
      // Q52/Q54: "BPPTIK Kominfo · Bekasi" dipecah ke place + location.
      const [org, city] = place.split(/\s*·\s*/);
      place = org;
      location = city ?? null;
    }
    const found = await prisma.journeyEntry.findFirst({ where: { kind: j.kind, title, place, startDate } });
    if (!found) {
      await prisma.journeyEntry.create({
        data: { kind: j.kind, title, place, location, startDate, endDate, gpa, sortOrder: i, showInCv: true },
      });
    }
    bump("journey", !found);
  }
}

async function seedPrinciples() {
  for (const [i, p] of principles.entries()) {
    const found = await prisma.principle.findFirst({ where: { title: p.title } });
    if (!found) await prisma.principle.create({ data: { title: p.title, body: p.body, sortOrder: i } });
    bump("principles", !found);
  }
}

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

async function seedBlog() {
  const cats = new Map();
  for (const name of ["Backend", "Frontend", "DevOps"]) {
    const found = await prisma.blogCategory.findUnique({ where: { name } });
    cats.set(name, found ?? (await prisma.blogCategory.create({ data: { name, slug: slugify(name) } })));
    bump("blog_categories", !found);
  }
  for (const b of blogPosts) {
    const found = await prisma.blogPost.findUnique({ where: { slug: b.slug } });
    if (!found) {
      const cat = cats.get(b.category);
      if (!cat) throw new Error(`Kategori blog tidak dikenal: ${b.category}`);
      const date = /^\d{4}-\d{2}-\d{2}/.test(b.publishedAt) ? new Date(b.publishedAt) : null; // "[date]" -> null -> draf
      await prisma.blogPost.create({
        data: {
          slug: b.slug,
          title: b.title,
          excerpt: b.excerpt,
          categoryId: cat.id,
          tone: b.tone,
          content: blogContent[b.slug] ?? [],
          readingMinutes: b.readingMinutes,
          isActive: date !== null,
          publishedAt: date,
        },
      });
    }
    bump("blog_posts", !found);
  }
}

try {
  await seedAdmin();
  await seedSite();
  await seedProjects();
  await seedTech();
  await seedJourney();
  await seedPrinciples();
  await seedBlog();
  console.table(stats);
} finally {
  await prisma.$disconnect();
}
