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

## Admin: upload gambar (BE-6)

`POST /api/admin/uploads` (admin; cookie + header CSRF seperti `docs/auth.md`). `multipart/form-data`, tepat satu berkas pada field `file`, tanpa field lain.

- Sukses 201: `{ success: true, data: { url: "/uploads/<uuid>.webp" } }`. Simpan `url` apa adanya (path relatif server API) di `image`, `gallery[]`, `coverImage`, blok `image.src`, `PORTRAIT`.
- Tipe ditentukan dari isi berkas (magic bytes), bukan nama/MIME klien. Diterima: JPG, PNG, WebP. Hasil selalu WebP baru tanpa EXIF, sisi terpanjang maks 2560 px, nama UUID.
- Gagal: 413 `PAYLOAD_TOO_LARGE` (> 5 MB); 415 `UNSUPPORTED_MEDIA_TYPE` (mis. GIF/PDF); 422 `VALIDATION_ERROR` dengan `details.file` (bukan gambar valid/rusak/piksel berlebihan, tanpa berkas, field salah, lebih dari satu berkas); 401/403 auth/CSRF.
- Limit ini terpisah dari `BODY_LIMIT` (JSON).

`GET /uploads/<uuid>.webp` (publik, statis): `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy: cross-origin`, cache 30 hari immutable. Tanpa listing direktori; nama lain -> 404. Frontend memuat dengan `API_ORIGIN + url`.

## Admin: pengaturan CV (BE-8)

`GET /api/admin/cv-settings` dan `PATCH /api/admin/cv-settings` (admin). `Cache-Control: no-store`.

Data (GET dan hasil PATCH): `{ cvSummary: string|null, cvLocation: string|null, cvLanguages: string[], phone: string|null }`. Kolom yang belum diisi: `null` / `[]`. `phone` hanya ada di endpoint ini; tidak pernah di respons publik.

PATCH `.strict()`, parsial (minimal satu field; field tak dikenal -> 422 per field):

| Field | Aturan |
|---|---|
| `cvSummary` | string trim 1-1200, satu paragraf (tanpa newline/karakter kontrol), atau `null` untuk mengosongkan |
| `cvLocation` | string trim 1-120 atau `null` |
| `cvLanguages` | array maks 10 item, tiap item trim 1-40, tanpa duplikat (tak peka huruf besar/kecil); urutan dipertahankan; `[]` mengosongkan |
| `phone` | trim, 7-20 karakter, hanya angka/spasi/`+`/`-`/`.`/tanda kurung, minimal 7 digit, atau `null` |

Error: 401/403, 404 (baris `site_settings` tidak ada), 422 `details.<field>` (untuk item array: `cvLanguages.0`; PATCH kosong: `_`).

## Admin: CRUD konten situs (BE-4, BE-4b, BE-4c)

Semua route di bawah `/api/admin` memakai `adminGuard` (login admin + CSRF, lihat `docs/auth.md`): tanpa login 401, tanpa header CSRF 403. Sukses `{ success: true, data }`; buat -> **201**, lainnya 200; hapus -> 200 `data: null`. Validasi Zod `.strict()` di server adalah sumber kebenaran: field tak dikenal -> 422 `details.<field> = ["Field tidak dikenal"]`; teks di-trim, diberi batas panjang, dan karakter kontrol (termasuk NUL) ditolak. Gagal validasi -> 422 `details` per field (path bersarang `links.0.href`, `content.3.alt`, `roles.1`); error tingkat objek di key `_`. Id path param bukan bilangan bulat positif / tidak ada -> 404. Body maks `BODY_LIMIT` (default 100kb) -> 413.

Batas, allowlist, dan enum (satu sumber dengan schema) diekspos: **`GET /api/admin/meta`** -> `{ limits, codeLanguages: [{value,label}], techLogos: [kunci], enums: { projectTypes, tones, sizes, journeyKinds, cvSections, cvGroups, socialKeys } }`. Frontend memakainya untuk hitung karakter, `<select>` bahasa kode, dan pemilih logo.

### Aturan umum

