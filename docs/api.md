# API — konvensi

Dokumen ini hanya memuat konvensi umum. Kontrak per endpoint ditambahkan per task BE.

## Format respons

Sukses:

```json
{ "success": true, "data": { } }
```

Error (satu format untuk semua kegagalan):

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validasi gagal",
    "details": { "title": ["Wajib diisi"] }
  }
}
```

- `code` — kode mesin yang stabil; `message` — teks untuk manusia.
- `details` — opsional; untuk validasi berbentuk `{ [field]: string[] }` (path bersarang ditulis `blocks.0.text`).

| Status | `code` | Keterangan |
|---|---|---|
| 400 | `BAD_REQUEST`, `INVALID_JSON` | Permintaan/JSON rusak |
| 401 | `UNAUTHORIZED` | Belum login / token tidak valid |
| 403 | `FORBIDDEN`, `CSRF_REJECTED` | Tidak berhak / gagal cek CSRF |
| 404 | `NOT_FOUND` | Rute atau data tidak ada (juga konten `is_active = false` di endpoint publik) |
| 409 | `CONFLICT` | Mis. slug sudah dipakai |
| 413 | `PAYLOAD_TOO_LARGE` | Body melebihi `BODY_LIMIT` (default 100kb) |
| 422 | `VALIDATION_ERROR` | Gagal validasi Zod, dengan `details` per field |
| 429 | `RATE_LIMITED` | Terlalu banyak percobaan login/ganti password (lihat `docs/auth.md`) |
| 500 | `INTERNAL_ERROR` | Kesalahan server; pesan internal tidak dibocorkan |

## CORS

Hanya origin `FRONTEND_URL` dengan `credentials: true`. Frontend wajib memakai `credentials: 'include'`.

## CSRF (Q38)

Request yang mengubah data (selain GET/HEAD/OPTIONS) pada route admin/auth wajib:

1. Header `X-Requested-With: XMLHttpRequest`
2. `Origin` (atau `Referer`) sama dengan `FRONTEND_URL`

Bila tidak: 403 `CSRF_REJECTED`. Middleware: `src/middlewares/csrf.middleware.js` (dipasang di BE-2).

## Health

`GET /health` -> `{ "success": true, "data": { "status": "ok", "uptime": 12 } }`

## Endpoint publik (BE-3)

Semua `GET`, tanpa autentikasi, prefix `/api`. Sukses `{ "success": true, "data": ... }`. Hanya konten `is_active = true` (proyek dan tech stack juga `show_in_site = true`). Slug nonaktif, tak dikenal, atau berformat salah -> 404 `NOT_FOUND`. Nomor telepon dan semua kolom CV (`phone`, `cv_*`, `show_in_cv`, `cv_details`) tidak pernah ada di respons publik. `id` adalah id database sebagai string (mock memakai "p1"/"b1"/"j1"); hanya dipakai sebagai key. Properti tambahan di luar bentuk mock bersifat aditif.

| Method + path | `data` | Padanan service frontend |
|---|---|---|
| `GET /api/projects` | `Project[]` | `getProjects()` |
| `GET /api/projects?featured=true` | subset `isFeatured` | `getFeaturedProjects()` |
| `GET /api/projects/types` | `[{id, label}]` | `getProjectTypes()` |
| `GET /api/projects/:slug` | `{ project, next }` | `getProjectBySlug(slug)` (404 -> `null`) |
| `GET /api/blog` | `BlogPost[]` terbaru dulu | `getPosts()` |
| `GET /api/blog?limit=N` | N pertama (1-50) | `getLatestPosts(N)` |
| `GET /api/blog/categories` | `[{id, name, slug}]` | baru |
| `GET /api/blog/:slug?related=N` | `{ post, related }` | `getPostBySlug(slug, N)` (N 0-10, default 3; 404 -> `null`) |
| `GET /api/about` | `{ text }` | `getAbout()` |
| `GET /api/tech-stack` | `[{name, logo}]` | `getTechStack()` |
| `GET /api/journey` | lihat di bawah | `getJourney()` (disusun di frontend) |
| `GET /api/principles` | `[{id, title, body}]` | `getPrinciples()` |
| `GET /api/site-settings` | lihat di bawah | `getSiteSettings()` (baru) |

Query tak valid (`limit`, `related`, `featured`) -> 422 `VALIDATION_ERROR` dengan `details` per field.

### Proyek

`Project`: `{ id, slug, title, category, type, year, summary, stack[], isFeatured, tone, size, image }`. `image` = URL upload atau `null` (aditif; `null` -> placeholder `ImageFrame`). Urut `sort_order`.

Detail: `project` = `Project` + `{ role, overview, challenge, solution, highlights[], links[{label, href}], gallery[] }` (`links` bisa `[]`; kolom teks bisa `null` bila belum diisi). `next` = `Project` aktif+tampil-di-situs berikutnya menurut `sort_order`, berputar ke yang pertama (proyek nonaktif/khusus-CV dilewati; bila hanya satu proyek, `next` = dirinya sendiri). `type` ∈ webapp | dashboard | integration | personal; `tone` ∈ crimson | cobalt | sage | coral | sand | slate | mono; `size` ∈ sm | lg.

### Blog

`BlogPost`: `{ id, slug, title, excerpt, category (nama), publishedAt (ISO 8601), readingMinutes, tone, coverImage }` (`coverImage` aditif, nullable). Urut `published_at` terbaru dulu (di mock: urutan array). `post` = `BlogPost` + `content`: array blok dikirim apa adanya dengan nama tipe mock: `p {text}`, `h2 {text}`, `h3 {text}`, `list {items[]}`, `code {lang, code}`, `quote {text}`, `image {src, alt, caption}`. Isi `code` adalah teks; frontend tidak boleh merendernya sebagai HTML. `related` = tulisan aktif lain (bukan slug ini), terbaru dulu. `/api/blog/categories` hanya memuat kategori yang punya tulisan aktif.

### Journey

`[{ id, kind, title, place, location, gpa, startDate, endDate }]`, urut `sort_order`. `startDate`/`endDate` = `"YYYY-MM-DD"` (selalu tanggal 1); `endDate: null` = Present. `location`/`gpa` bisa `null`. `period` dan `isCurrent` disusun frontend (Q7):

- `isCurrent = endDate === null`.
- Work dan Certification: `"MM/YYYY — MM/YYYY"` atau `"MM/YYYY — Present"` (em dash).
- Education (Q47): tahun saja dengan en dash: `"YYYY – YYYY"` / `"YYYY – Present"` (mock memakai em dash; pengecualian disetujui).
- `title` per kind (Q52): Education dengan `gpa` -> `title + " · GPA " + gpa` ("Informatics Engineering · GPA 3.70"); lainnya `title` apa adanya.
- `place` per kind (Q52): Certification -> `place + " · " + location` bila `location` ada ("BPPTIK Kominfo · Bekasi"); Work dan Education -> `place` saja.

### Principles

`id` = urutan 1-based berpadding dua digit ("01", "02", ...) di antara baris aktif, bukan kolom DB.

### Site settings

`{ BRAND, FULL_NAME, ROLE, ROLES[], LOCATION, EMAIL, PORTRAIT, PORTRAIT_LIGHT, SOCIALS: [{id, label, href}], heroBio }`. `PORTRAIT`/`PORTRAIT_LIGHT` = URL upload atau `null`. `SOCIALS` urut `sort_order`, hanya yang aktif. Tidak memuat `phone`, `cv_*`, maupun teks about (pakai `/api/about`).

### Catatan implementasi

Lapisan: `routes/public.routes.js` -> `controllers/public.controller.js` -> `services/{project,blog,content}.service.js` -> `repositories/*.repository.js` (Prisma `select` eksplisit; service memetakan lagi lewat whitelist). Tes: `tests/public.test.js` (HTTP, fixture dari `seed/data`) dan `tests/public.db.test.js` (DB lokal; seed hanya dibaca, data tes di transaksi yang di-rollback).
