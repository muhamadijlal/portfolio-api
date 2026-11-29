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