- **Daftar** (`GET`) tanpa paginasi, urut `sort_order` (kategori: nama; tulisan: terbaru dulu). Baris draf dan baris khusus-CV ikut tampil di admin.
- **`PUT /:id` = penggantian penuh.** Kirim seluruh isi form; field opsional yang tidak dikirim kembali ke `null`/`[]`/default. `isActive` wajib dikirim pada PUT; pada POST default `false` (draf; tautan sosial default `true`). `id`, `sortOrder`, `cvSortOrder`, `createdAt`, `readingMinutes`, `publishedAt` bukan input (ditolak). Baris baru diletakkan di urutan terakhir; urut-ulang dan toggle massal = BE-5.
- Teks opsional: `""` atau `null` -> `null`.
- **Slug**: `^[a-z0-9]+(-[a-z0-9]+)*$`. Terkunci **selama status tersimpan `is_active = true`**: mengubah slug (proyek/tulisan) -> 422 `details.slug`; boleh lagi setelah dinonaktifkan (Q15, Q35). Slug sudah dipakai -> 409 `CONFLICT` dengan `details.slug`.
- **Gambar** (`image`, `coverImage`, `portrait*`, `image.src`) hanya `/uploads/<uuid>.webp` (hasil `POST /api/admin/uploads`); URL lain -> 422. Ada tidaknya berkas tidak diperiksa.
- **Tautan** (`links[].href`): `http(s)://` tanpa username/password.
- Respons memakai `id` bilangan bulat (berbeda dari API publik yang memakai string), `camelCase`, waktu ISO 8601.

### Proyek `/api/admin/projects`

`GET /`, `POST /`, `GET /:id`, `PUT /:id`, `DELETE /:id`.

Body (batas lihat `meta.limits.project`): `title` (wajib), `slug`, `category`, `type` (`webapp|dashboard|integration|personal`), `year` (teks), `summary`, `stack[]` (maks 15 teks), `tone` (default `slate`), `size` (`sm|lg`, default `sm`), `role`, `overview`, `challenge`, `solution`, `highlights[]` (maks 10), `links[{label, href}]` (maks 10), `image`, `isActive`, `isFeatured` (default false), `showInSite` (default true), `showInCv` (default false), `cvSection` (`JMTO|PERSONAL|EARLIER`), `cvTitle`, `cvDescription`.

Aturan lintas-field (422 pada field terkait): `showInSite || showInCv`; bila `showInSite` -> `slug`, `category`, `type`, `year`, `summary` wajib; bila `showInCv` -> `cvSection`, `cvTitle` wajib; `isFeatured` hanya bila `showInSite`. **Baris CV-saja** (Q46): `showInSite: false, showInCv: true` dengan `title`, `cvSection`, `cvTitle` (+ `cvDescription`); tidak tampil di endpoint publik. Respons: semua kolom di atas + `id`, `sortOrder`, `cvSortOrder`, `createdAt`, `updatedAt`.

### Tech stack `/api/admin/tech-stack`

CRUD seperti di atas. Body: `name` (wajib), `logo` (salah satu kunci `meta.techLogos`, atau `null`), `isActive`, `showInSite` (default true), `showInCv` (default false), `cvGroup` (`BACKEND|FRONTEND|DATABASE|TOOLS`), `cvRowLabel`, `cvRowText`. Aturan: `showInSite || showInCv`; `showInSite` -> `logo` wajib; `showInCv` -> `cvGroup` dan `cvRowText` wajib. Baris CV-saja boleh `logo: null`.

### Journey `/api/admin/journey`

CRUD. Body: `kind` (`Work|Certification|Education`), `title`, `place`, `location`, `startDate`, `endDate`, `gpa` (teks), `thesis`, `cvDetails[]` (maks 8 poin), `isActive`, `showInCv`. **Periode**: `startDate`/`endDate` berformat **`"YYYY-MM"`** (tahun 1970-2199; `"YYYY-MM-DD"` ditolak), disimpan sebagai tanggal 1; `endDate: null` = Present; `endDate >= startDate` (422 `details.endDate`). Respons memakai format `"YYYY-MM"` yang sama (round-trip ke form). Education tahun saja: frontend mengirim `YYYY-01` (mulai) dan `YYYY-12` (selesai).

### Prinsip `/api/admin/principles`

CRUD. Body: `title`, `body`, `isActive`. Nomor "01.." diturunkan dari urutan (bukan field).

### Kategori blog `/api/admin/blog-categories` (BE-4c)

CRUD. Body `{ name, slug }` (PUT sama). Respons `{ id, name, slug, postCount, createdAt }`, urut nama. Nama atau slug sudah ada -> 409 dengan `details.name`/`details.slug`. **Hapus kategori yang masih dipakai tulisan -> 409** `CONFLICT` ("Kategori masih dipakai N tulisan; pindahkan tulisannya dulu", `details._`).

### Tulisan blog `/api/admin/blog-posts` (BE-4, BE-4b)

