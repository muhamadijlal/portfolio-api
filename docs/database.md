# Dokumentasi Skema Database

Status (kondisi akhir, 2026-11-29): **skema disetujui (Q50), migration `20261129000000_init` diterapkan ke `portfolio_dev`, seed non-CV (DB-3a) dan seed CV (DB-3c) dijalankan, data CV disetujui pemilik (PM-2, Q55), paritas data diverifikasi (DB-4, lulus).** Dokumen ini mengikuti implementasi aktual: `prisma/schema.prisma`, `prisma/migrations/20261129000000_init/migration.sql`, `prisma/seed.js`, `prisma/seed-cv.js`, `scripts/verify-parity.js`, dan `src/services/cv.service.js`.

Aturan kerja: skrip `db:*` hanya boleh ke DB lokal `portfolio_dev` (dijaga `scripts/assert-local-db.js`). `prisma db push` dilarang; selalu `prisma migrate`. Rollback manual (Prisma tidak punya down): `prisma/rollback/20261129000000_init.down.sql`, hanya lokal. Produksi (`migrate deploy`) belum ditetapkan; itu bagian TW-2/BE-11.

Sumber rancangan: `portfolio-v2/docs/plan/admin-backend.md` (keputusan Q1-Q55), mock lama `portfolio-v2/src/data/*.js` dan `src/constants/site.js` (disalin ke `seed/data/`), dan PDF referensi CV. Dokumen terkait: `docs/api.md` (kontrak endpoint), `docs/auth.md`, `docs/cv-template.md`.

## Daftar isi

