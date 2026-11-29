// Pengaman: skrip db:* hanya boleh berjalan ke DB lokal `portfolio_dev`.
// Membaca DATABASE_URL, menolak bila host bukan localhost/127.0.0.1 atau nama db bukan portfolio_dev.
// Tidak pernah mencetak password. Tidak membuka koneksi.
const raw = process.env.DATABASE_URL;
if (!raw) {
  console.error("DATABASE_URL belum diset (.env).");
  process.exit(1);
}
let url;
try {
  url = new URL(raw);
} catch {
  console.error("DATABASE_URL tidak valid.");
  process.exit(1);
}
const db = url.pathname.replace(/^\//, "");
const localHost = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname);
if (!localHost || db !== "portfolio_dev") {
  console.error(`DITOLAK: skrip ini hanya untuk localhost/portfolio_dev (terbaca host=${url.hostname}, db=${db}).`);
  process.exit(1);
}
