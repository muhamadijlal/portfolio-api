# API — kontrak endpoint

Satu-satunya sumber kontrak untuk frontend (`src/services/`). Auth dirinci di `docs/auth.md`, skema data dan kontrak data CV (`CvData`) di `docs/database.md`, template CV di `docs/cv-template.md`. Kondisi: seluruh endpoint di Indeks sudah diimplementasikan (BE-1 sampai BE-10b); panduan menjalankan/deploy menyusul di TW-2. Dokumen ini dijaga tidak basi oleh `tests/docs-coverage.test.js`: setiap route Express harus ada di **Indeks endpoint** (tulis persis `METHOD /path` dengan sintaks Express, mis. `:id`).

## Daftar isi

1. [Konvensi](#1-konvensi)
2. [Indeks endpoint](#indeks-endpoint)
3. [Auth](#3-auth)
4. [Endpoint publik](#4-endpoint-publik)
5. [Admin: konvensi umum dan meta](#5-admin-konvensi-umum-dan-meta)
6. [Admin: CRUD konten](#6-admin-crud-konten)
7. [Admin: urut-ulang dan toggle](#7-admin-urut-ulang-dan-toggle)
8. [Upload gambar](#8-upload-gambar)
9. [Admin: pengaturan CV](#9-admin-pengaturan-cv)
10. [CV PDF](#10-cv-pdf)
11. [Health](#11-health)
12. [Catatan implementasi](#12-catatan-implementasi)

## 1. Konvensi

### Format respons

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
- `details` — opsional; untuk validasi berbentuk `{ [field]: string[] }` (path bersarang ditulis `blocks.0.text`; error tingkat objek di key `_`).
- Nama field selalu `camelCase`; waktu ISO 8601. Kecuali disebut lain, respons sukses `200` (buat `201`).

### Kode status dan error

| Status | `code` | Keterangan |
|---|---|---|
| 400 | `BAD_REQUEST`, `INVALID_JSON` | Permintaan/JSON rusak |
| 401 | `UNAUTHORIZED` | Belum login / token tidak valid |
| 403 | `FORBIDDEN`, `CSRF_REJECTED` | Tidak berhak (bukan `ADMIN`) / gagal cek CSRF |
| 404 | `NOT_FOUND` | Rute atau data tidak ada (juga konten `is_active = false` di endpoint publik; id admin bukan bilangan bulat positif) |
| 409 | `CONFLICT` | Slug/nama sudah dipakai, kategori masih dipakai, himpunan urut-ulang tidak lengkap |
| 409 | `CV_INCOMPLETE` | Data CV belum lengkap (lihat bagian 10) |
| 413 | `PAYLOAD_TOO_LARGE` | Body JSON melebihi `BODY_LIMIT` (default 100kb); upload > 5 MB |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Upload bukan JPG/PNG/WebP |
| 422 | `VALIDATION_ERROR` | Gagal validasi Zod, dengan `details` per field |
| 429 | `RATE_LIMITED` | Terlalu banyak percobaan login/ganti password atau permintaan CV; `Retry-After` dalam detik |
| 500 | `INTERNAL_ERROR`, `CV_RENDER_FAILED` | Kesalahan server; pesan internal tidak dibocorkan |
| 503 | `CV_BUSY` | Antrean render CV penuh |
| 504 | `CV_RENDER_TIMEOUT` | Render CV melebihi batas waktu |

Semua schema body memakai `.strict()`: field tak dikenal -> 422 `details.<field> = ["Field tidak dikenal"]`.

### CORS

Hanya origin `FRONTEND_URL` dengan `credentials: true`. Frontend wajib memakai `credentials: 'include'`.

### CSRF (Q38)

Request yang mengubah data (selain GET/HEAD/OPTIONS) pada route admin/auth wajib:

1. Header `X-Requested-With: XMLHttpRequest`
2. `Origin` (atau `Referer`) sama dengan `FRONTEND_URL`

Bila tidak: 403 `CSRF_REJECTED`. Middleware: `src/middlewares/csrf.middleware.js`. Endpoint GET (termasuk `GET /api/cv?variant=full`) tidak butuh header ini.

### Autentikasi (ringkas)

Cookie httpOnly `access_token` (15 menit) dan `refresh_token` (7 hari) diset oleh `POST /api/auth/login`. Kolom "Auth" di indeks: `-` = publik; `admin` = login dengan role `ADMIN` (tanpa login 401; bukan admin 403; mutasi tanpa header CSRF 403). Detail: `docs/auth.md`.

## Indeks endpoint

Daftar lengkap seluruh route. Kolom "Rinci" menunjuk bagian dokumen ini (atau `docs/auth.md`).

| Endpoint | Auth | Rinci |
|---|---|---|
| `POST /api/auth/login` | - | 3 |
| `POST /api/auth/refresh` | cookie refresh | 3 |
| `POST /api/auth/logout` | - | 3 |
| `GET /api/auth/me` | admin | 3 |
| `POST /api/auth/change-password` | admin | 3 |
| `GET /api/projects` | - | 4 |
| `GET /api/projects/types` | - | 4 |
| `GET /api/projects/:slug` | - | 4 |
| `GET /api/blog` | - | 4 |
| `GET /api/blog/categories` | - | 4 |
| `GET /api/blog/:slug` | - | 4 |
| `GET /api/about` | - | 4 |
| `GET /api/tech-stack` | - | 4 |
| `GET /api/journey` | - | 4 |
| `GET /api/principles` | - | 4 |
| `GET /api/site-settings` | - | 4 |
| `GET /api/admin/meta` | admin | 5 |
| `GET /api/admin/projects` | admin | 6.1 |
| `POST /api/admin/projects` | admin | 6.1 |
| `GET /api/admin/projects/:id` | admin | 6.1 |
| `PUT /api/admin/projects/:id` | admin | 6.1 |
| `DELETE /api/admin/projects/:id` | admin | 6.1 |
| `GET /api/admin/tech-stack` | admin | 6.2 |
| `POST /api/admin/tech-stack` | admin | 6.2 |
| `GET /api/admin/tech-stack/:id` | admin | 6.2 |
| `PUT /api/admin/tech-stack/:id` | admin | 6.2 |
| `DELETE /api/admin/tech-stack/:id` | admin | 6.2 |
| `GET /api/admin/journey` | admin | 6.3 |
| `POST /api/admin/journey` | admin | 6.3 |
| `GET /api/admin/journey/:id` | admin | 6.3 |
| `PUT /api/admin/journey/:id` | admin | 6.3 |
| `DELETE /api/admin/journey/:id` | admin | 6.3 |
| `GET /api/admin/principles` | admin | 6.4 |
| `POST /api/admin/principles` | admin | 6.4 |
| `GET /api/admin/principles/:id` | admin | 6.4 |
| `PUT /api/admin/principles/:id` | admin | 6.4 |
| `DELETE /api/admin/principles/:id` | admin | 6.4 |
| `GET /api/admin/blog-categories` | admin | 6.5 |
| `POST /api/admin/blog-categories` | admin | 6.5 |
| `GET /api/admin/blog-categories/:id` | admin | 6.5 |
| `PUT /api/admin/blog-categories/:id` | admin | 6.5 |
| `DELETE /api/admin/blog-categories/:id` | admin | 6.5 |
| `GET /api/admin/blog-posts` | admin | 6.6 |
| `POST /api/admin/blog-posts` | admin | 6.6 |
| `GET /api/admin/blog-posts/:id` | admin | 6.6 |
| `PUT /api/admin/blog-posts/:id` | admin | 6.6 |
| `DELETE /api/admin/blog-posts/:id` | admin | 6.6 |
| `GET /api/admin/social-links` | admin | 6.7 |
| `POST /api/admin/social-links` | admin | 6.7 |
| `GET /api/admin/social-links/:id` | admin | 6.7 |
| `PUT /api/admin/social-links/:id` | admin | 6.7 |
| `DELETE /api/admin/social-links/:id` | admin | 6.7 |
| `GET /api/admin/site-settings` | admin | 6.8 |
| `PATCH /api/admin/site-settings` | admin | 6.8 |
| `PUT /api/admin/projects/order` | admin | 7.1 |
| `PUT /api/admin/tech-stack/order` | admin | 7.1 |
| `PUT /api/admin/journey/order` | admin | 7.1 |
| `PUT /api/admin/principles/order` | admin | 7.1 |
| `PUT /api/admin/social-links/order` | admin | 7.1 |
| `PATCH /api/admin/projects/:id` | admin | 7.2 |
| `PATCH /api/admin/tech-stack/:id` | admin | 7.2 |
| `PATCH /api/admin/journey/:id` | admin | 7.2 |
| `PATCH /api/admin/principles/:id` | admin | 7.2 |
| `PATCH /api/admin/social-links/:id` | admin | 7.2 |
| `PATCH /api/admin/blog-posts/:id` | admin | 7.2 |
| `POST /api/admin/uploads` | admin | 8 |
| `GET /uploads/:uuid.webp` | - | 8 (berkas statis, bukan route Express biasa) |
| `GET /api/admin/cv-settings` | admin | 9 |
| `PATCH /api/admin/cv-settings` | admin | 9 |
| `GET /api/cv` | - (`?variant=full`: admin) | 10 |
| `GET /health` | - | 11 |

## 3. Auth

Kontrak lengkap (cookie, rate limit, env, reset password): **`docs/auth.md`**. Ringkasan:

| Endpoint | Body | Sukses | Gagal |
|---|---|---|---|
| `POST /api/auth/login` | `{ email, password }` | 200 `{ user: { id, email, role } }` + cookie | 401, 422, 429 |
| `POST /api/auth/refresh` | - (cookie `refresh_token`) | 200 `{ user }` + cookie baru | 401 |
| `POST /api/auth/logout` | - | 200 `data: null` | - |
| `GET /api/auth/me` | - | 200 `{ user }` | 401, 403 |
| `POST /api/auth/change-password` | `{ currentPassword, newPassword }` | 200 `data: null` (semua sesi dicabut) | 401, 422, 429 |

Contoh:

```http
POST /api/auth/login
X-Requested-With: XMLHttpRequest
Content-Type: application/json

{ "email": "admin@example.com", "password": "<password>" }
```
```json
{ "success": true, "data": { "user": { "id": "7c9e6679-7425-40de-944b-e07fc1f90ae7", "email": "admin@example.com", "role": "ADMIN" } } }
```

## 4. Endpoint publik

Semua `GET`, tanpa autentikasi. Hanya konten `is_active = true` (proyek dan tech stack juga `show_in_site = true`). Slug nonaktif, tak dikenal, atau berformat salah -> 404 `NOT_FOUND`. Nomor telepon dan semua kolom CV (`phone`, `cv_*`, `show_in_cv`, `cv_details`) tidak pernah ada di respons publik. `id` adalah id database sebagai string (mock memakai "p1"/"b1"/"j1"); hanya dipakai sebagai key. Properti tambahan di luar bentuk mock bersifat aditif.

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
| `GET /api/journey` | lihat 4.3 | `getJourney()` (disusun di frontend) |
| `GET /api/principles` | `[{id, title, body}]` | `getPrinciples()` |
| `GET /api/site-settings` | lihat 4.5 | `getSiteSettings()` (baru) |

Query tak valid (`limit`, `related`, `featured`) -> 422 `VALIDATION_ERROR` dengan `details` per field.

Contoh: `GET /api/blog?limit=1`

```json
{ "success": true, "data": [
  { "id": "3", "slug": "contoh-tulisan", "title": "Contoh tulisan", "excerpt": "Ringkasan.", "category": "Backend",
    "publishedAt": "2026-03-01T00:00:00.000Z", "readingMinutes": 4, "tone": "slate", "coverImage": null }
] }
```

### 4.1 Proyek

`Project`: `{ id, slug, title, category, type, year, summary, stack[], isFeatured, tone, size, image }`. `image` = URL upload atau `null` (aditif; `null` -> placeholder `ImageFrame`). Urut `sort_order`.

Detail: `project` = `Project` + `{ role, overview, challenge, solution, highlights[], links[{label, href}], gallery[] }` (`links` bisa `[]`; kolom teks bisa `null` bila belum diisi). `next` = `Project` aktif+tampil-di-situs berikutnya menurut `sort_order`, berputar ke yang pertama (proyek nonaktif/khusus-CV dilewati; bila hanya satu proyek, `next` = dirinya sendiri). `type` ∈ webapp | dashboard | integration | personal; `tone` ∈ crimson | cobalt | sage | coral | sand | slate | mono; `size` ∈ sm | lg.

### 4.2 Blog

`BlogPost`: `{ id, slug, title, excerpt, category (nama), publishedAt (ISO 8601), readingMinutes, tone, coverImage }` (`coverImage` aditif, nullable). Urut `published_at` terbaru dulu (di mock: urutan array). `post` = `BlogPost` + `content`: array blok dikirim apa adanya dengan nama tipe mock: `p {text}`, `h2 {text}`, `h3 {text}`, `list {items[]}`, `code {lang, code}`, `quote {text}`, `image {src, alt, caption}`. Isi `code` adalah teks; frontend tidak boleh merendernya sebagai HTML. `related` = tulisan aktif lain (bukan slug ini), terbaru dulu. `/api/blog/categories` hanya memuat kategori yang punya tulisan aktif.

### 4.3 Journey

`[{ id, kind, title, place, location, gpa, startDate, endDate }]`, urut `sort_order`. `startDate`/`endDate` = `"YYYY-MM-DD"` (selalu tanggal 1); `endDate: null` = Present. `location`/`gpa` bisa `null`. `period` dan `isCurrent` disusun frontend (Q7):

- `isCurrent = endDate === null`.
- Work dan Certification: `"MM/YYYY — MM/YYYY"` atau `"MM/YYYY — Present"` (em dash).
- Education (Q47): tahun saja dengan en dash: `"YYYY – YYYY"` / `"YYYY – Present"` (mock memakai em dash; pengecualian disetujui).
- `title` per kind (Q52): Education dengan `gpa` -> `title + " · GPA " + gpa` ("Informatics Engineering · GPA 3.70"); lainnya `title` apa adanya.
- `place` per kind (Q52): Certification -> `place + " · " + location` bila `location` ada ("BPPTIK Kominfo · Bekasi"); Work dan Education -> `place` saja.

(Format tanggal admin berbeda: `"YYYY-MM"`, lihat 6.3.)

### 4.4 Principles

`id` = urutan 1-based berpadding dua digit ("01", "02", ...) di antara baris aktif, bukan kolom DB.

### 4.5 Site settings

`{ BRAND, FULL_NAME, ROLE, ROLES[], LOCATION, EMAIL, PORTRAIT, PORTRAIT_LIGHT, SOCIALS: [{id, label, href}], heroBio }`. `PORTRAIT`/`PORTRAIT_LIGHT` = URL upload atau `null`. `SOCIALS` urut `sort_order`, hanya yang aktif. Tidak memuat `phone`, `cv_*`, maupun teks about (pakai `/api/about`). (Kunci huruf besar ini sengaja: mengikuti `SITE.*` frontend.)

## 5. Admin: konvensi umum dan meta

Semua route di bawah `/api/admin` memakai `adminGuard` (CSRF -> login -> `authorize('ADMIN')`): tanpa login 401, bukan admin 403, tanpa header CSRF 403. Sukses `{ success: true, data }`; buat -> **201**, lainnya 200; hapus -> 200 `data: null`. Validasi Zod `.strict()` di server adalah sumber kebenaran: field tak dikenal -> 422 `details.<field> = ["Field tidak dikenal"]`; teks di-trim, diberi batas panjang, dan karakter kontrol (termasuk NUL) ditolak. Gagal validasi -> 422 `details` per field (path bersarang `links.0.href`, `content.3.alt`, `roles.1`); error tingkat objek di key `_`. Id path param bukan bilangan bulat positif / tidak ada -> 404. Body maks `BODY_LIMIT` (default 100kb) -> 413.

Aturan umum:

- **Daftar** (`GET /`) tanpa paginasi, urut `sort_order` (kategori: nama; tulisan: terbaru dulu). Baris draf dan baris khusus-CV ikut tampil di admin.
- **`PUT /:id` = penggantian penuh.** Kirim seluruh isi form; field opsional yang tidak dikirim kembali ke `null`/`[]`/default. `isActive` wajib dikirim pada PUT; pada POST default `false` (draf; tautan sosial default `true`). `id`, `sortOrder`, `cvSortOrder`, `createdAt`, `readingMinutes`, `publishedAt` bukan input (ditolak). Baris baru diletakkan di urutan terakhir; urut-ulang dan toggle massal ada di bagian 7.
- Teks opsional: `""` atau `null` -> `null`.
- **Slug**: `^[a-z0-9]+(-[a-z0-9]+)*$`. Terkunci **selama status tersimpan `is_active = true`**: mengubah slug (proyek/tulisan) -> 422 `details.slug`; boleh lagi setelah dinonaktifkan (Q15, Q35). Slug sudah dipakai -> 409 `CONFLICT` dengan `details.slug`.
- **Gambar** (`image`, `coverImage`, `portrait*`, `image.src`) hanya `/uploads/<uuid>.webp` (hasil `POST /api/admin/uploads`); URL lain -> 422. Ada tidaknya berkas tidak diperiksa.
- **Tautan** (`links[].href`): `http(s)://` tanpa username/password.
- Respons memakai `id` bilangan bulat (berbeda dari API publik yang memakai string).
- Respons admin yang memuat data sensitif memakai `Cache-Control: no-store` (pengaturan CV).

### `GET /api/admin/meta`

Batas, allowlist, dan enum (satu sumber dengan schema): `{ limits, codeLanguages: [{value,label}], techLogos: [kunci], enums: { projectTypes, tones, sizes, journeyKinds, cvSections, cvGroups, socialKeys } }`. Frontend memakainya untuk hitung karakter, `<select>` bahasa kode, dan pemilih logo.

## 6. Admin: CRUD konten

Setiap entitas memakai lima route yang sama: `GET /` (daftar), `POST /` (buat, 201), `GET /:id`, `PUT /:id` (ganti penuh), `DELETE /:id`. Aturan umum di bagian 5.

Contoh umum: `POST /api/admin/principles`

```json
{ "title": "Sederhana dulu", "body": "Pilih solusi paling sederhana yang cukup.", "isActive": true }
```
```json
{ "success": true, "data": { "id": 7, "title": "Sederhana dulu", "body": "Pilih solusi paling sederhana yang cukup.", "isActive": true, "sortOrder": 7 } }
```

Contoh 422:

```json
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Validasi gagal", "details": { "title": ["Wajib diisi"], "colour": ["Field tidak dikenal"] } } }
```

### 6.1 Proyek `/api/admin/projects`

Body (batas lihat `meta.limits.project`): `title` (wajib), `slug`, `category`, `type` (`webapp|dashboard|integration|personal`), `year` (teks), `summary`, `stack[]` (maks 15 teks), `tone` (default `slate`), `size` (`sm|lg`, default `sm`), `role`, `overview`, `challenge`, `solution`, `highlights[]` (maks 10), `links[{label, href}]` (maks 10), `image`, `isActive`, `isFeatured` (default false), `showInSite` (default true), `showInCv` (default false), `cvSection` (`JMTO|PERSONAL|EARLIER`), `cvTitle`, `cvDescription`.

Aturan lintas-field (422 pada field terkait): `showInSite || showInCv`; bila `showInSite` -> `slug`, `category`, `type`, `year`, `summary` wajib; bila `showInCv` -> `cvSection`, `cvTitle` wajib; `isFeatured` hanya bila `showInSite`. **Baris CV-saja** (Q46): `showInSite: false, showInCv: true` dengan `title`, `cvSection`, `cvTitle` (+ `cvDescription`); tidak tampil di endpoint publik.

Respons: `{ id, title, slug, category, type, year, summary, stack, tone, size, role, overview, challenge, solution, highlights, links, image, isActive, isFeatured, sortOrder, showInSite, showInCv, cvSection, cvTitle, cvDescription, cvSortOrder, createdAt, updatedAt }`. (`gallery` belum bisa diisi lewat admin; endpoint publik mengirim isi kolom apa adanya, `[]` bila kosong.)

Contoh baris CV-saja: `POST /api/admin/projects`

```json
{ "title": "Sistem internal", "showInSite": false, "showInCv": true, "cvSection": "EARLIER", "cvTitle": "Sistem internal", "cvDescription": "Deskripsi singkat.", "isActive": true }
```

### 6.2 Tech stack `/api/admin/tech-stack`

Body: `name` (wajib), `logo` (salah satu kunci `meta.techLogos`, atau `null`), `isActive`, `showInSite` (default true), `showInCv` (default false), `cvGroup` (`BACKEND|FRONTEND|DATABASE|TOOLS`), `cvRowLabel`, `cvRowText`. Aturan: `showInSite || showInCv`; `showInSite` -> `logo` wajib; `showInCv` -> `cvGroup` dan `cvRowText` wajib. Baris CV-saja boleh `logo: null`. Respons: `{ id, name, logo, isActive, sortOrder, showInSite, showInCv, cvGroup, cvRowLabel, cvRowText, cvSortOrder, createdAt, updatedAt }`.

### 6.3 Journey `/api/admin/journey`

Body: `kind` (`Work|Certification|Education`), `title`, `place`, `location`, `startDate`, `endDate`, `gpa` (teks), `thesis`, `cvDetails[]` (maks 8 poin), `isActive`, `showInCv`. **Periode**: `startDate`/`endDate` berformat **`"YYYY-MM"`** (tahun 1970-2199; `"YYYY-MM-DD"` ditolak), disimpan sebagai tanggal 1; `endDate: null` = Present; `endDate >= startDate` (422 `details.endDate`). Respons memakai format `"YYYY-MM"` yang sama (round-trip ke form). Education tahun saja: frontend mengirim `YYYY-01` (mulai) dan `YYYY-12` (selesai). Respons: `{ id, kind, title, place, location, startDate, endDate, gpa, thesis, cvDetails, isActive, showInCv, sortOrder, createdAt, updatedAt }`.

### 6.4 Prinsip `/api/admin/principles`

Body: `title`, `body`, `isActive`. Nomor "01.." diturunkan dari urutan (bukan field). Respons: `{ id, title, body, isActive, sortOrder }`.

### 6.5 Kategori blog `/api/admin/blog-categories` (BE-4c)

Body `{ name, slug }` (PUT sama). Respons `{ id, name, slug, postCount, createdAt }`, urut nama. Nama atau slug sudah ada -> 409 dengan `details.name`/`details.slug`. **Hapus kategori yang masih dipakai tulisan -> 409** `CONFLICT` ("Kategori masih dipakai N tulisan; pindahkan tulisannya dulu", `details._`).

### 6.6 Tulisan blog `/api/admin/blog-posts` (BE-4, BE-4b)

`GET /` tanpa `content`, opsional `?categoryId=N` (query lain -> 422). Body: `slug`, `title`, `excerpt`, `categoryId` (harus ada, 422 bila tidak), `tone`, `coverImage`, `content` (array blok), `isActive`. Respons: `{ id, slug, title, excerpt, categoryId, category: {id,name}, tone, coverImage, content (hanya di GET /:id, POST, PUT, PATCH), readingMinutes, isActive, publishedAt, createdAt, updatedAt }`.

Contoh: `POST /api/admin/blog-posts`

```json
{ "slug": "contoh-tulisan", "title": "Contoh tulisan", "excerpt": "Ringkasan.", "categoryId": 2, "tone": "slate", "coverImage": null,
  "content": [
    { "type": "p", "text": "Paragraf dengan `kode inline`." },
    { "type": "h2", "text": "Judul bagian" },
    { "type": "code", "lang": "bash", "code": "npm test" },
    { "type": "image", "src": "/uploads/3f2b8c9e-1a4d-4e7f-9b6a-2c5d8e1f0a37.webp", "alt": "Diagram alur" }
  ],
  "isActive": false }
```

- **`published_at`** diisi server saat pertama kali tulisan aktif (di request yang sama; juga bila dibuat langsung aktif), tidak pernah dikosongkan lagi (menarik jadi draf tidak menghapusnya; aktif ulang memakai tanggal pertama). Tulisan aktif wajib punya minimal 1 blok (422 `details.content`).
- **`readingMinutes`** dihitung server tiap simpan (Q36): kata dari `p`, `h2`, `h3`, `list` (semua item), `quote`; `code`, `alt`, dan `caption` tidak dihitung; `ceil(kata / 200)`, minimal 1.
- **Blok** (`content[i]`, discriminated union pada `type`; blok/tipe tak dikenal dan field asing ditolak; error berjalur `content.<i>.<field>`, mis. `content.3.alt`, `content.2.items.0`, `content.1.type`; batas jumlah/ukuran di `content`):

| `type` | Field | Aturan (batas di `meta.limits.blog`) |
|---|---|---|
| `p` | `text`, `marks?` | 1-4000; tanpa `marks` = bentuk lama (trim; frontend masih mem-parse `` `kode inline` ``); lihat Marks inline |
| `h2`, `h3` | `text` | trim, satu baris, 1-150 |
| `list` | `items[]` | 1-30 item; tiap item **string** (bentuk lama, trim, satu baris 1-500) ATAU objek `{ text, marks? }` (text satu baris 1-500); boleh campuran |
| `code` | `lang`, `code` | `lang` dari allowlist `meta.codeLanguages`: `text, bash, js, jsx, json, http, nginx, sql, yaml, html, css`; `code` 1-10000 karakter, **teks apa adanya** (tidak di-trim, tidak di-sanitasi, tidak pernah diproses sebagai HTML) |
| `quote` | `text`, `marks?` | 1-1000; aturan `marks` sama dengan `p` |
| `image` | `src`, `alt`, `caption?` | `src` hanya `/uploads/<uuid>.webp`; `alt` wajib 1-200 (A17); `caption` opsional <= 200 (kosong dibuang) |

Maks 100 blok per artikel dan total isi <= 80.000 karakter JSON (termasuk `marks`; di bawah `BODY_LIMIT` 100kb). `h2`, `h3`, `code`, `image` tidak punya `marks` (field `marks` di sana -> 422 "Field tidak dikenal"). Blok mock (`seed/data/blogContent.js`) lolos tanpa transform (dites).

**Marks inline** (format di dalam teks; tanpa migrasi, `content` tetap array blok JSONB). Berlaku untuk `p`, `quote`, dan item objek `list`:

```json
{ "type": "p", "text": "Halo dunia tebal", "marks": [
  { "type": "bold", "from": 11, "to": 16 },
  { "type": "link", "from": 0, "to": 4, "href": "https://example.com" } ] }
{ "type": "list", "items": ["item lama", { "text": "item baru", "marks": [{ "type": "italic", "from": 0, "to": 4 }] }] }
```

- `marks[j]` = `{ type: 'bold'|'italic'|'code'|'link', from, to, href? }`, strict. `from`/`to` = **offset UTF-16** (indeks string JavaScript, `text.slice(from, to)`), bilangan bulat, `0 <= from < to <= text.length`; offset tidak boleh memotong pasangan surrogate (emoji). Maks `meta.limits.blog.marksMax` (100) marks per blok/item.
- `href` WAJIB untuk `link`, DILARANG untuk tipe lain. Hanya `https://` (ditolak: `javascript:`, `data:`, `http:`, `//host`, `mailto:`, skema lain, relatif), tanpa spasi/karakter kontrol/NUL, maks `meta.limits.blog.linkHref` (2048), harus URL valid dengan host, tanpa kredensial `user:pass@`.
- Dua mark `link` tidak boleh tumpang tindih (bersebelahan `to == from` boleh); tipe lain boleh tumpang tindih. Error 422 berjalur `content.<i>.marks.<j>.<field>` dan `content.<i>.items.<k>.marks.<j>.<field>` (mis. `content.2.marks.0.to`).
- **Kompatibilitas.** Blok/item **tanpa kunci `marks`** = bentuk lama: server men-trim `text` dan frontend masih mem-parse backtick `kode`. Blok/item **dengan `marks`** (boleh `[]`) = teks polos, tanpa parsing backtick. Item list string = bentuk lama; item objek tanpa `marks` diperlakukan sama seperti bentuk lama.
- Karena offset bergantung pada teks persis, `text` pada blok/item bermarks **tidak di-trim oleh server** dan harus sudah tanpa spasi/newline di tepi (422 `...text` bila tidak). Klien yang men-trim wajib menggeser offset.
- Marks disimpan dan dikembalikan apa adanya (admin GET/POST/PUT/PATCH dan `GET /api/blog/:slug`). `readingMinutes` hanya menghitung `text` (marks tidak menambah kata; item list objek dari `.text`).

### 6.7 Tautan sosial `/api/admin/social-links`

Create `{ key, label, href, isActive }`: `key` hanya `linkedin|github|email`, unik (409). `key` `email` -> `href` harus `mailto:alamat@email`; lainnya `http(s)://`. Update (`PUT`) `{ label, href, isActive }` (`key` tidak bisa diubah; mengirimnya -> 422). Respons `{ id, key, label, href, isActive, sortOrder }`. Urutan awal = urutan dibuat; ubah lewat 7.1.

### 6.8 Pengaturan situs umum `/api/admin/site-settings`

Bukan CRUD: hanya `GET /` dan `PATCH /` (satu baris pengaturan).

`GET /` -> `{ brand, fullName, role, roles[], location, email, heroBio, aboutText, portrait, portraitLight, updatedAt }` (tanpa `phone` dan `cv_*`; itu di bagian 9). **`PATCH /`** parsial: kirim hanya field yang disimpan (minimal satu, kosong -> 422 `details._`), mis. bagian Identitas = `brand, fullName, role, roles, location, email`; Bio hero = `heroBio`; About = `aboutText`. `roles` 1-6 item satu baris; `email` format email; `aboutText` penanda `**` harus berpasangan (422); `portrait`/`portraitLight` hanya `/uploads/<uuid>.webp` dan tidak bisa dikosongkan. `phone`, `cv_*` -> 422 "Field tidak dikenal". Baris pengaturan tidak ada -> 404. Respons PATCH = bentuk GET.

## 7. Admin: urut-ulang dan toggle

Semua route di bawah memakai guard admin (401 tanpa login, 403 tanpa header CSRF/bukan `ADMIN`). Respons sukses memakai format standar.

### 7.1 Urut-ulang batch: `PUT /api/admin/<entitas>/order`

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

Contoh:

```http
PUT /api/admin/projects/order
{ "lens": "cv", "cvSection": "JMTO", "ids": [7, 3, 9] }
```
```json
{ "success": true, "data": { "lens": "cv", "ids": [7, 3, 9] } }
```

### 7.2 Toggle ringan: `PATCH /api/admin/<entitas>/:id`

Entitas: `projects`, `tech-stack`, `journey`, `principles`, `social-links`, `blog-posts`. Body parsial, **hanya** field toggle, minimal satu (kosong -> 422 `details._`); field lain -> 422 "Field tidak dikenal". Respons `200`: DTO lengkap entitas yang sama seperti `GET /:id` (untuk blog termasuk `content`). Id tidak ada -> 404.

| Entitas | Field |
|---|---|
| `projects` | `isActive`, `isFeatured`, `showInCv` |
| `tech-stack` | `isActive`, `showInCv` |
| `journey` | `isActive`, `showInCv` |
| `principles`, `social-links`, `blog-posts` | `isActive` |

Aturan yang sama dengan CHECK/validasi bagian 6, dievaluasi pada status **setelah** patch terhadap baris tersimpan (422 per field):

- `projects`: `showInSite || showInCv` (error di `showInCv`); `isFeatured` hanya bila `showInSite` (error `isFeatured`); `showInCv: true` butuh `cvSection` dan `cvTitle` terisi (error per field; isi dulu lewat `PUT`).
- `tech-stack`: `showInSite || showInCv`; `showInCv: true` butuh `cvGroup` dan `cvRowText`.
- `blog-posts`: `isActive: true` butuh >= 1 blok (`details.content`); `published_at` diisi otomatis saat pertama kali aktif, tidak dikosongkan saat ditarik, dan tidak berubah saat aktif ulang.
- Slug tetap terkunci selama aktif (toggle tidak mengubah slug; `PUT` dengan slug baru saat aktif tetap 422). Toggle `isActive` tidak mengubah kolom lain.
- Perubahan langsung terbaca di endpoint publik (aktif/nonaktif, `isFeatured`, urutan) dan data CV (`showInCv`, `cv_sort_order`).

Contoh: `PATCH /api/admin/projects/12` dengan `{ "isActive": true }` -> 200 DTO proyek lengkap (bagian 6.1).

## 8. Upload gambar

`POST /api/admin/uploads` (admin; cookie + header CSRF seperti `docs/auth.md`). `multipart/form-data`, tepat satu berkas pada field `file`, tanpa field lain.

```bash
curl -X POST "$API/api/admin/uploads" -H "X-Requested-With: XMLHttpRequest" -H "Origin: $FRONTEND_URL" \
  -b cookies.txt -F "file=@foto.jpg"
```
```json
{ "success": true, "data": { "url": "/uploads/3f2b8c9e-1a4d-4e7f-9b6a-2c5d8e1f0a37.webp" } }
```

- Sukses 201. Simpan `url` apa adanya (path relatif server API) di `image`, `gallery[]`, `coverImage`, blok `image.src`, `PORTRAIT`.
- Tipe ditentukan dari isi berkas (magic bytes), bukan nama/MIME klien. Diterima: JPG, PNG, WebP. Hasil selalu WebP baru tanpa EXIF, sisi terpanjang maks 2560 px, nama UUID.
- Gagal: 413 `PAYLOAD_TOO_LARGE` (> 5 MB); 415 `UNSUPPORTED_MEDIA_TYPE` (mis. GIF/PDF); 422 `VALIDATION_ERROR` dengan `details.file` (bukan gambar valid/rusak/piksel berlebihan, tanpa berkas, field salah, lebih dari satu berkas); 401/403 auth/CSRF.
- Limit ini terpisah dari `BODY_LIMIT` (JSON).

`GET /uploads/:uuid.webp` (publik, statis; `:uuid` = UUID berhuruf kecil): `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy: cross-origin`, cache 30 hari immutable. Tanpa listing direktori; nama lain atau berkas tidak ada -> 404. Frontend memuat dengan `API_ORIGIN + url`.

## 9. Admin: pengaturan CV

`GET /api/admin/cv-settings` dan `PATCH /api/admin/cv-settings` (admin). `Cache-Control: no-store`.

Data (GET dan hasil PATCH): `{ cvSummary: string|null, cvLocation: string|null, cvLanguages: string[], phone: string|null }`. Kolom yang belum diisi: `null` / `[]`. `phone` hanya ada di endpoint ini; tidak pernah di respons publik.

PATCH `.strict()`, parsial (minimal satu field; field tak dikenal -> 422 per field):

| Field | Aturan |
|---|---|
| `cvSummary` | string trim 1-1200, satu paragraf (tanpa newline/karakter kontrol), atau `null` untuk mengosongkan |
| `cvLocation` | string trim 1-120 atau `null` |
| `cvLanguages` | array maks 10 item, tiap item trim 1-40, tanpa duplikat (tak peka huruf besar/kecil); urutan dipertahankan; `[]` mengosongkan |
| `phone` | trim, 7-20 karakter, hanya angka/spasi/`+`/`-`/`.`/tanda kurung, minimal 7 digit, atau `null` |

Contoh:

```http
PATCH /api/admin/cv-settings
{ "cvLanguages": ["Indonesian", "English"], "phone": "<phone>" }
```
```json
{ "success": true, "data": { "cvSummary": "Ringkasan profil.", "cvLocation": "Kota, Negara", "cvLanguages": ["Indonesian", "English"], "phone": "<phone>" } }
```

Error: 401/403, 404 (baris `site_settings` tidak ada), 422 `details.<field>` (untuk item array: `cvLanguages.0`; PATCH kosong: `_`).

## 10. CV PDF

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

Contoh:

```bash
curl -OJ "$API/api/cv"                                   # publik
curl -OJ -b cookies.txt "$API/api/cv?variant=full"       # lengkap (admin)
```

Error (selalu JSON standar, tidak pernah PDF rusak berstatus 200). Rate limit juga berlaku untuk 422/401 karena dihitung per permintaan:

| Status | `code` | Keterangan |
|---|---|---|
| 401 / 403 | `UNAUTHORIZED` / `FORBIDDEN` | `variant=full` tanpa login / bukan admin |
| 409 | `CV_INCOMPLETE` | Field wajib kosong (`details.fields`: `header.fullName`, `header.location`, `header.email`, `summary`, `experience`) |
| 422 | `VALIDATION_ERROR` | Query tidak valid |
| 429 | `RATE_LIMITED` | Lebih dari `CV_RATE_LIMIT_MAX` (10) permintaan per IP per `CV_RATE_LIMIT_WINDOW_MINUTES` (10 menit); `Retry-After` dalam detik |
| 503 | `CV_BUSY` | Antrean render penuh (`CV_MAX_CONCURRENT_RENDERS` = 2 render aktif, `CV_MAX_QUEUE` = 10 menunggu); `Retry-After: 5` |
| 504 | `CV_RENDER_TIMEOUT` | Render melebihi `CV_RENDER_TIMEOUT_MS` (20 dtk) |
| 500 | `CV_RENDER_FAILED` | Chromium/font/template gagal; detail hanya di log server |

Frontend: tombol "Download CV" cukup tautan `<a href="{API}/api/cv" download>`; varian full dari admin memakai `fetch(..., { credentials: 'include' })` lalu blob (cookie lintas origin tidak ikut pada tautan biasa bila SameSite membatasi) dan membaca `X-CV-Pages`.

## 11. Health

`GET /health` (publik, tanpa prefix `/api`) -> 200 `{ "success": true, "data": { "status": "ok", "uptime": 12 } }` (`uptime` detik, bilangan bulat). Dipakai monitor uptime.

## 12. Catatan implementasi

- **Publik**: `routes/public.routes.js` -> `controllers/public.controller.js` -> `services/{project,blog,content}.service.js` -> `repositories/*.repository.js` (Prisma `select` eksplisit; service memetakan lagi lewat whitelist). Tes: `tests/public.test.js` (HTTP, fixture dari `seed/data`) dan `tests/public.db.test.js` (DB lokal; seed hanya dibaca, data tes di transaksi yang di-rollback).
- **Admin CRUD**: `routes/admin.routes.js` (guard per prefix) -> `controllers/admin.controller.js` -> `services/admin-{crud,content,blog}.service.js` -> `repositories/admin*.repository.js`; schema di `src/schemas/*.schema.js`, batas/allowlist di `src/schemas/limits.js`, kunci logo di `src/constants/tech-logos.js` (salinan daftar kunci `techLogos.js` frontend; dites sama). Tes: `tests/admin.schemas.test.js` (tanpa DB) dan `tests/admin.db.test.js` (portfolio_dev; data tes dibuat lewat API dan dihapus; tautan sosial dan pengaturan situs dites dengan repo palsu agar data seed tidak berubah).
- **Urut-ulang/toggle**: `routes/admin-quick.routes.js` -> `schemas/quick.schema.js` -> `services/admin-quick.service.js` -> `repositories/admin-quick.repository.js`. Tes: `tests/admin.quick.test.js` (urut-ulang yang sukses dites lewat repo yang dibatasi ke baris tes agar baris seed tak berubah).
- **CV PDF**: `routes/cv.routes.js` -> `controllers/cv.controller.js` -> `services/cv.service.js` (data, BE-9) + `services/cv-pdf.service.js` (Puppeteer). Satu browser dipakai ulang (lazy launch; relaunch otomatis bila crash), satu tab per permintaan yang selalu ditutup di `finally`. HTML tidak ditulis ke disk: halaman membuka URL virtual dan semua request dijawab lewat request interception (hanya dokumen dan tiga font Carlito yang dilayani, sisanya diblokir; JavaScript dimatikan). Render gagal bila Carlito tidak termuat (tanpa fallback font). Env opsional: lihat `.env.example` (`PUPPETEER_NO_SANDBOX=true` hanya bila host mewajibkan). Di belakang reverse proxy set `trust proxy` agar rate limit per IP memakai IP klien (BE-11). Tes: `tests/cv-pdf.test.js` (data palsu), `tests/cv-pdf.db.test.js` (portfolio_dev; `cv_summary` diubah sementara lalu dipulihkan), `tests/pdf-helpers.js` (ekstraksi teks via `pdfjs-dist`, dev-dependency).
- **Dokumen**: `tests/docs-coverage.test.js` membaca daftar route dari `src/routes/index.js` dan memeriksa tiap `METHOD /path` ada di Indeks endpoint (dan sebaliknya), serta bahwa `docs/api.md` dan `docs/auth.md` tidak memuat pola nomor telepon. Menambah route tanpa mendokumentasikannya membuat tes gagal; `GET /uploads/:uuid.webp` (berkas statis) didaftarkan manual di tes.