CRUD. `GET /` tanpa `content`, opsional `?categoryId=N` (query lain -> 422). Body: `slug`, `title`, `excerpt`, `categoryId` (harus ada, 422 bila tidak), `tone`, `coverImage`, `content` (array blok), `isActive`. Respons: `{ id, slug, title, excerpt, categoryId, category: {id,name}, tone, coverImage, content (hanya di GET /:id, POST, PUT), readingMinutes, isActive, publishedAt, createdAt, updatedAt }`.

- **`published_at`** diisi server saat pertama kali tulisan aktif (di request yang sama; juga bila dibuat langsung aktif), tidak pernah dikosongkan lagi (menarik jadi draf tidak menghapusnya; aktif ulang memakai tanggal pertama). Tulisan aktif wajib punya minimal 1 blok (422 `details.content`).
- **`readingMinutes`** dihitung server tiap simpan (Q36): kata dari `p`, `h2`, `h3`, `list` (semua item), `quote`; `code`, `alt`, dan `caption` tidak dihitung; `ceil(kata / 200)`, minimal 1.
- **Blok** (`content[i]`, discriminated union pada `type`; blok/tipe tak dikenal dan field asing ditolak; error berjalur `content.<i>.<field>`, mis. `content.3.alt`, `content.2.items.0`, `content.1.type`; batas jumlah/ukuran di `content`):

| `type` | Field | Aturan (batas di `meta.limits.blog`) |
|---|---|---|
| `p` | `text` | trim, 1-4000, boleh `` `kode inline` `` |
| `h2`, `h3` | `text` | trim, satu baris, 1-150 |
| `list` | `items[]` | 1-30 item, tiap item trim satu baris 1-500 |
| `code` | `lang`, `code` | `lang` dari allowlist `meta.codeLanguages`: `text, bash, js, jsx, json, http, nginx, sql, yaml, html, css`; `code` 1-10000 karakter, **teks apa adanya** (tidak di-trim, tidak di-sanitasi, tidak pernah diproses sebagai HTML) |
| `quote` | `text` | trim, 1-1000 |
| `image` | `src`, `alt`, `caption?` | `src` hanya `/uploads/<uuid>.webp`; `alt` wajib 1-200 (A17); `caption` opsional <= 200 (kosong dibuang) |

  Maks 100 blok per artikel dan total isi <= 80.000 karakter JSON (di bawah `BODY_LIMIT`). Blok mock (`seed/data/blogContent.js`) lolos tanpa transform (dites).

### Tautan sosial `/api/admin/social-links`

CRUD. Create `{ key, label, href, isActive }`: `key` hanya `linkedin|github|email`, unik (409). `key` `email` -> `href` harus `mailto:alamat@email`; lainnya `http(s)://`. Update `{ label, href, isActive }` (`key` tidak bisa diubah; mengirimnya -> 422). Urutan sementara = urutan dibuat (urut-ulang batch di BE-5).

### Pengaturan situs umum `/api/admin/site-settings`

`GET /` -> `{ brand, fullName, role, roles[], location, email, heroBio, aboutText, portrait, portraitLight, updatedAt }` (tanpa `phone` dan `cv_*`; itu di `/api/admin/cv-settings`). **`PATCH /`** parsial: kirim hanya field yang disimpan (minimal satu, kosong -> 422 `details._`), mis. bagian Identitas = `brand, fullName, role, roles, location, email`; Bio hero = `heroBio`; About = `aboutText`. `roles` 1-6 item satu baris; `email` format email; `aboutText` penanda `**` harus berpasangan (422); `portrait`/`portraitLight` hanya `/uploads/<uuid>.webp` dan tidak bisa dikosongkan. `phone`, `cv_*` -> 422 "Field tidak dikenal".

### Catatan implementasi (BE-4)

Lapisan: `routes/admin.routes.js` (guard per prefix) -> `controllers/admin.controller.js` -> `services/admin-{crud,content,blog}.service.js` -> `repositories/admin*.repository.js`; schema di `src/schemas/*.schema.js`, batas/allowlist di `src/schemas/limits.js`, kunci logo di `src/constants/tech-logos.js` (salinan daftar kunci `techLogos.js` frontend; dites sama). Tes: `tests/admin.schemas.test.js` (tanpa DB) dan `tests/admin.db.test.js` (portfolio_dev; data tes dibuat lewat API dan dihapus; tautan sosial dan pengaturan situs dites dengan repo palsu agar data seed tidak berubah).

### Urut-ulang & toggle (BE-5)

Semua route di bawah memakai guard admin (401 tanpa login, 403 tanpa header CSRF/bukan `ADMIN`). Respons sukses memakai format standar.

