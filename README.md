# portfolio-api

Backend untuk situs portfolio (frontend di repo `portfolio-v2`): Express (JavaScript ESM), PostgreSQL, Prisma. Menyediakan API publik konten, API admin (CRUD, urut-ulang, upload gambar, pengaturan CV), autentikasi satu admin, dan generator CV PDF (Puppeteer) dari database.

Dokumentasi:

- `docs/api.md` — kontrak endpoint (indeks lengkap, format respons, validasi)
- `docs/auth.md` — autentikasi, cookie, CSRF, rate limit
- `docs/database.md` — skema, ERD, constraint, seed, kontrak data CV, verifikasi
- `docs/cv-template.md` — template CV (HTML/CSS) dan cara render

Rencana dan keputusan: `../portfolio-v2/docs/plan/admin-backend.md`.

Perintah dasar: `npm run dev` (server), `npm test`, `npm run db:status`. Konfigurasi dari `.env` (contoh: `.env.example`). Skrip `db:*` hanya berjalan ke database lokal `portfolio_dev`.

Panduan setup lengkap, deploy, dan operasi menyusul (TW-2).
