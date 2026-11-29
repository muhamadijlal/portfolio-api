-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN');

-- CreateEnum
CREATE TYPE "ProjectType" AS ENUM ('webapp', 'dashboard', 'integration', 'personal');

-- CreateEnum
CREATE TYPE "Tone" AS ENUM ('crimson', 'cobalt', 'sage', 'coral', 'sand', 'slate', 'mono');

-- CreateEnum
CREATE TYPE "CardSize" AS ENUM ('sm', 'lg');

-- CreateEnum
CREATE TYPE "JourneyKind" AS ENUM ('Work', 'Certification', 'Education');

-- CreateEnum
CREATE TYPE "CvProjectSection" AS ENUM ('JMTO', 'PERSONAL', 'EARLIER');

-- CreateEnum
CREATE TYPE "CvSkillGroup" AS ENUM ('BACKEND', 'FRONTEND', 'DATABASE', 'TOOLS');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'ADMIN',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "site_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "brand" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "roles" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "location" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "hero_bio" TEXT NOT NULL,
    "about_text" TEXT NOT NULL,
    "portrait" TEXT,
    "portrait_light" TEXT,
    "phone" TEXT,
    "cv_summary" TEXT,
    "cv_location" TEXT,
    "cv_languages" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "site_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_links" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "href" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "social_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projects" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT,
    "category" TEXT,
    "type" "ProjectType",
    "year" TEXT,
    "summary" TEXT,
    "stack" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "tone" "Tone" NOT NULL DEFAULT 'slate',
    "size" "CardSize" NOT NULL DEFAULT 'sm',
    "role" TEXT,
    "overview" TEXT,
    "challenge" TEXT,
    "solution" TEXT,
    "highlights" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "links" JSONB NOT NULL DEFAULT '[]',
    "image" TEXT,
    "gallery" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "show_in_site" BOOLEAN NOT NULL DEFAULT true,
    "show_in_cv" BOOLEAN NOT NULL DEFAULT false,
    "cv_section" "CvProjectSection",
    "cv_title" TEXT,
    "cv_description" TEXT,
    "cv_sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tech_stack" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "logo" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "show_in_site" BOOLEAN NOT NULL DEFAULT true,
    "show_in_cv" BOOLEAN NOT NULL DEFAULT false,
    "cv_group" "CvSkillGroup",
    "cv_row_label" TEXT,
    "cv_row_text" TEXT,
    "cv_sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tech_stack_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journey" (
    "id" SERIAL NOT NULL,
    "kind" "JourneyKind" NOT NULL,
    "title" TEXT NOT NULL,
    "place" TEXT NOT NULL,
    "location" TEXT,
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "gpa" TEXT,
    "thesis" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "show_in_cv" BOOLEAN NOT NULL DEFAULT false,
    "cv_details" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "journey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "principles" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "principles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blog_categories" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "blog_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blog_posts" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "excerpt" TEXT NOT NULL,
    "category_id" INTEGER NOT NULL,
    "tone" "Tone" NOT NULL DEFAULT 'slate',
    "cover_image" TEXT,
    "content" JSONB NOT NULL DEFAULT '[]',
    "reading_minutes" INTEGER NOT NULL DEFAULT 1,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "blog_posts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_expires_at_idx" ON "refresh_tokens"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "social_links_key_key" ON "social_links"("key");

-- CreateIndex
CREATE INDEX "social_links_is_active_sort_order_idx" ON "social_links"("is_active", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "projects_slug_key" ON "projects"("slug");

-- CreateIndex
CREATE INDEX "projects_is_active_show_in_site_sort_order_idx" ON "projects"("is_active", "show_in_site", "sort_order");

-- CreateIndex
CREATE INDEX "projects_is_featured_idx" ON "projects"("is_featured");

-- CreateIndex
CREATE INDEX "projects_type_idx" ON "projects"("type");

-- CreateIndex
CREATE INDEX "projects_is_active_show_in_cv_cv_section_cv_sort_order_idx" ON "projects"("is_active", "show_in_cv", "cv_section", "cv_sort_order");

-- CreateIndex
CREATE INDEX "tech_stack_is_active_show_in_site_sort_order_idx" ON "tech_stack"("is_active", "show_in_site", "sort_order");

-- CreateIndex
CREATE INDEX "tech_stack_is_active_show_in_cv_cv_group_cv_sort_order_idx" ON "tech_stack"("is_active", "show_in_cv", "cv_group", "cv_sort_order");

-- CreateIndex
CREATE INDEX "journey_is_active_sort_order_idx" ON "journey"("is_active", "sort_order");

-- CreateIndex
CREATE INDEX "journey_is_active_show_in_cv_kind_start_date_idx" ON "journey"("is_active", "show_in_cv", "kind", "start_date");

-- CreateIndex
CREATE INDEX "principles_is_active_sort_order_idx" ON "principles"("is_active", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "blog_categories_name_key" ON "blog_categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "blog_categories_slug_key" ON "blog_categories"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "blog_posts_slug_key" ON "blog_posts"("slug");

-- CreateIndex
CREATE INDEX "blog_posts_is_active_published_at_idx" ON "blog_posts"("is_active", "published_at" DESC);

-- CreateIndex
CREATE INDEX "blog_posts_category_id_idx" ON "blog_posts"("category_id");

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blog_posts" ADD CONSTRAINT "blog_posts_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "blog_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- =====================================================================
-- SQL MANUAL (DB-2): CHECK constraint dan singleton.
-- Prisma tidak bisa mengungkapkan ini. Ditulis tangan, disinkronkan dengan
-- docs/database.md bagian 6. JANGAN dihapus saat `prisma migrate dev`
-- membuat migration berikutnya; migration baru yang mengubah kolom terkait
-- harus ikut memperbarui constraint di bawah.
-- Berisi struktur saja: tidak ada data, kredensial, atau rahasia.
-- =====================================================================

-- site_settings: singleton, hanya boleh ada satu baris dengan id = 1.
ALTER TABLE "site_settings"
  ADD CONSTRAINT "chk_site_settings_singleton" CHECK ("id" = 1);

-- projects
-- Baris situs (show_in_site) harus lengkap; baris khusus-CV boleh ringkas.
ALTER TABLE "projects"
  ADD CONSTRAINT "chk_projects_site_complete" CHECK (
    NOT "show_in_site" OR (
      "slug" IS NOT NULL AND "category" IS NOT NULL AND "type" IS NOT NULL
      AND "year" IS NOT NULL AND "summary" IS NOT NULL
    )
  );
-- Baris CV harus punya bagian dan judul (cv_description boleh kosong).
ALTER TABLE "projects"
  ADD CONSTRAINT "chk_projects_cv_complete" CHECK (
    NOT "show_in_cv" OR ("cv_section" IS NOT NULL AND "cv_title" IS NOT NULL)
  );
-- Baris yang tidak tampil di mana pun tidak boleh ada.
ALTER TABLE "projects"
  ADD CONSTRAINT "chk_projects_visible_somewhere" CHECK ("show_in_site" OR "show_in_cv");
ALTER TABLE "projects"
  ADD CONSTRAINT "chk_projects_links_array" CHECK (jsonb_typeof("links") = 'array');
ALTER TABLE "projects"
  ADD CONSTRAINT "chk_projects_slug_format" CHECK ("slug" IS NULL OR "slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

-- tech_stack
ALTER TABLE "tech_stack"
  ADD CONSTRAINT "chk_tech_stack_site_complete" CHECK (NOT "show_in_site" OR "logo" IS NOT NULL);
ALTER TABLE "tech_stack"
  ADD CONSTRAINT "chk_tech_stack_cv_complete" CHECK (
    NOT "show_in_cv" OR ("cv_group" IS NOT NULL AND "cv_row_text" IS NOT NULL)
  );
ALTER TABLE "tech_stack"
  ADD CONSTRAINT "chk_tech_stack_visible_somewhere" CHECK ("show_in_site" OR "show_in_cv");

-- journey
ALTER TABLE "journey"
  ADD CONSTRAINT "chk_journey_date_order" CHECK ("end_date" IS NULL OR "end_date" >= "start_date");
-- Presisi bulan (Q34): selalu tanggal 1.
ALTER TABLE "journey"
  ADD CONSTRAINT "chk_journey_first_of_month" CHECK (
    EXTRACT(DAY FROM "start_date") = 1
    AND ("end_date" IS NULL OR EXTRACT(DAY FROM "end_date") = 1)
  );

-- blog_posts
ALTER TABLE "blog_posts"
  ADD CONSTRAINT "chk_blog_posts_active_has_published_at" CHECK (NOT "is_active" OR "published_at" IS NOT NULL);
ALTER TABLE "blog_posts"
  ADD CONSTRAINT "chk_blog_posts_content_array" CHECK (jsonb_typeof("content") = 'array');
ALTER TABLE "blog_posts"
  ADD CONSTRAINT "chk_blog_posts_reading_minutes" CHECK ("reading_minutes" >= 1);
ALTER TABLE "blog_posts"
  ADD CONSTRAINT "chk_blog_posts_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

-- blog_categories
ALTER TABLE "blog_categories"
  ADD CONSTRAINT "chk_blog_categories_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