#### Urut-ulang batch: `PUT /api/admin/<entitas>/order`

Entitas: `projects`, `tech-stack`, `journey`, `principles`, `social-links`. Body = daftar `ids` berurutan (posisi 1..n disimpan dalam **satu transaksi**; gagal di mana pun -> tidak ada perubahan). Respons `200`: `{ lens, ids }` (`lens` = `null` bila tidak ada lensa).

| Entitas | Body | Himpunan `ids` harus = semua baris | Kolom yang ditulis |
|---|---|---|---|
| `projects` | `{ "lens": "site", "ids": [..] }` | `show_in_site = true` (aktif **dan** draf) | `sort_order` |
| `projects` | `{ "lens": "cv", "cvSection": "JMTO\|PERSONAL\|EARLIER", "ids": [..] }` | `show_in_cv = true` dan `cv_section` itu | `cv_sort_order` (posisi dalam bagian) |
| `tech-stack` | `{ "lens": "site", "ids": [..] }` | `show_in_site = true` | `sort_order` |
| `tech-stack` | `{ "lens": "cv", "cvGroup": "BACKEND\|FRONTEND\|DATABASE\|TOOLS", "ids": [..] }` | `show_in_cv = true` dan `cv_group` itu | `cv_sort_order` |
| `journey`, `principles`, `social-links` | `{ "ids": [..] }` (tanpa `lens`) | semua baris | `sort_order` |

Aturan: `ids` bilangan bulat positif, 1-500, **tanpa duplikat**; schema `.strict()` (field asing, termasuk `lens`/`cvSection` pada entitas tanpa lensa -> 422). Baris di luar lensa/kelompok tidak disentuh.

- Duplikat -> **422** `details["ids.<i>"]` ("Id N muncul lebih dari sekali"); `lens` tidak valid -> 422 `details.lens`; `cvSection`/`cvGroup` hilang atau tidak dikenal pada lensa `cv` -> 422 pada field itu.
- Id yang tidak ada **pada lensa/kelompok itu** (tidak ada sama sekali, atau baris di luar lensa/kelompok) -> **422** `details["ids.<i>"]`.
- Himpunan kurang (ada baris lensa/kelompok yang tidak disertakan, mis. daftar klien usang) -> **409** `CONFLICT`, `details.ids = ["Id belum disertakan: 5, 9"]`. Klien: muat ulang daftar lalu kirim ulang. Tidak pernah ada hasil setengah-urut.
- Mengirim urutan yang sama dengan urutan sekarang aman (idempoten).
- Route `order` terdaftar sebelum `/:id`; `order` bukan id.

#### Toggle ringan: `PATCH /api/admin/<entitas>/:id`

Body parsial, **hanya** field toggle, minimal satu (kosong -> 422 `details._`); field lain -> 422 "Field tidak dikenal". Respons `200`: DTO lengkap entitas yang sama seperti `GET /:id` (untuk blog termasuk `content`). Id tidak ada -> 404.

| Entitas | Field |
|---|---|
| `projects` | `isActive`, `isFeatured`, `showInCv` |
| `tech-stack` | `isActive`, `showInCv` |
| `journey` | `isActive`, `showInCv` |
| `principles`, `social-links`, `blog-posts` | `isActive` |

Aturan yang sama dengan CHECK/validasi BE-4, dievaluasi pada status **setelah** patch terhadap baris tersimpan (422 per field):

- `projects`: `showInSite || showInCv` (error di `showInCv`); `isFeatured` hanya bila `showInSite` (error `isFeatured`); `showInCv: true` butuh `cvSection` dan `cvTitle` terisi (error per field; isi dulu lewat `PUT`).
- `tech-stack`: `showInSite || showInCv`; `showInCv: true` butuh `cvGroup` dan `cvRowText`.
- `blog-posts`: `isActive: true` butuh >= 1 blok (`details.content`); `published_at` diisi otomatis saat pertama kali aktif, tidak dikosongkan saat ditarik, dan tidak berubah saat aktif ulang.
- Slug tetap terkunci selama aktif (toggle tidak mengubah slug; `PUT` dengan slug baru saat aktif tetap 422). Toggle `isActive` tidak mengubah kolom lain.
- Perubahan langsung terbaca di endpoint publik (aktif/nonaktif, `isFeatured`, urutan) dan data CV (`showInCv`, `cv_sort_order`).

Contoh: `PATCH /api/admin/projects/12` `{ "isActive": true }`; `PUT /api/admin/projects/order` `{ "lens": "cv", "cvSection": "JMTO", "ids": [7, 3, 9] }`.

