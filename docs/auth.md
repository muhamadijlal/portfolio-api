# Auth — kontrak endpoint (BE-2, BE-2b)

Format respons/error mengikuti `docs/api.md`. Semua request dari browser wajib `credentials: 'include'`.
Request pengubah data (POST/PUT/PATCH/DELETE) wajib header `X-Requested-With: XMLHttpRequest` dan `Origin` = `FRONTEND_URL` (CSRF, Q38), kalau tidak: 403 `CSRF_REJECTED`.

## Cookie

| Nama | Isi | Umur | Path | Atribut |
|---|---|---|---|---|
| `access_token` | JWT HS256 (`sub` = user id, `role`) | 15 menit | `/` | HttpOnly, SameSite=Lax, `Secure` di production |
| `refresh_token` | JWT HS256 (`sub`, `jti`) | 7 hari | `/api/auth` | sama |

Refresh token disimpan di DB hanya sebagai SHA-256 (`refresh_tokens.token_hash`). Frontend tidak pernah membaca token (httpOnly); cukup memanggil endpoint.

## Endpoint

| Method & path | Auth | Body | Sukses | Gagal |
|---|---|---|---|---|
| `POST /api/auth/login` | - | `{ email, password }` | 200 `{ user: { id, email, role } }` + set kedua cookie | 401 `UNAUTHORIZED` ("Email atau password salah", identik untuk email tak dikenal), 422, 429 `RATE_LIMITED` |
| `POST /api/auth/refresh` | cookie `refresh_token` | - | 200 `{ user }` + cookie baru (rotasi; token lama dicabut) | 401 (cookie dihapus) |
| `POST /api/auth/logout` | - | - | 200 `data: null`; refresh token dicabut, cookie dihapus (idempoten) | - |
| `GET /api/auth/me` | admin | - | 200 `{ user }` | 401, 403 |
| `POST /api/auth/change-password` | admin | `{ currentPassword, newPassword }` | 200 `data: null`; SEMUA refresh token user dicabut + cookie dihapus -> frontend kembali ke halaman login | 401, 422 (`currentPassword: ["Password lama salah"]`, `newPassword` lemah/sama dengan lama), 429 |

Body `.strict()`: field tak dikenal -> 422 `details.<field> = ["Field tidak dikenal"]`.
Password baru: 12-72 byte, harus beda dari yang lama. Email tidak peka huruf besar/kecil.

Alur frontend: panggil API; bila 401 pada route admin, coba `POST /api/auth/refresh` sekali, ulangi request; bila refresh 401 -> tampilkan dialog sesi berakhir.

## Memasang di route admin (BE-4 dst.)

```js
import { adminGuard } from '../middlewares/auth.middleware.js';
adminRoutes.use(adminGuard); // CSRF -> authenticate -> authorize('ADMIN'); mengisi req.user = { id, role }
```

## Rate limit

Login: maks `LOGIN_RATE_LIMIT_MAX` (default 10) percobaan GAGAL per IP per `LOGIN_RATE_LIMIT_WINDOW_MINUTES` (default 15); login sukses tidak dihitung. Ganti password memakai batas yang sama. Respons 429 menyertakan `Retry-After`. Di belakang reverse proxy (nginx) set `app.set('trust proxy', ...)` agar IP klien terbaca (belum dipasang; lihat catatan deploy).

## Env

`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`: wajib, min. 32 karakter, berbeda, bukan placeholder (validasi saat start). `JWT_ACCESS_EXPIRES_IN` (default `15m`), `JWT_REFRESH_EXPIRES_IN` (default `7d`), format `<angka><s|m|h|d>`.

## Reset password lewat CLI (BE-2b)

```
npm run admin:reset-password                          # prompt tersembunyi, ketik dua kali
ADMIN_NEW_PASSWORD='...' npm run admin:reset-password # non-interaktif
npm run admin:reset-password -- --email admin@domain  # bila akun lebih dari satu
```

Password tidak pernah dicetak. Semua refresh token user dicabut. Aturan password sama dengan ganti password. Skrip tidak dibungkus `assert-local-db` (juga dipakai di server); ia memakai `DATABASE_URL` dari `.env` di direktori tempat dijalankan.
