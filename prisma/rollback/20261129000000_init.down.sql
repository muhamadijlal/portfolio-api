-- ROLLBACK manual untuk migration 20261129000000_init. Prisma tidak punya "down".
-- HANYA untuk DB lokal `portfolio_dev`. Menghapus SEMUA tabel dan data. Jalankan manual (psql), bukan oleh Prisma.
-- Setelah itu hapus baris migrasi dari tabel "_prisma_migrations" bila ingin menjalankan ulang.
DROP TABLE IF EXISTS "blog_posts", "blog_categories", "principles", "journey", "tech_stack",
  "projects", "social_links", "site_settings", "refresh_tokens", "users" CASCADE;
DROP TYPE IF EXISTS "CvSkillGroup", "CvProjectSection", "JourneyKind", "CardSize", "Tone", "ProjectType", "Role";