Catatan implementasi: `routes/admin-quick.routes.js` -> `schemas/quick.schema.js` -> `services/admin-quick.service.js` -> `repositories/admin-quick.repository.js`. Tes: `tests/admin.quick.test.js` (portfolio_dev; urut-ulang yang sukses dites lewat repo yang dibatasi ke baris tes agar baris seed tak berubah).

## CV PDF (BE-10b, BE-10c)

`GET /api/cv` dan `GET /api/cv?variant=full` — satu endpoint, dua varian. Di-generate saat diminta dari database (tanpa cache server; mengubah data lalu mengunduh ulang menghasilkan CV baru).

| Varian | Akses | Isi |
|---|---|---|
| `public` (default, atau `?variant=public`) | Publik, tanpa login | Tanpa nomor telepon di teks maupun metadata PDF. Admin yang login pun tetap mendapat varian ini bila tidak meminta `full`. |
| `full` (`?variant=full`) | Hanya admin login (cookie `access_token`, role `ADMIN`) | Dengan nomor telepon |

Query: hanya `variant` (`public` | `full`); nilai lain atau parameter tambahan -> **422** `VALIDATION_ERROR` (`details.variant` / `details.<param>`). Divalidasi sebelum autentikasi. `full` tanpa login/token tidak valid -> **401** `UNAUTHORIZED`; login tetapi bukan `ADMIN` -> **403** `FORBIDDEN`. Tidak butuh header CSRF (GET).

Respons sukses `200` (bukan JSON), kedua varian:

- `Content-Type: application/pdf`, A4, teks bisa diseleksi/diekstrak (ATS-friendly), judul dokumen `"<Nama lengkap> – CV"`.
- `Content-Disposition: attachment; filename="Muhamad-Haidar-Ijlal-CV.pdf"`
- `Cache-Control`: `no-store` untuk `full`; `no-cache` untuk `public`.
- `X-CV-Pages: <n>` jumlah halaman (untuk peringatan > 2 halaman di admin). Header ini dan `Content-Disposition` di-expose ke CORS.

Error (selalu JSON standar, tidak pernah PDF rusak berstatus 200):

| Status | `code` | Keterangan |
|---|---|---|
| 409 | `CV_INCOMPLETE` | Field wajib kosong (`details.fields`: `header.fullName`, `header.location`, `header.email`, `summary`, `experience`) |
| 429 | `RATE_LIMITED` | Lebih dari `CV_RATE_LIMIT_MAX` (10) permintaan per IP per `CV_RATE_LIMIT_WINDOW_MINUTES` (10 menit); `Retry-After` dalam detik |
| 503 | `CV_BUSY` | Antrean render penuh (`CV_MAX_CONCURRENT_RENDERS` = 2 render aktif, `CV_MAX_QUEUE` = 10 menunggu); `Retry-After: 5` |
| 504 | `CV_RENDER_TIMEOUT` | Render melebihi `CV_RENDER_TIMEOUT_MS` (20 dtk) |
| 500 | `CV_RENDER_FAILED` | Chromium/font/template gagal; detail hanya di log server |

Frontend: tombol "Download CV" cukup tautan `<a href="{API}/api/cv" download>`; varian full dari admin memakai `fetch(..., { credentials: 'include' })` lalu blob (cookie lintas origin tidak ikut pada tautan biasa bila SameSite membatasi) dan membaca `X-CV-Pages`.

Catatan implementasi: `routes/cv.routes.js` -> `controllers/cv.controller.js` -> `services/cv.service.js` (data, BE-9) + `services/cv-pdf.service.js` (Puppeteer). Satu browser dipakai ulang (lazy launch; relaunch otomatis bila crash), satu tab per permintaan yang selalu ditutup di `finally`. HTML tidak ditulis ke disk: halaman membuka URL virtual dan semua request dijawab lewat request interception (hanya dokumen dan tiga font Carlito yang dilayani, sisanya diblokir; JavaScript dimatikan). Render gagal bila Carlito tidak termuat (tanpa fallback font). Env opsional: lihat `.env.example` (`PUPPETEER_NO_SANDBOX=true` hanya bila host mewajibkan). Di belakang reverse proxy set `trust proxy` agar rate limit per IP memakai IP klien (BE-11). Tes: `tests/cv-pdf.test.js` (data palsu), `tests/cv-pdf.db.test.js` (portfolio_dev; `cv_summary` diubah sementara lalu dipulihkan), `tests/pdf-helpers.js` (ekstraksi teks via `pdfjs-dist`, dev-dependency).
