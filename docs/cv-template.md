# Template CV (BE-10a)

Spesifikasi desain: `portfolio-v2/docs/design/cv-template.md` (UX-4). Kontrak data: `docs/database.md` bagian 9 (`CvData`).

## Berkas

- `templates/cv/render.js` — `renderCvHtml(cvData, { fontBaseUrl })` fungsi murni, mengembalikan dokumen HTML penuh (CSS inline, tanpa skrip). Melempar error bila field wajib kosong atau `variant` tidak valid.
- `templates/cv/style.css` — CSS (A4, `@page` margin 48/47/28/51 pt, Carlito, aturan `break-*`, orphans/widows). Komentar dibuang saat render.
- `templates/cv/fonts/` — Carlito Regular/Bold/Italic (SIL OFL 1.1, dari google/fonts `ofl/carlito`) + `OFL.txt`.
- `templates/cv/fixtures/sample-cv-data.js` — data palsu (`sampleCvPublic`, `sampleCvFull`, `FAKE_PHONE`).
- Tes: `tests/cv-template.test.js`.

## Untuk BE-10b (Puppeteer)

- Font: beri `fontBaseUrl` berupa URL `file://` absolut folder font berakhir `/` (mis. `pathToFileURL(fontsDir).href + "/"`). Default `fonts/` hanya berlaku bila HTML dimuat dari `templates/cv/`.
- `page.pdf({ preferCSSPageSize: true, printBackground: false })`; jangan set margin di Puppeteer. Tunggu `document.fonts.ready` dan gagalkan render bila `document.fonts.check('10pt Carlito')` salah (tanpa fallback font).
- Jika `setContent` dipakai dengan `file://` font, Chromium dari `about:blank` bisa memblokir file lokal; lebih aman tulis HTML ke berkas sementara di `templates/cv/` lalu `goto(file://...)`, atau gunakan request interception. Verifikasi di BE-10b.
- Judul metadata dokumen = `<title>` ("<fullName> – CV"); tidak memuat telepon. Pastikan metadata lain (subject/keywords) tidak diisi telepon pada varian publik.

## Perilaku

- Semua teks data di-escape; tautan GitHub hanya `https:`; telepon hanya dirender bila `variant === "full"` (varian public mengabaikan kunci `phone` meski ada).
- Section opsional kosong dibuang beserta judul dan garis. Periode: dash diikat NBSP.

## Penyusun data CV (BE-9)

- `src/services/cv.service.js` — `buildCvData({ variant }, db?)` (async, baca DB) dan `assembleCvData(raw, variant)` (murni, untuk tes). `src/repositories/cv.repository.js` membaca `site_settings`, `journey`, `projects`, `tech_stack`, `social_links` (github) dengan select eksplisit. Dipakai endpoint `GET /api/cv` (BE-10b, lihat `docs/api.md`). Generate saat diminta, tanpa cache.
- Filter: `is_active = true` dan `show_in_cv = true`. Urutan: journey `start_date` terbaru (seri: `sort_order`, `id`); proyek per `cv_section` (JMTO/PERSONAL/EARLIER) menurut `cv_sort_order`; skill grup tetap Backend, Frontend, Database, Tools menurut `cv_sort_order`; grup/section kosong dibuang.
- Periode string jadi: `MM/YYYY – MM/YYYY|Present` (en dash); pendidikan `YYYY – YYYY|Present`. Pendidikan: `major` = `title`, `gpa` dan `thesis` terpisah (awalan "GPA "/"Thesis & Journal:" dari template). Experience/Certification: `organization` = `place`, `location` null menjadi `""`.
- Proyek: `title` = `cv_title` (fallback `title`), `description` = `cv_description` (null menjadi `""`). Earlier: item string = `cv_title`, atau `"cv_title: cv_description"` bila deskripsi ada; `earlierProjects` tidak dibuat bila kosong; subjudul memakai default template.
- Telepon: varian `public` tidak membaca kolom `phone` dari DB dan objek tidak punya kunci `header.phone`; `full` menyertakan `phone` (kunci dilewati bila kosong). `github` hanya bila social link `github` aktif dan berskema https; `label` diturunkan dari href (tanpa `https://` dan slash akhir, mis. `github.com/muhamadijlal`), `url` = href lengkap.
- Field wajib kosong (`header.fullName`, `header.location`, `header.email`, `summary`, minimal 1 `experience`) → `AppError` 409 kode `CV_INCOMPLETE`, `details: { fields: [...] }`. `variant` tidak valid → 400.
- Tes: `tests/cv-data.test.js` (unit data palsu + seed `portfolio_dev` read-only; telepon asli hanya dibandingkan, tidak dicetak).
