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