1. [Ringkasan](#1-ringkasan)
2. [ERD](#2-erd)
3. [Pemetaan field ke kolom](#3-pemetaan-field-ke-kolom)
4. [Pemetaan ke bentuk return service](#4-pemetaan-ke-bentuk-return-service)
5. [Enum](#5-enum)
6. [Constraint (CHECK)](#6-constraint)
7. [Index](#7-index)
8. [Alasan keputusan desain](#8-alasan-keputusan-desain)
9. [Kontrak data CV (`CvData`)](#9-kontrak-data-cv)
10. [Keputusan otomatis](#10-keputusan-otomatis-db-1)
11. [Pertanyaan pemilik (status)](#11-pertanyaan-pemilik-status)
12. [Seed non-CV (DB-3a)](#12-seed-non-cv-db-3a)
13. [Seed CV (DB-3c)](#13-seed-cv-db-3c)
14. [Verifikasi DB-4](#14-verifikasi-db-4)

## 1. Ringkasan

10 tabel, 7 enum, tanpa tabel CV terpisah.

| Tabel | Isi | Entitas rencana |
|---|---|---|
| `users`, `refresh_tokens` | satu admin, refresh token ter-hash | T |
| `site_settings` (singleton) | identitas, bio hero, about, field CV (`phone`, `cv_summary`, `cv_location`, `cv_languages`) | F, J |
| `social_links` | tautan sosial | J |
| `projects` | proyek + detail + kolom CV | A, B, C |
| `tech_stack` | tech stack + kolom skill CV | G |
| `journey` | karier/pendidikan/sertifikasi + kolom CV | H |
| `principles` | prinsip kerja | I |
| `blog_categories`, `blog_posts` | kategori terkelola; artikel dengan JSONB `content` | S, D, E |

Tidak ada tabel/kolom untuk CRUD user, register, atau role selain `ADMIN`. Enum `Role` hanya `ADMIN`.

## 2. ERD

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "punya (cascade)"
    blog_categories ||--o{ blog_posts : "mengelompokkan (restrict)"

    users {
        uuid id PK
        text email UK
        text password_hash
        Role role "ADMIN"
    }
    refresh_tokens {
        uuid id PK
        uuid user_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz revoked_at "null = masih berlaku"
    }
    site_settings {
        int id PK "selalu 1"
        text brand
        text full_name
        text role
        text_arr roles
        text location
        text email
        text hero_bio
        text about_text
        text portrait
        text portrait_light
        text phone "admin-only"
        text cv_summary
        text cv_location
        text_arr cv_languages
    }
    social_links {
        int id PK
        text key UK
        text label
        text href
        int sort_order
        bool is_active
    }
    projects {
        int id PK
        text slug UK "nullable"
        text title
        ProjectType type
        Tone tone
        CardSize size
        bool is_active
        bool is_featured
        int sort_order
        bool show_in_site
        bool show_in_cv
        CvProjectSection cv_section
        text cv_title
        text cv_description
        int cv_sort_order
    }
    tech_stack {
        int id PK
        text name
        text logo "nullable"
        bool is_active
        int sort_order
        bool show_in_site
        bool show_in_cv
        CvSkillGroup cv_group
        text cv_row_label
        text cv_row_text
        int cv_sort_order
    }
    journey {
        int id PK
        JourneyKind kind
        text title
        text place
        text location
        date start_date
        date end_date "null = Present"
        text gpa
        text thesis
        bool is_active
        int sort_order
        bool show_in_cv
        text_arr cv_details
    }
    principles {
        int id PK
        text title
        text body
        bool is_active
        int sort_order
    }
    blog_categories {
        int id PK
        text name UK
        text slug UK
    }
    blog_posts {
        int id PK
        text slug UK
        text title
        int category_id FK
        jsonb content
        int reading_minutes
        bool is_active
        timestamptz published_at
        text cover_image "nullable"
    }
```

Hanya dua relasi berupa foreign key (`users` -> `refresh_tokens`, `blog_categories` -> `blog_posts`). Tabel konten lain berdiri sendiri karena memang tidak saling merujuk (proyek tidak merujuk tech stack: `stack[]` di mock adalah teks bebas, mis. "Laravel 12", "Java (Ant)"). Kolom lengkap ada di `prisma/schema.prisma`; diagram hanya menampilkan kolom kunci (kolom `created_at`/`updated_at`, teks detail proyek, `excerpt`, `tone`, `image`/`gallery` dan sejenisnya tidak digambar). Notasi: `PK` kunci utama, `FK` kunci asing, `UK` unik; `text_arr` = `text[]`.

Hubungan logis (tanpa foreign key) yang dipakai saat membangun CV dan respons publik. `site_settings` dan `social_links` melengkapi header CV; empat tabel konten menyusun bagian-bagian CV:

```mermaid
flowchart LR
    SS[site_settings] -->|"fullName, email, cv_location, phone*"| H[header]
    SS -->|cv_summary| SUM[summary]
    SS -->|cv_languages| LANG[languages]
    SL["social_links (key = github)"] --> H
    J[journey] -->|"kind = Education"| ED[education]
    J -->|"kind = Work"| EX[experience]
    J -->|"kind = Certification"| CE[certifications]
    P["projects (show_in_cv)"] -->|"cv_section = JMTO"| PE[projectExperience]
    P -->|PERSONAL| PP[personalProjects]
    P -->|EARLIER| EP[earlierProjects]
    T["tech_stack (show_in_cv)"] -->|cv_group| SK[skills]
```

`phone*` hanya masuk varian `full` (bagian 9).

## 3. Pemetaan field ke kolom

Semua nama tabel/kolom snake_case; model Prisma PascalCase dengan `@map`. Kolom umum yang tidak diulang: `created_at`, `updated_at` di semua tabel konten.

### A. Proyek (`projects`) - `src/data/projects.js`

| Field mock | Kolom | Catatan |
|---|---|---|
| `id` ("p1") | `id` Int | Dikirim sebagai string oleh service (`String(id)`); hanya dipakai sebagai key. |
| `slug` | `slug` text, unik, nullable | Nullable agar baris khusus-CV tidak butuh slug; wajib bila `show_in_site` (CHECK). |
| `title` | `title` | Selalu terisi (label admin; baris khusus-CV = judul CV). |
| `category` | `category` | Wajib bila `show_in_site`. |
| `type` | `type` enum `ProjectType` | webapp, dashboard, integration, personal. |
| `year` | `year` text | Teks bebas seperti mock. |
| `summary` | `summary` | |
| `stack[]` | `stack` text[] | Teks bebas. |
| `isFeatured` | `is_featured` | |
| `tone` | `tone` enum `Tone` | Termasuk `mono` (dipakai p14, tidak ada di typedef). Default `slate`. |
| `size` | `size` enum `CardSize` | sm / lg. Default `sm`. |
| urutan array | `sort_order` | Urutan situs ("Selected Work", "proyek berikutnya"). |
| (baru) status | `is_active`, `show_in_site` | Draf; baris khusus-CV. |
| (baru) gambar | `image` nullable, `gallery` text[] | URL hasil upload. Menggantikan konvensi nama berkas `/images/projects/<slug>.jpg`. Properti tambahan, tidak ada di mock. |
| (baru) CV | `show_in_cv`, `cv_section` (JMTO/PERSONAL/EARLIER), `cv_title`, `cv_description`, `cv_sort_order` | Q26, Q46. |

### B. Detail proyek - `src/data/projectDetails.js` (kolom di `projects`)

| Field mock | Kolom |
|---|---|
| `role`, `overview`, `challenge`, `solution` | `role`, `overview`, `challenge`, `solution` (text, nullable) |
| `highlights[]` | `highlights` text[] |
| `links[]` | `links` JSONB array `[{ label, href }]` (CHECK bertipe array; divalidasi Zod) |

Satu tabel, bukan dua: relasi 1:1 tanpa manfaat pemisahan di sini; daftar tidak membawa teks panjang karena Prisma `select` memilih kolom (lihat 8, butir 4).

### C. Tipe proyek - `projectTypes`

Tidak punya tabel: enum `ProjectType`. Opsi "All" dan label tampilan ("Web App", ...) adalah konstanta di service/frontend, bukan data.

### D. Blog (`blog_posts`) - `src/data/blogPosts.js`

| Field mock | Kolom | Catatan |
|---|---|---|
| `id` ("b1") | `id` Int | String di service. |
| `slug` | `slug` unik | |
| `title`, `excerpt` | `title`, `excerpt` | |
| `category` (teks) | `category_id` FK ke `blog_categories` (`name` dikirim sebagai `category`) | `ON DELETE RESTRICT` (A11). |
| `publishedAt` | `published_at` timestamptz nullable | Diisi otomatis saat pertama aktif, tidak pernah dikosongkan lagi. Placeholder "[date]" di mock = null (di-seed `is_active=false`). |
| `readingMinutes` | `reading_minutes` Int default 1 | Dihitung backend saat simpan (Q16). |
| `tone` | `tone` enum `Tone` | Fallback gradient bila tanpa cover. Nilai `mono` secara teknis valid; Zod blog membatasi ke 6 nilai mock. |
| (baru) | `cover_image` nullable, `is_active` (default false) | Q11, Q18. |

### E. Isi artikel - `src/data/blogContent.js`

| Field mock | Kolom |
|---|---|
| `blogContent[slug]` (array blok) | `blog_posts.content` JSONB array. Nama tipe tetap `p`, `h2`, `h3`, `list {items}`, `code {lang, code}`, `quote {text}`, `image {src, alt, caption}` (Q33). Format inline: `p`/`quote` boleh punya `marks` opsional dan item `list` boleh berupa string atau `{text, marks?}`; tanpa perubahan kolom/migrasi (lihat `docs/api.md` 6.6). Database hanya menjamin "array"; bentuk tiap blok dijaga Zod (BE-4b), tanpa transform saat seed. |

### F. About - `content.js` `about`

| Field | Kolom |
|---|---|
| `about.text` | `site_settings.about_text` (penanda `**tebal**` tetap). Disimpan di singleton karena hanya ada satu. |

### G. Tech stack (`tech_stack`) - `content.js` `techStack`

| Field mock | Kolom | Catatan |
|---|---|---|
| `name` | `name` | Label admin; baris khusus-CV = nama baris. |
| `logo` | `logo` text nullable | Kunci `TECH_LOGOS`; wajib bila `show_in_site` (CHECK). Daftar kunci yang sah dijaga Zod, bukan DB (daftarnya di kode frontend, Q9). |
| urutan | `sort_order` | |
| (baru) | `is_active`, `show_in_site`, `show_in_cv` | |
| (baru) CV | `cv_group` (BACKEND/FRONTEND/DATABASE/TOOLS), `cv_row_label`, `cv_row_text`, `cv_sort_order` | Q22, Q46. Satu baris tabel = satu baris teks di bagian Skill CV. |

### H. Journey (`journey`) - `content.js` `journey`

| Field mock | Kolom | Catatan |
|---|---|---|
| `id` ("j1") | `id` Int | String di service. |
| `kind` | `kind` enum `JourneyKind` | Work / Certification / Education. |
| `period` | `start_date`, `end_date` (`date`) | Diturunkan, lihat bagian 4. Selalu tanggal 1 (Q34). |
| `isCurrent` | diturunkan dari `end_date IS NULL` | Tidak disimpan. |
| `title` | `title` | Pendidikan: hanya jurusan ("Informatics Engineering", Q48). |
| `place` | `place` | Organisasi/institusi. |
| (baru) | `location` text nullable | Kota/negara; dipakai CV (Q42). |
| (baru) | `gpa` text nullable, `thesis` text nullable | Q42; `gpa` teks ("3.70"). |
| urutan | `sort_order` | Urutan situs. |
| (baru) | `is_active`, `show_in_cv`, `cv_details` text[] | Q21. |

Tidak ada `show_in_site`/`cv_sort_order` di journey: semua entri karier selalu tampil di situs (tidak ada entri khusus-CV, lihat daftar selisih), dan urutan CV = `start_date` terbaru dulu.

### I. Principles (`principles`)

| Field mock | Kolom |
|---|---|
| `id` ("01"...) | tidak disimpan; diturunkan dari urutan (`sort_order`) sebagai "01", "02", ... di antara baris aktif. |
| `title`, `body` | `title`, `body` |
| (baru) | `sort_order`, `is_active` |

### J. Pengaturan situs - `constants/site.js` `SITE`

| Field `SITE` | Kolom | Catatan |
|---|---|---|
| `BRAND` | `site_settings.brand` | |
| `FULL_NAME` | `full_name` | Dipakai juga header CV. |
| `ROLE` | `role` | |
| `ROLES[3]` | `roles` text[] | |
| `LOCATION` | `location` | Terpisah dari `cv_location` (Q24). |
| `EMAIL` | `email` | Dipakai juga header CV. |
| `PORTRAIT`, `PORTRAIT_LIGHT` | `portrait`, `portrait_light` nullable | URL upload (Q5). |
| `SOCIALS[]` `{id, label, href}` | tabel `social_links` (`key` = `id`, `label`, `href`, `sort_order`, `is_active`) | Baris `github` dipakai header CV. |
| `CV_URL` | tidak ada | Dihapus; tombol menunjuk endpoint API. |
| `MARQUEE` | tidak ada | Tetap di kode (Q4). |
| (bio hero, hardcoded di `HeroSection.jsx`) | `hero_bio` | Q4. |
| (baru) CV | `phone`, `cv_summary`, `cv_location`, `cv_languages` text[] | Q24, Q27. `phone` hanya dikembalikan ke admin. |

### S. Kategori blog (`blog_categories`)

`id`, `name` (unik), `slug` (unik). Tanpa `sort_order`: daftar diurutkan menurut nama, cukup untuk 3-4 kategori. Seed awal dari mock: Backend, Frontend, DevOps.

### T. Auth (`users`, `refresh_tokens`)

| Tabel | Kolom |
|---|---|
| `users` | `id` uuid, `email` unik, `password_hash` (bcrypt/argon2; bukan password), `role` enum `Role` default `ADMIN` |
| `refresh_tokens` | `id` uuid, `user_id` FK (`ON DELETE CASCADE`), `token_hash` unik (SHA-256), `expires_at`, `revoked_at` nullable (isi = dicabut), `created_at` |

Tidak ada kolom nama/avatar/username, tidak ada tabel role/permission, tidak ada token reset password (reset lewat CLI, Q2).

## 4. Pemetaan ke bentuk return service

Prinsip: backend mengirim JSON yang, setelah dipetakan service frontend, sama persis dengan return di bawah. Properti tambahan boleh (aditif), properti yang ada tidak berubah nama/tipe.

### projectService

| Fungsi | Bentuk return | Dari DB |
|---|---|---|
| `getProjects()` | `Project[]` `{id, slug, title, category, type, year, summary, stack, isFeatured, tone, size}` | `projects` WHERE `is_active` AND `show_in_site`, ORDER BY `sort_order`. `id` = `String(id)`. Tidak menyertakan kolom detail/CV. |
| `getFeaturedProjects()` | subset di atas | tambahan `is_featured = true`, urutan sama. |
| `getProjectTypes()` | `[{id, label}]` | Konstanta ("All" + enum `ProjectType`); bukan query. |
| `getProjectBySlug(slug)` | `{ project, next }` atau null | `project` = baris + `role, overview, challenge, solution, highlights, links` (`links` bisa kosong `[]`, mock menjadikannya opsional). Null bila slug tak ada, `is_active=false`, atau `show_in_site=false`. `next` = baris aktif+situs berikutnya menurut `sort_order`, berputar ke yang pertama (aturan sama dengan mock). |

### blogService

| Fungsi | Bentuk return | Dari DB |
|---|---|---|
| `getPosts()` | `BlogPost[]` `{id, slug, title, excerpt, category, publishedAt, readingMinutes, tone}` | `blog_posts` JOIN `blog_categories` WHERE `is_active`, ORDER BY `published_at` DESC. `category` = `blog_categories.name`; `publishedAt` = ISO string `published_at`. |
| `getLatestPosts(limit)` | N pertama | sama, `LIMIT`. |
| `getPostBySlug(slug, relatedLimit)` | `{ post: {..., content}, related }` atau null | `post` = baris di atas + `content` (JSONB apa adanya); `related` = baris aktif lain (bukan slug ini), urutan terbaru dulu, `LIMIT relatedLimit`. Null bila tidak ada atau nonaktif. |

Properti aditif: `coverImage` (nullable). Perbedaan yang diketahui dari mock: urutan mock = urutan array, DB = `published_at` terbaru; keempat tulisan mock berstatus draf saat seed (Q19), sehingga di situs tampil kosong sampai pemilik mengaktifkannya.

### contentService

| Fungsi | Bentuk return | Dari DB |
|---|---|---|
| `getAbout()` | `{ text }` | `site_settings.about_text` |
| `getTechStack()` | `[{ name, logo }]` | `tech_stack` WHERE `is_active` AND `show_in_site`, ORDER BY `sort_order` |
| `getJourney()` | `[{ id, kind, period, title, place, isCurrent }]` | `journey` WHERE `is_active`, ORDER BY `sort_order`; lihat aturan di bawah |
| `getPrinciples()` | `[{ id, title, body }]` | `principles` WHERE `is_active`, ORDER BY `sort_order`; `id` = urutan 1-based berpadding 2 digit ("01") |
| `getSiteSettings()` (service baru) | `{ BRAND, FULL_NAME, ROLE, ROLES, LOCATION, EMAIL, PORTRAIT, PORTRAIT_LIGHT, SOCIALS: [{id, label, href}], heroBio }` | `site_settings` + `social_links` WHERE `is_active` ORDER BY `sort_order`. Tanpa `phone`, `cv_*`, `about_text`. |

Aturan journey (API mengirim `startDate`, `endDate`; `period`/`isCurrent` disusun di service frontend, Q7):

- `isCurrent` = `end_date` null.
- Format tanggal `MM/YYYY`. Work dan Certification: `"MM/YYYY — MM/YYYY"` atau `"MM/YYYY — Present"` (em dash U+2014 di situs).
- **Education: tahun saja (Q47)**, en dash: `"YYYY – YYYY"` (mock memakai em dash; ini pengecualian yang sudah disetujui).
- Judul situs pendidikan: `gpa` terisi ? `title + " · GPA " + gpa` : `title`. Contoh: "Informatics Engineering" + "3.70" menjadi "Informatics Engineering · GPA 3.70" (sama dengan mock). Entri non-pendidikan memakai `title` apa adanya.
- `place` situs per `kind` (Q52): **Certification** menampilkan `place · location` ("BPPTIK Kominfo · Bekasi", sama dengan mock; di DB `location` sertifikasi = "Bekasi", Q54/PM-2, sehingga situs identik dengan mock); **Work** dan **Education** menampilkan `place` saja. Ini logika frontend (endpoint hanya mengirim `place` dan `location` mentah, lihat `docs/api.md` 4.3), bukan skema. Bila `location` kosong pada sertifikasi, tampil `place` saja.

### Hasil CV

Objek `CvData` dibahas di bagian 9; seluruhnya disusun BE-9 dari `journey`, `projects`, `tech_stack`, `site_settings`, `social_links`.

## 5. Enum

| Enum | Nilai | Dipakai |
|---|---|---|
| `Role` | `ADMIN` | `users.role` |
| `ProjectType` | webapp, dashboard, integration, personal | `projects.type` (Q8) |
| `Tone` | crimson, cobalt, sage, coral, sand, slate, mono | `projects.tone`, `blog_posts.tone` |
| `CardSize` | sm, lg | `projects.size` |
| `JourneyKind` | Work, Certification, Education | `journey.kind` |
| `CvProjectSection` | JMTO, PERSONAL, EARLIER | `projects.cv_section` |
| `CvSkillGroup` | BACKEND, FRONTEND, DATABASE, TOOLS | `tech_stack.cv_group` |

Menambah nilai enum butuh migration; ini sengaja (nilai-nilai ini bagian dari desain dan kode, bukan data editor).

## 6. Constraint

Dari Prisma (otomatis): PK; unik `users.email`, `refresh_tokens.token_hash`, `projects.slug`, `social_links.key`, `blog_categories.name`/`slug`, `blog_posts.slug`; FK `refresh_tokens.user_id` CASCADE, `blog_posts.category_id` RESTRICT; NOT NULL dan default seperti di skema.

**16 CHECK yang ditambahkan sebagai SQL manual di migration `20261129000000_init`** (bagian bertanda "SQL MANUAL" di akhir `migration.sql`; sudah diterapkan dan diverifikasi 16/16 di `portfolio_dev`). Migration baru yang mengubah kolom terkait wajib ikut memperbarui constraint dan tabel ini.

| # | Nama constraint | Tabel | Ekspresi | Tujuan |
|---|---|---|---|---|
| 1 | `chk_site_settings_singleton` | `site_settings` | `id = 1` | Singleton: hanya satu baris. |
| 2 | `chk_projects_site_complete` | `projects` | `NOT show_in_site OR (slug, category, type, year, summary semuanya NOT NULL)` | Baris situs lengkap; baris khusus-CV boleh ringkas. |
| 3 | `chk_projects_cv_complete` | `projects` | `NOT show_in_cv OR (cv_section IS NOT NULL AND cv_title IS NOT NULL)` | Baris CV punya bagian dan judul (`cv_description` boleh kosong: sebagian butir "Earlier projects" hanya nama). |
| 4 | `chk_projects_visible_somewhere` | `projects` | `show_in_site OR show_in_cv` | Baris yang tidak tampil di mana pun tidak boleh ada (hapus saja). |
| 5 | `chk_projects_links_array` | `projects` | `jsonb_typeof(links) = 'array'` | |
| 6 | `chk_projects_slug_format` | `projects` | `slug IS NULL OR slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'` | Regex slug juga di DB (sabuk pengaman; Zod tetap sumber). |
| 7 | `chk_tech_stack_site_complete` | `tech_stack` | `NOT show_in_site OR logo IS NOT NULL` | Q46: `logo` nullable hanya untuk baris khusus-CV. |
| 8 | `chk_tech_stack_cv_complete` | `tech_stack` | `NOT show_in_cv OR (cv_group IS NOT NULL AND cv_row_text IS NOT NULL)` | |
| 9 | `chk_tech_stack_visible_somewhere` | `tech_stack` | `show_in_site OR show_in_cv` | Seperti proyek. |
| 10 | `chk_journey_date_order` | `journey` | `end_date IS NULL OR end_date >= start_date` | |
| 11 | `chk_journey_first_of_month` | `journey` | `EXTRACT(DAY FROM start_date) = 1 AND (end_date IS NULL OR EXTRACT(DAY FROM end_date) = 1)` | Presisi bulan (Q34): selalu tanggal 1. |
| 12 | `chk_blog_posts_active_has_published_at` | `blog_posts` | `NOT is_active OR published_at IS NOT NULL` | Artikel aktif pasti punya `published_at`. |
| 13 | `chk_blog_posts_content_array` | `blog_posts` | `jsonb_typeof(content) = 'array'` | |
| 14 | `chk_blog_posts_reading_minutes` | `blog_posts` | `reading_minutes >= 1` | |
| 15 | `chk_blog_posts_slug_format` | `blog_posts` | `slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'` | |
| 16 | `chk_blog_categories_slug_format` | `blog_categories` | `slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'` | |

Aturan yang sengaja **tidak** di DB (dijaga Zod/service): isi tiap blok artikel, `logo` termasuk kunci `TECH_LOGOS`, URL gambar hanya dari server sendiri, panjang teks, slug terkunci setelah aktif, `published_at` terisi saat pertama aktif, kategori tak bisa dihapus saat dipakai (sudah dijaga FK RESTRICT; service menerjemahkannya menjadi 409).

## 7. Index

| Tabel | Index | Dipakai oleh |
|---|---|---|
| `projects` | unik `slug` | detail proyek |
| `projects` | `(is_active, show_in_site, sort_order)` | daftar situs, "next" |
| `projects` | `(is_featured)` | `getFeaturedProjects` |
| `projects` | `(type)` | filter tipe (bila filter pindah ke server) |
| `projects` | `(is_active, show_in_cv, cv_section, cv_sort_order)` | penyusun CV |
| `tech_stack` | `(is_active, show_in_site, sort_order)` | daftar situs |
| `tech_stack` | `(is_active, show_in_cv, cv_group, cv_sort_order)` | penyusun CV |
| `journey` | `(is_active, sort_order)` | daftar situs |
| `journey` | `(is_active, show_in_cv, kind, start_date)` | penyusun CV |
| `principles` | `(is_active, sort_order)` | daftar situs |
| `social_links` | `(is_active, sort_order)` | daftar situs |
| `blog_posts` | unik `slug`; `(is_active, published_at DESC)`; `(category_id)` | detail, daftar terbaru, FK |
| `refresh_tokens` | unik `token_hash`; `(user_id)`; `(expires_at)` | verifikasi, pencabutan semua token user, pembersihan kedaluwarsa |
| `users` | unik `email` | login |

Data kecil (puluhan baris): index ini lebih sebagai kebiasaan baik dan syarat DB-1 daripada kebutuhan performa.

## 8. Alasan keputusan desain

1. **Opsi A (Q46): baris khusus-CV di tabel yang sama.** `show_in_site` + `show_in_cv` + `cv_sort_order` memungkinkan butir gabungan dan skill tanpa padanan hidup di `projects`/`tech_stack` tanpa tabel CV. Harga: kolom nullable dan CHECK. Keamanan: semua endpoint publik wajib memfilter `show_in_site`, dan CHECK mencegah baris situs tak lengkap.
2. **Nullable + CHECK, bukan data palsu.** Baris khusus-CV tidak perlu `slug`, `type`, `summary`. Daripada mengisi nilai sampah agar kolom NOT NULL, kolom dijadikan nullable dan kelengkapannya dipaksa CHECK hanya untuk baris situs.
3. **Dua urutan, satu tabel.** `sort_order` mengatur situs (layout sm/lg berpasangan), `cv_sort_order` mengatur CV. Keduanya tidak unik, karena reorder batch (BE-5) menulis ulang banyak baris sekaligus; unique constraint akan memaksa trik dua langkah. Reorder situs hanya menyentuh baris `show_in_site`, reorder CV hanya baris `show_in_cv`.
4. **Detail proyek di tabel yang sama.** Relasi 1:1 tanpa kebutuhan lifecycle berbeda; satu tabel menyederhanakan CRUD dan transaksi. Kekhawatiran "daftar membawa teks panjang" ditangani dengan `select` eksplisit (service daftar tidak mengambil kolom detail). Jika kelak terasa lambat, pemisahan adalah migration sederhana.
5. **Singleton `site_settings` + `CHECK (id = 1)`**, bukan tabel key-value. Kolom bertipe memberi validasi dan tipe yang jelas; `about_text` dan `hero_bio` ikut di sini karena hanya satu. `social_links` terpisah karena berbentuk daftar berurutan. `phone` bersama kolom lain, tetapi lapisan service/repository publik memakai `select` eksplisit tanpa `phone` dan `cv_*` (dan BE-3 menguji).
6. **Periode sebagai `date` tanggal 1**, bukan string, bukan `date_precision` (Q34). `end_date` null = Present; `period` dan `isCurrent` diturunkan, jadi tidak bisa basi. Pendidikan tampil tahun saja karena `kind`, bukan karena kolom tambahan (Q47). CHECK tanggal-1 mencegah data bulan ambigu.
7. **`journey` tanpa `show_in_site`/`cv_sort_order`.** Tidak ada entri karier khusus-CV, dan urutan CV = tanggal mulai terbaru. Menambah kolom "kalau-kalau" melanggar aturan kesederhanaan.
8. **Artikel: JSONB + `published_at` + CHECK.** Blok disimpan apa adanya (Q33) sehingga seed tanpa transform; DB hanya menjaga "array", bentuk blok di Zod. `published_at` tidak pernah dikosongkan setelah terisi (tanggal terbit tetap walau artikel dinonaktifkan lalu diaktifkan lagi). Slug tidak memakai `published_at` (Q35: slug terkunci hanya selama `is_active`). CHECK memastikan artikel aktif selalu punya tanggal.
9. **Kategori blog dengan FK `RESTRICT`.** Menjaga aturan "kategori terpakai tak bisa dihapus" di level data, tidak hanya di service.
10. **Auth minimal.** `users` (satu baris, `role` enum satu nilai) dan `refresh_tokens` (hash, `revoked_at`, `ON DELETE CASCADE`). Token disimpan SHA-256; token mentah tidak pernah ada di DB. Tidak ada tabel untuk register, reset password, role, atau audit log.
11. **Id Int auto-increment untuk konten, uuid untuk auth.** Mock memakai id string ("p1") hanya sebagai key React; service mengubahnya menjadi string. Id urut tidak sensitif untuk konten publik; token/user memakai uuid.
12. **Enum Postgres untuk nilai tetap** (tipe proyek, tone, ukuran, jenis journey, bagian/grup CV): sesuai keputusan "tipe proyek = enum tetap" dan menjaga integritas di tingkat DB.

## 9. Kontrak data CV

Status: **final.** Q46 (opsi A), Q47, Q48, Q49 dipetakan ke kolom; PM-2 (Q55) menyetujui data CV. Kontrak ini diimplementasikan oleh `assembleCvData` di `src/services/cv.service.js` (`buildCvData` membaca DB lewat `cv.repository.js`), dirender oleh `templates/cv/render.js`, dan dilayani `GET /api/cv` (`docs/api.md` bagian 10). Bagian 4 dan seterusnya di bawah adalah catatan pemetaan PDF lama ke kolom; angka periode, lokasi, dan judul di dalamnya sudah disesuaikan ke kondisi akhir (bagian 13).

### 1. Prinsip

- Tidak ada tabel CV terpisah. Semua data CV berasal dari `journey`, `projects`, `tech_stack`, dan pengaturan situs (`site_settings`), ditambah kolom `show_in_cv` dan kolom khusus CV (Q21, Q22, Q26, Q42).
- Kontrak ini mendefinisikan **objek keluaran** `CvData` yang dikonsumsi template (BE-10a) dan disusun oleh BE-9. Bentuk objek **tidak bergantung** pada cara penyimpanan; hanya kolom sumbernya yang bergantung pada Q46.
- Nama kolom mengikuti skema DB-1 (bagian 3).
- Entri masuk CV bila `is_active = true` **dan** `show_in_cv = true` (A13).
- Nomor telepon ditulis sebagai `<phone>` di dokumen ini. Nilainya hanya ada di pengaturan situs (`phone`).

### 2. Objek `CvData`

Urutan properti = urutan section di PDF.

```
CvData {
  variant: "public" | "full",

  header: {
    fullName: string,            // wajib; template mengubah ke huruf kapital
    location: string,            // wajib (cv_location)
    phone?: string,              // HANYA ada bila variant = "full"; pada "public" kunci tidak ada
    email: string,               // wajib
    github?: { label: string, url: string }  // label = url tanpa "https://" dan slash akhir, mis. "github.com/muhamadijlal"
      // opsional; section header dilewati bila kosong
  },

  summary: string,               // wajib; paragraf polos tanpa penanda **tebal**

  education: [{                  // opsional; section dihilangkan bila kosong
    period: string,              // "YYYY – YYYY" atau "YYYY – Present" (tahun saja, Q47; en dash)
    major: string,               // journey.title
    institution: string,         // journey.place
    gpa?: string,                // tampil rata kanan pada baris yang sama; kunci tidak ada bila kosong
    thesis?: string              // judul saja (tanpa awalan); template menambah "Thesis & Journal: "
  }],

  experience: [{                 // wajib minimal 1 entri
    title: string,
    organization: string,        // journey.place
    location: string,            // tampil setelah " | "; "" bila location null
    period: string,              // "MM/YYYY – MM/YYYY" atau "MM/YYYY – Present"
    bullets: string[]            // 0..n (cv_details, entri kosong dibuang)
  }],

  projectExperience: [{ title: string, description: string }],   // cv_section = JMTO; description bisa ""
  personalProjects:  [{ title: string, description: string }],   // cv_section = PERSONAL
  earlierProjects?:  { items: string[] },                        // cv_section = EARLIER; kunci tidak ada bila kosong

  certifications: [{             // bentuk sama dengan experience
    title, organization, location, period, bullets: string[]
  }],

  skills: [{                     // grup tanpa baris dibuang
    label: string,               // "Backend" | "Frontend" | "Database" | "Tools"
    rows: [{ label?: string, text: string }]   // label hanya bila cv_row_label terisi
  }],

  languages: string[]            // daftar nama saja, tanpa tingkat kemahiran (Q27)
}
```

Catatan bentuk aktual (dari `assembleCvData`): `education`, `projectExperience`, `personalProjects`, `certifications`, `skills`, dan `languages` selalu ada sebagai array (bisa kosong; template menghilangkan section kosong). `header.github` hanya dibuat bila URL tautan `github` valid dan berprotokol `https:`. `earlierProjects.items[i]` berbentuk `"<cv_title>: <cv_description>"`, atau `"<cv_title>"` bila deskripsi kosong; `subtitle` tidak pernah diisi (subjudul "Earlier projects (Laravel, MySQL, Bootstrap):" adalah default template). `title` proyek = `cv_title`, jatuh ke `title` bila kosong.

Aturan:

- **Urutan section tetap** (dikunci template): header, About Me, Education, Experience, Project Experience, Personal Project (+ Earlier projects), Training & Certification, Skill, Languages. Section kosong **dihilangkan beserta judulnya**.
- **Field wajib** (BE-9 melempar error jelas bila kosong): `fullName`, `location`, `email`, `summary`, minimal satu `experience`. Selain itu opsional.
- **Format tanggal:** Experience dan Certification memakai bulan; **Education memakai tahun saja, `YYYY – YYYY` (Q47)**. BE-9 memformat sebelum diserahkan ke template. `start_date` dan `end_date` bertipe tanggal presisi bulan (Q34). Hasil: `MM/YYYY – MM/YYYY`, atau `MM/YYYY – Present` bila `end_date` null. Pemisah di CV adalah **en dash dengan spasi** (U+2013), sama dengan PDF. Situs memakai em dash (U+2014) dan diformat di frontend; kedua formatter terpisah.
- **Urutan entri:** `experience` dan `certifications` dari `start_date` terbaru ke terlama (sama dengan PDF dan mock). `education` juga terbaru dulu. Proyek diurutkan per bagian (`cv_section`) menurut `cv_sort_order`; skill per grup menurut `cv_sort_order`; urutan grup tetap Backend, Frontend, Database, Tools.
- **Teks bebas** (`summary`, `description`, `bullets`) bersifat teks polos. Template meng-escape HTML; tidak ada markup di dalam data.
- Judul section ("About Me", "Education", dst.) adalah teks tetap di template. Judul "Project Experience (PT Jasamarga Tollroad Operator)" mencantumkan nama perusahaan; diperlakukan sebagai teks tetap di template (lihat Keputusan otomatis).

### 3. Varian publik vs lengkap

| Aspek | `public` | `full` |
|---|---|---|
| `header.phone` | kunci **tidak ada** (bukan `null`, bukan string kosong) | terisi dari `site_settings.phone` |
| Baris kontak | `location | email | github.com/<user>` | `location | <phone> | email | github.com/<user>` |
| Section lain | identik | identik |
| Akses | publik | hanya admin login (Q23, Q45) |
| Cache | boleh | `Cache-Control: no-store` |

Selain `header.phone`, tidak ada perbedaan data. Telepon juga tidak boleh muncul di metadata PDF varian publik (judul, subjek, kata kunci). BE-9 menguji bahwa objek `public` tidak memuat nilai telepon di properti mana pun.

### 4. Pemetaan PDF ke kolom

Legenda sumber: `J` = `journey`, `P` = `projects`, `T` = `tech_stack`, `S` = `site_settings`. Tanda **[Q46]** atau **[Q47]** berarti pemetaan kolom bergantung pada jawaban itu.

#### 4.1 Header

| Baris PDF | Properti | Sumber | Catatan |
|---|---|---|---|
| Nama (kapital) | `header.fullName` | S: nama lengkap (`SITE.FULL_NAME`, "Muhamad Haidar Ijlal") | Dipakai ulang dari situs. Kapital dari template. |
| Lokasi (kota, provinsi) | `header.location` | S: `cv_location` | Sengaja terpisah dari `LOCATION` situs ("Karawang, Indonesia") (Q24). Beda teks, lihat selisih. |
| Nomor telepon | `header.phone` | S: `phone` | Admin-only. Tidak ditulis di dokumen ini. |
| Email | `header.email` | S: `email` (`SITE.EMAIL`) | Dipakai ulang. |
| Tautan "GitHub" | `header.github.url` | S: social link dengan `id = "github"` | Dipakai ulang. Label = `url` tanpa skema `https://` dan slash akhir (Q56/K-1, mis. `github.com/muhamadijlal`); link tetap ke URL lengkap. LinkedIn ada di situs tetapi **tidak** di PDF; tidak dimasukkan ke kontrak. |

#### 4.2 About Me

| Baris PDF | Properti | Sumber | Catatan |
|---|---|---|---|
| Satu paragraf | `summary` | S: `cv_summary` | Teks terpisah dari `about.text` (Q24). Teks situs berisi penanda `**tebal**` dan kalimat orang pertama yang berbeda. Tidak ada penurunan otomatis. |

#### 4.3 Education (entri J dengan `kind = Education`)

| Baris PDF | Properti | Sumber | Catatan |
|---|---|---|---|
| "2018 – 2022" | `period` | J: `start_date`, `end_date` | Q47: tampil **tahun saja** (`YYYY – YYYY`). Kolom tetap tanggal: di DB 2018-01-01 dan 2022-12-01 (Q54); bulan tidak tampil. |
| "Informatic Engineering" | `major` | J: `title` | Q48: satu teks "Informatics Engineering". `title` hanya jurusan; judul situs disusun `title + " · GPA " + gpa`. |
| "Buana Perjuangan Karawang University" | `institution` | J: `place` | Q48: satu teks "Universitas Buana Perjuangan Karawang" untuk situs dan CV. |
| "GPA 3.70" | `gpa` | J: `gpa` (Q42) | Disimpan sebagai teks "3.70". |
| "Thesis & Journal: Nutritional Identification ... Malang Apples)." | `thesis` | J: `thesis` (Q42) | Kondisi akhir (PM-2 butir b): DB menyimpan **judul saja** (awalan "Thesis & Journal:" dibuang saat seed; titik akhir dipertahankan); template menambah awalan. |

Tidak ada `cv_details` untuk pendidikan (tidak ada bullet).

#### 4.4 Experience (entri J dengan `kind = Work`)

Sumbernya satu: J. Baris judul = `title`, baris kedua = `place | location`, kanan = periode, lalu bullet dari `cv_details`.

| Entri PDF | J (id mock) | `title` | `place` | `location` (Q42) | Periode | Bullet (`cv_details`) |
|---|---|---|---|---|---|---|
| IT Consultant / Fullstack Web Developer | j1 | sama dengan situs | "PT Jasamarga Tollroad Operator (JMTO)" (sama) | "Indonesia" | 04/2024 – Present | 6 |
| Fullstack Web Developer | j2 | sama | "Galuh Citarum" (sama) | "Indonesia" | 03/2023 – 04/2024 | 5 |
| Junior Web Developer | j4 | sama | "Universitas Buana Perjuangan Karawang" (sama) | "Karawang, West Java" | 10/2020 – 10/2021 | 3 |

Periode situs dan CV identik dalam angka. Hanya pemisahnya berbeda (em dash di situs, en dash di CV). `isCurrent` situs diturunkan dari `end_date = null`. Semua entri ini sudah punya baris J dan tidak ada selisih struktural.

#### 4.5 Project Experience, Personal Project, Earlier projects (Q46 opsi A)

Kolom CV pada `projects`: `show_in_cv`, `cv_section` (JMTO / PERSONAL / EARLIER), `cv_title`, `cv_description`, `cv_sort_order`; baris khusus-CV memakai `show_in_site = false`. Deskripsi CV adalah paragraf sendiri yang menggabungkan ringkasan dan teknologi; **tidak sama** dengan `summary` + `stack[]` situs, sehingga tidak diturunkan.

Project Experience (JMTO), 7 butir:

| # | Butir PDF | Proyek situs | Status |
|---|---|---|---|
| 1 | RAMS – Rest Area Monitoring System | p2 `rams` | Ada baris. Judul situs: "RAMS — Rest Area Monitoring". |
| 2 | TravoyHub & Travoy Rest | p1 `travoyhub-travoy-rest` | Ada baris. Judul sama. |
| 3 | Travoy Park (Core Parking Web) & TMII Dashboard | p7 + p8 | **Gabungan** dua proyek situs menjadi satu butir. |
| 4 | Bridge MR (Mobile Reader) | p4 `bridge-mr` | Ada baris. Judul sama. |
| 5 | Gate-to-Data-Center Sync Server (SMT Parkir Sync & Lattol SMT Realtime) | p3 `gate-sync-server` | Ada baris. Judul situs lebih pendek ("Gate-to-Data-Center Sync"); nama SMT hanya ada di CV. |
| 6 | Face Recognition Dashboard (Dishub), Monitoring Apps, and Kartu Dinas | p9 + p10 + p6 | **Gabungan** tiga proyek situs. p6 sekaligus proyek featured. |
| 7 | Sentiment Dashboard | p11 `sentiment-dashboard` | Ada baris. |

Personal Project, 4 butir:

| # | Butir PDF | Proyek situs | Status |
|---|---|---|---|
| 1 | Tudos | p5 `tudos` | Ada baris. |
| 2 | libsui | p12 `libsui` | Ada baris. |
| 3 | GetContact CLI | tidak ada | **Tanpa baris.** |
| 4 | Others (Node.js roadmap, Docker + React, WebSocket demo, NFC reader) | tidak ada | **Tanpa baris.** Butir kumpulan, bukan satu proyek. |

Earlier projects (Laravel, MySQL, Bootstrap), 5 butir PDF (6 proyek):

| # | Butir PDF | Status |
|---|---|---|
| 1 | Dokumentasi arsip Universitas Buana Perjuangan Karawang | **Tanpa baris.** Hanya nama, tanpa deskripsi. |
| 2 | Data Vaksin Universitas Buana Perjuangan Karawang | **Tanpa baris.** |
| 3 | Report MABA App | **Tanpa baris.** |
| 4 | Pusat Dokumen Fakultas Keguruan dan Ilmu Pendidikan UBP Karawang | **Tanpa baris.** |
| 5 | "Laundry App Point of Sale; Kanemochi Point of Sale." | **Tanpa baris**, dan **satu butir memuat dua proyek**. |

Subjudul "Earlier projects (Laravel, MySQL, Bootstrap):" adalah teks tetap di template (keputusan otomatis DB-1; tidak ada kolom).

**Pemetaan final (Q46 opsi A):**

| Butir CV | Penyimpanan di `projects` |
|---|---|
| Butir 1:1 dengan proyek situs (RAMS, TravoyHub, Bridge MR, Gate sync, Sentiment, Tudos, libsui) | Baris proyek yang sama: `show_in_cv = true` + `cv_section`, `cv_title` (judul versi CV), `cv_description`, `cv_sort_order`. |
| Butir gabungan (p7+p8; p9+p10+p6) | Satu baris **khusus-CV** baru: `show_in_site = false`, `show_in_cv = true`. Proyek asal (p7, p8, p9, p10, p6) mendapat `show_in_cv = false`; p6 tetap `show_in_site` dan featured. |
| GetContact CLI, "Others", 5 butir Earlier projects | Baris khusus-CV (`show_in_site = false`); Earlier: `cv_section = EARLIER`, `cv_description` boleh kosong. |
| p13, p14 | `show_in_cv = false`. |

Total baris CV-only: 2 gabungan + GetContact + Others + 5 Earlier = 9. Judul baris khusus-CV disimpan di `title` dan `cv_title`.

Proyek situs yang **tidak ada di CV**: p13 `nodejs-starter-pack` dan p14 `portfolio` (`show_in_cv = false`).

Kolom situs yang tidak dipakai CV: `slug`, `category`, `type`, `year`, `tone`, `size`, `isFeatured`, `summary`, `stack[]`, dan seluruh detail proyek.

Urutan CV (p2, p1, p7+p8, p4, p3, p9+p10+p6, p11 | p5, p12, ...) berbeda dari urutan layout situs (p1 sampai p6 berpasangan sm/lg). Diperlukan urutan khusus CV (Q46).

#### 4.6 Training & Certification (entri J dengan `kind = Certification`)

| Baris PDF | Properti | Sumber J | Catatan |
|---|---|---|---|
| "Junior Web Developer Training and Certification" | `title` | `title` | Kondisi akhir (PM-2): judul ini dipakai situs dan CV (mock lama: "... Certification"). |
| "BPPTIK Kominfo" | `organization` | `place` | PDF lama menulis "BPPTIK KOMINFO"; DB memakai "BPPTIK Kominfo" (PM-2). |
| "Bekasi" | `location` | `location` | PDF lama "Bekasi, West Java"; DB "Bekasi" agar situs ("BPPTIK Kominfo · Bekasi") identik dengan mock (Q52, Q54, PM-2). |
| 09/2021 – 10/2021 | `period` | `start_date`, `end_date` | Sama. |
| 2 bullet | `bullets` | `cv_details` | 1: "User interface implementation, ..." 2: "Soft skills: ...". |

#### 4.7 Skill (Q46 opsi A)

Kolom CV pada `tech_stack`: `show_in_cv`, `cv_group` (BACKEND/FRONTEND/DATABASE/TOOLS), `cv_row_label`, `cv_row_text`, `cv_sort_order`; baris khusus-CV memakai `show_in_site = false` dan `logo` null. Satu baris tabel = satu baris teks di CV. Struktur PDF:

| Grup / baris PDF | Item | Sudah ada di 15 `tech_stack` | Selisih |
|---|---|---|---|
| Backend | PHP, Laravel | ya | CV menulis "PHP (Laravel, CodeIgniter)" (hierarki), situs memakai dua baris terpisah. |
| Backend | CodeIgniter, Prisma, Sequelize, Java, REST API, WebSocket | **tidak** | Tanpa baris. |
| Backend | Node.js, Express, Python | ya | CV: "Node.js (Express, Prisma, Sequelize)" (hierarki). |
| Frontend | React.js, Vue.js, Vite, Tailwind CSS, shadcn/ui | ya | "React.js" di CV vs "React" di situs. |
| Frontend | JavaScript, Bootstrap, HTML5, CSS | **tidak** | Tanpa baris. |
| Database, baris "RDBMS" | PostgreSQL, MySQL | ya | "MySQL / MariaDB" digabung. |
| Database, baris "RDBMS" | MariaDB | **tidak** | Tanpa baris. |
| Database, baris "RDBMS" | label "RDBMS" | n/a | Label baris, bukan item. |
| Database, baris "Design" | kalimat bebas: Relational schema design, migrations & seeding (Eloquent, Prisma, Sequelize) | **tidak** | Kalimat, bukan teknologi. |
| Database, baris "Querying" | kalimat bebas: Complex SQL, query optimization, report & Excel export queries | **tidak** | Kalimat. |
| Database, baris "Integration" | kalimat bebas: Gate-to-data-center data synchronization, ... | **tidak** | Kalimat. |
| Tools | Git, GitLab CI, Docker | ya | Sama. |

Ke-15 item `tech_stack` (Laravel, PHP, Node.js, Express, React, Vue.js, Vite, Tailwind CSS, shadcn/ui, PostgreSQL, MySQL, Python, Docker, Git, GitLab CI) semuanya muncul di CV. Yang kurang adalah 11 item CV dan 3 baris kalimat.

Karena CV mengelompokkan dan menulis hierarki ("PHP (Laravel, ...)"), `skills[].rows[]` adalah **teks per baris** (`cv_row_label` + `cv_row_text`), bukan satu item per baris situs.

**Pemetaan final:** baris CV adalah baris `tech_stack` khusus-CV (`show_in_site = false`, `logo` null) yang `cv_row_text`-nya memuat teks baris, mis. Backend: "PHP (Laravel, CodeIgniter), Node.js (Express, Prisma, Sequelize), Python, Java, REST API, WebSocket" (jumlah dan pemecahan baris mengikuti PDF dan ditentukan saat transkripsi DB-3b). Ke-15 baris situs memakai `show_in_cv = false` kecuali pemilik memilih sebagai baris CV 1:1 (mis. Tools: satu baris "Git, GitLab CI, Docker"). Baris Database berlabel: `cv_group = DATABASE` dengan `cv_row_label` "RDBMS", "Design", "Querying", "Integration". BE-9 merakit `skills` dengan mengelompokkan per `cv_group`, urut `cv_sort_order`, `rows = [{ label: cv_row_label, text: cv_row_text }]`.

#### 4.8 Languages

| Baris PDF | Properti | Sumber |
|---|---|---|
| "Indonesian, English" | `languages` = `["Indonesian", "English"]` | S: `cv_languages` (Q27). Template menggabungkan dengan ", ". |

### 5. Daftar selisih (catatan historis DB-0; semua sudah diputuskan: Q46 opsi A, Q47, Q48, Q49, PM-2; kondisi akhir ada di bagian 4 dan 13)

**A. Data CV tanpa baris di tabel situs**

1. Skill: CodeIgniter, Prisma, Sequelize, Java, REST API, WebSocket, JavaScript, Bootstrap, HTML5, CSS, MariaDB (11 item). Ditambah label "RDBMS" dan tiga baris kalimat Database (Design, Querying, Integration).
2. Butir proyek: GetContact CLI; "Others"; dan Earlier projects (5 butir, mencakup 6 proyek).
3. Subjudul "Earlier projects (Laravel, MySQL, Bootstrap):" dan judul section "Project Experience (PT Jasamarga Tollroad Operator)".

**B. Butir CV yang menggabungkan beberapa baris situs**

4. "Travoy Park & TMII Dashboard" = p7 + p8.
5. "Face Recognition Dashboard, Monitoring Apps, and Kartu Dinas" = p9 + p10 + p6.
6. Earlier projects butir terakhir "Laundry App Point of Sale; Kanemochi Point of Sale" memuat dua proyek.
7. Skill hierarkis ("PHP (Laravel, CodeIgniter)", "MySQL / MariaDB") menggabungkan beberapa item `tech_stack`.

**C. Baris situs yang tidak ada di CV**

8. p13 `nodejs-starter-pack` dan p14 `portfolio`.
9. LinkedIn (social link situs) tidak ada di header CV.

**D. Beda teks situs vs CV untuk entri yang sama** (kolom "CV" = isi PDF lama; teks yang dipakai sekarang ditetapkan Q48 dan PM-2, lihat bagian 13)

| Entri | Situs | CV |
|---|---|---|
| Sertifikasi (j3) judul | "Junior Web Developer Certification" | "Junior Web Developer Training and Certification" |
| Sertifikasi (j3) tempat | "BPPTIK Kominfo · Bekasi" | "BPPTIK KOMINFO" + lokasi "Bekasi, West Java" |
| Pendidikan (j5) judul | "Informatics Engineering · GPA 3.70" | "Informatic Engineering" + GPA terpisah (ejaan "Informatic") |
| Pendidikan (j5) institusi | "Universitas Buana Perjuangan Karawang" | "Buana Perjuangan Karawang University" |
| Pendidikan (j5) periode | "2018 — 2022" | "2018 – 2022" (tanpa bulan) |
| Lokasi pribadi | "Karawang, Indonesia" | "Karawang, West Java" (Q56) |
| Ringkasan | `about.text` (orang pertama, penanda `**`) | paragraf profesional berbeda |
| Gate sync (p3) judul | "Gate-to-Data-Center Sync" | "Gate-to-Data-Center Sync Server (SMT Parkir Sync & Lattol SMT Realtime)" |
| RAMS (p2) judul | "RAMS — Rest Area Monitoring" | "RAMS – Rest Area Monitoring System" |
| Deskripsi proyek | `summary` pendek + `stack[]` terpisah | paragraf panjang dengan teknologi di dalamnya |
| Skill React | "React" | "React.js" |
| Pemisah periode | em dash "—" | en dash "–" |
| Lokasi pengalaman (j1, j2, j4) | hanya di `place` (tidak ada lokasi) | "Indonesia" atau "Karawang, West Java" ke kolom `location` |

**E. Selisih urutan dan format**

10. Urutan CV proyek berbeda dari layout situs: perlu urutan CV terpisah.
11. PDF memakai pemisah judul proyek tidak seragam: JMTO "Judul." (titik), Personal "Judul –" (strip). Diserahkan ke template (UX-4).
12. PDF menulis periode pendidikan sebagai tahun saja ("2018 – 2022") sedangkan Q34 mewajibkan format bulan di semua entri. Lihat Q47.

### 6. Status keputusan

| Bagian kontrak | Keputusan | Hasil |
|---|---|---|
| `projectExperience`, `personalProjects`, `earlierProjects` | Q46 opsi A | Kolom CV di `projects`; baris khusus-CV; 9 baris CV-only (4.5). |
| `skills` | Q46 opsi A | Kolom CV di `tech_stack`; baris khusus-CV (4.7). |
| Filter endpoint publik | Q46 | `show_in_site = true` wajib di semua query publik `projects`/`tech_stack`. |
| `education[].period` | Q47 | Tahun saja, `YYYY – YYYY`; bulan di kolom tidak tampil. |
| Teks situs vs CV (tabel D) | Q48, PM-2 | Satu versi: "Informatics Engineering", "Universitas Buana Perjuangan Karawang"; judul sertifikasi mengikuti PDF lama. `cv_location` di DB = "Karawang, West Java" (diputuskan Q56). |
| Data pribadi CV publik | Q49 | Email, kota/provinsi (`cv_location`), GitHub seperti PDF lama; telepon hanya varian admin. |

Seluruh bagian kontrak stabil dan diimplementasikan.

### 7. Keputusan otomatis (DB-0)

Sudah disalin ke `portfolio-v2/docs/plan/` bagian 9. Ringkas (yang sudah diganti diberi tanda): kontrak = objek `CvData` bebas penyimpanan; `header.phone` tidak ada sebagai kunci pada varian publik; BE-9 memformat tanggal (en dash); section kosong dihilangkan; judul section teks tetap di template; section CV ditentukan dari `kind`; `place` = organisasi, `location` = kota/negara; `gpa` teks; LinkedIn tidak masuk header CV; skill = teks per baris. Diganti: "bentuk objek tidak bergantung penyimpanan, kolom sumber bergantung Q46" (Q46 sudah opsi A, bagian 4.5/4.7); "awalan thesis ikut tersimpan atau dibuat template" (diganti PM-2 butir b: judul saja, template menambah awalan).

Keputusan DB-1: bagian 10 di bawah.

## 10. Keputusan otomatis (DB-1)

Sudah dicatat di bagian "Keputusan otomatis" `portfolio-v2/docs/plan/`. Penomoran asli dipertahankan; butir yang sudah diganti diberi tanda **[diganti]**.

1. Sepuluh tabel; `site_settings` singleton (`CHECK id = 1`); `about_text` dan `hero_bio` kolom di `site_settings`, bukan tabel sendiri.
2. Detail proyek (B) digabung ke `projects`, bukan tabel `project_details`.
3. Id Int auto-increment untuk konten (dikirim sebagai string oleh service); uuid untuk `users` dan `refresh_tokens`.
4. `projects.slug`, `category`, `type`, `year`, `summary` nullable; kelengkapan baris situs dijaga CHECK. `tone` default `slate`, `size` default `sm`.
5. `sort_order` dan `cv_sort_order` tidak unik; reorder situs hanya baris `show_in_site`, reorder CV hanya baris `show_in_cv`.
6. `journey` tanpa `show_in_site` dan `cv_sort_order`; urutan CV = `start_date` terbaru; tanggal selalu tanggal 1 (CHECK).
7. `principles.id` ("01") tidak disimpan; diturunkan dari urutan aktif.
8. Social links tabel terpisah (`key` unik); baris `email` tetap `mailto:` agar bentuk `SOCIALS` sama; email CV tetap dari `site_settings.email`.
9. Kategori blog tanpa `sort_order` (urut nama); FK `ON DELETE RESTRICT`.
10. `Tone` satu enum dipakai proyek dan blog; blog dibatasi ke 6 nilai oleh Zod.
11. Kolom gambar `projects.image`, `projects.gallery[]`, `blog_posts.cover_image`, `site_settings.portrait*` menyimpan URL upload; tidak ada tabel media.
12. `readingMinutes` default 1; `published_at` tidak pernah dikosongkan setelah terisi.
13. Slug proyek dan blog terkunci hanya selama `is_active = true` (Q35 dijawab pemilik); tanpa kolom penanda "pernah aktif". Dijaga service (`docs/api.md` bagian 5), bukan DB.
14. Subjudul "Earlier projects (Laravel, MySQL, Bootstrap):" = teks tetap di template.
15. Label tipe proyek dan opsi "All" = konstanta service, bukan data.
16. CHECK dan singleton ditulis sebagai SQL manual di migration DB-2 (Prisma tidak mendukung); `prisma validate` dijalankan dengan URL placeholder tanpa koneksi.
17. Tanpa tabel audit, jadwal terbit, pesan kontak (BE-12 Could), atau media.

### Keputusan otomatis (DB-2)

Migration sudah diterapkan ke `portfolio_dev` (`db:migrate`, `db:status` = up to date).

18. Migration awal dibuat dengan `prisma migrate diff --from-empty --to-schema` (tanpa DB), folder `20261129000000_init`, plus `migration_lock.toml` (postgresql); CHECK dan singleton ditambahkan di akhir berkas yang sama dengan komentar penanda.
19. Prisma tidak punya migration down; rollback = `prisma/rollback/20261129000000_init.down.sql` (DROP semua tabel dan enum), dijalankan manual dan hanya di lokal.
20. Skrip npm `db:migrate` (`migrate dev`), `db:status`, `db:reset` dibungkus `scripts/assert-local-db.js` yang menolak bila host bukan localhost atau nama db bukan `portfolio_dev`. Tidak ada skrip `db push` dan tidak ada `migrate deploy` (produksi ditentukan nanti, dengan persetujuan).
21. `.env.example` memakai nama db `portfolio_dev`.
22. Kolom array (`text[]`) dibuat Prisma nullable dengan default array kosong; dibiarkan, service selalu mengisi.

Catatan: Prisma 7 memakai `generator client { provider = "prisma-client" }` dengan output `generated/prisma` (di-gitignore; dibuat oleh `npm run prisma:generate`).

## 11. Pertanyaan pemilik (status)

1. ~~Persetujuan ERD dan skema~~ **Dijawab (Q50):** disetujui 2026-11-29.
2. ~~Tempat sertifikasi di situs~~ **Dijawab (Q52):** sertifikasi menampilkan `place · location`.
3. **Terbuka (default Q54 dipakai):** bulan pendidikan 01/2018 dan 12/2022 (tidak tampil, hanya tersimpan); koreksi bila ingin bulan asli.
4. ~~Q35~~ **Dijawab:** slug terkunci hanya selama aktif.
5. **Tampilan email di `social_links`**: dibiarkan sebagai `mailto:` (bentuk lama). Tidak ada perubahan data pribadi yang tampil.
6. ~~Teks lokasi sertifikasi~~ **Dijawab (Q54, PM-2):** "Bekasi".
7. ~~`cv_location`~~ **Dijawab (Q56):** "Karawang, West Java".

## 12. Seed non-CV (DB-3a)

Perintah: `npm run db:seed` (dibungkus `scripts/assert-local-db.js`; hanya localhost/`portfolio_dev`). Berkas: `prisma/seed.js`, snapshot di `seed/data/` (salinan `portfolio-v2/src/data/*.js` dan `src/constants/site.js`, Q39).

**Hasil (portfolio_dev):** 1 user ADMIN, 1 `site_settings`, 3 `social_links`, 14 proyek (semua dengan detail; 1 draf), 15 `tech_stack`, 5 `journey`, 4 `principles`, 3 `blog_categories`, 4 `blog_posts` (37 blok, semua draf), 2 potret WebP di `uploads/`.

**Idempotensi:** seed hanya menambah baris yang belum ada (kunci alami: email, `id=1`, `social_links.key`, `projects.slug`, `blog_posts.slug`, `blog_categories.name`, `tech_stack.name`, `journey (kind,title,place,start_date)`, `principles.title`) dan tidak pernah menimpa. Edit admin dan kolom CV (DB-3c) aman dari seed ulang. Untuk data awal bersih: `npm run db:reset` lalu `npm run db:seed`.

**Pemetaan khusus seed:**
- Periode mock "MM/YYYY" menjadi tanggal 1 bulan itu; "Present" menjadi `end_date` null; pendidikan "2018 — 2022" menjadi 2018-01-01 dan 2022-12-01 (Q47, Q54).
- Pendidikan: judul mock dipecah menjadi `title` "Informatics Engineering" + `gpa` "3.70". Sertifikasi: `place` "BPPTIK Kominfo", `location` "Bekasi" (Q52, Q54).
- `journey.show_in_cv = true` untuk kelima entri. `projects.show_in_cv = false` untuk semua, `tech_stack.show_in_cv = false`: CHECK `chk_projects_*` mewajibkan `cv_section` dan `cv_title` bila true, sedangkan kolom CV baru diisi DB-3c (bersama penetapan 7 proyek 1:1: p1, p2, p3, p4, p5, p11, p12).
- Kolom khusus-CV dibiarkan kosong (`phone`, `cv_*`, `cv_details`, `thesis`, `journey.location` selain sertifikasi); baris khusus-CV belum ada.
- Blog: semua publishedAt mock "[date]" dan judul TODO, jadi `is_active = false`, `published_at` null; tanggal ISO akan membuat tulisan aktif dengan `published_at` dari tanggal itu. `reading_minutes` memakai angka mock. Blok konten disalin apa adanya.
- Proyek `travoypark` (tahun "TODO cek") di-seed `is_active = false`.
- `hero_bio` diambil dari teks yang hardcoded di `HeroSection.jsx` (Q4).
- Potret: `portrait.jpg` dan `portrait-light.jpg` diproses sharp (rotate EXIF, WebP q82, tanpa metadata) menjadi `uploads/<uuid>.webp`; kolom menyimpan `/uploads/<uuid>.webp`. Gambar proyek/blog tidak ada di `public/images/projects|blog`, jadi `image` null (placeholder).
- Admin: `ADMIN_EMAIL`/`ADMIN_PASSWORD` dari `.env`, bcrypt (bcryptjs, cost 12). Seed menolak password lemah/placeholder dan email yang sama dengan email publik situs. Tidak ada kredensial di kode maupun log.

**Keputusan otomatis (DB-3a):**
1. bcryptjs (JS murni) untuk hash admin: paling sederhana, tanpa build native.
2. Seed insert-if-missing, bukan upsert-overwrite.
3. Prisma client dari `generated/prisma/client.ts` dengan `@prisma/adapter-pg` (Prisma 7), diimpor langsung oleh Node 24 (type stripping).
4. URL upload disimpan relatif `/uploads/<uuid>.webp`; BE menentukan basis URL saat serialisasi.
5. `.env` lokal diisi `admin@localhost.test` dan password acak; hanya ada di `.env` (di-gitignore).
6. `show_in_cv` proyek false sampai DB-3c karena CHECK (lihat atas).

## 13. Seed CV (DB-3c)

Perintah: `npm run db:seed:cv` (dibungkus `scripts/assert-local-db.js`; hanya localhost/`portfolio_dev`). Berkas: `prisma/seed-cv.js`, sumber `seed/cv-data.json` (di-gitignore karena memuat telepon; tidak pernah di-commit atau dicetak). Seed menolak berjalan bila `_meta.status` belum berawalan `DISETUJUI` (gerbang PM-2). Status berkas: **DISETUJUI (PM-2, Q55), 2026-11-29**.

**Hasil (portfolio_dev):** `site_settings` 1 baris (phone, `cv_summary`, `cv_location`, `cv_languages` [2]); `journey` 5 baris diperbarui (`cv_details` 16 butir total: 6/5/2/3/0, `location`, `gpa`, `thesis`, `show_in_cv`); `projects` 14 baris situs diperbarui (7 `show_in_cv=true`: p1, p2, p3, p4, p5, p11, p12; 7 lainnya false) + 9 baris khusus-CV dibuat (`show_in_site=false`, `slug` null) = 16 butir CV (JMTO 7, PERSONAL 4, EARLIER 5); `tech_stack` 7 baris khusus-CV dibuat (BACKEND 1, FRONTEND 1, DATABASE 4, TOOLS 1; `logo` null), 15 baris situs tetap `show_in_cv=false`. Tidak ada tabel baru. Total sekarang: 23 `projects`, 22 `tech_stack`.

**Idempotensi:** semuanya dalam satu transaksi. Baris DB-3a di-UPDATE (journey dicari lewat `kind + start_date`, proyek lewat `slug`); baris khusus-CV dicari lewat kunci alami (`show_in_site=false` + `title` / `name`) lalu di-update, atau dibuat bila belum ada. Dijalankan dua kali: kedua kali tanpa baris ganda (run 1: 9+7 dibuat; run 2: 0 dibuat). Seed ini menimpa kolom CV sesuai berkas; edit admin atas kolom CV hilang bila seed dijalankan ulang.

**Penyesuaian persetujuan PM-2 (berkas tidak diubah isinya selain `_meta`):**
- Lokasi sertifikasi di DB tetap "Bekasi" (seed DB-3a); nilai "Bekasi, West Java" di berkas tidak dipakai. `place` tetap "BPPTIK Kominfo".
- `thesis` disimpan judul saja (awalan "Thesis & Journal:" dibuang; titik akhir dipertahankan); template menambah awalan.
- Judul sertifikasi (situs dan CV) = "Junior Web Developer Training and Certification" (di DB `journey.title`).
- Pendidikan: `title` "Informatics Engineering", `location` null. `location` lain: "Indonesia" (JMTO, Galuh Citarum), "Karawang, West Java" (UBP).

**Keputusan otomatis (DB-3c):**
1. Satu transaksi Prisma: CHECK yang gagal membatalkan seluruh seed (tidak ada data setengah jadi).
2. Proyek `show_in_cv=false` hanya mematikan flag; kolom CV lain dibiarkan.
3. `cv_description` kosong disimpan null; baris khusus-CV `is_active=true`, `sort_order=0` (urutan situs tak relevan).
4. Berkas ditandai dengan `_meta.status`, `approved_at`, `approved_adjustments`; `seed/validate-cv-data.js` menerima status berawalan "DRAF" atau "DISETUJUI" (tanpa DB, dipakai sebelum seed).

## 14. Verifikasi DB-4

Perintah: `npm run verify:parity` (`scripts/verify-parity.js`; hanya baca, hanya `portfolio_dev`). Bagian 1 membandingkan keluaran service publik BE-3 (`project.service`, `blog.service`, `content.service`, repo asli ke DB) dengan mock `portfolio-v2/src/data/*` dan `constants/site.js`. Bagian 2 membandingkan kolom CV di DB dengan `seed/cv-data.json` yang disetujui. Urutan kunci objek diabaikan (JSONB). Skrip keluar dengan kode 1 bila ada selisih yang tidak terdaftar. Telepon tidak dicetak: hanya "cocok berkas" (boolean) dan pemeriksaan kebocoran (telepon dan kolom CV tidak ada di respons publik).

**Hasil (2026-11-29): LULUS, 459 pemeriksaan, 0 selisih tak terduga.**

Sama persis dengan mock: `projectTypes`; 13 proyek aktif (semua field daftar, urutan, filter featured); detail 13 proyek (role, overview, challenge, solution, highlights, links); `about`; tech stack 15 (nama, logo, urutan); principles 4; SITE (BRAND, FULL_NAME, ROLE, ROLES, LOCATION, EMAIL, SOCIALS) dan teks hero; judul, excerpt, kategori, tone, readingMinutes, dan 37 blok konten 4 tulisan blog (di tabel).

**Selisih diketahui/disengaja (situs vs mock):**

| Entitas | Selisih | Sebab |
|---|---|---|
| projects/blog/journey | `id` = id DB sebagai string ("1"), bukan "p1"/"b1"/"j1" | Keputusan BE-3 |
| projects | `travoypark` (p7) tidak ada di `/api/projects`; detailnya 404 | Draf: tahun "TODO cek", `is_active=false` |
| blog | `/api/blog` = `[]`; 4 tulisan `is_active=false`, `published_at` null | Mock `publishedAt "[date]"`, judul TODO; draf sampai pemilik mengisi |
| projects/projectDetails/blog | Properti tambahan `image`, `gallery`, `coverImage` | Q gambar (null/placeholder) |
| journey j3 | Judul "Junior Web Developer Training and Certification" (mock "... Certification") | Keputusan pemilik PM-2 (c) |
| journey j5 | Periode "2018 – 2022" (en dash; mock "2018 — 2022") | Q47 |
| site | `PORTRAIT`/`PORTRAIT_LIGHT` = `/uploads/<uuid>.webp` | Migrasi gambar |
| site | `CV_URL`, `MARQUEE` tidak ada di API | CV lewat endpoint; marquee tetap di kode |

Kategori blog: ketiganya ada di tabel; `/api/blog/categories` kosong sampai ada tulisan aktif (sengaja, agar kategori draf tidak bocor).

**CV vs `cv-data.json` yang disetujui: sama.**

| Bagian | Berkas | DB |
|---|---|---|
| journey `show_in_cv` | 5 entri, 16 bullet | 5 entri, 16 bullet (isi sama) |
| butir proyek CV | 16 (JMTO 7, PERSONAL 4, EARLIER 5) | 16 (sama per bagian; judul, deskripsi, urutan sama) |
| baris skill CV | 7 (BACKEND 1, FRONTEND 1, DATABASE 4, TOOLS 1) | 7 (sama; `logo` null, `show_in_site=false`) |
| `site_settings` | summary, location, languages [2], phone | sama (phone dicocokkan, tidak dicetak) |
| baris situs `show_in_cv=false` | 15 tech stack | 15 |
| CHECK `chk_*` | 16 | 16 tervalidasi |

Selisih CV yang disengaja (penyesuaian PM-2): lokasi sertifikasi "Bekasi" (berkas "Bekasi, West Java"); `place` "BPPTIK Kominfo" (berkas "BPPTIK KOMINFO"); `thesis` tanpa awalan "Thesis & Journal:".

Syarat penghapusan `src/data/*` dari sisi data (DB-4) terpenuhi; draf blog dan p7 tetap menunggu isi dari pemilik, bukan bagian parity.
