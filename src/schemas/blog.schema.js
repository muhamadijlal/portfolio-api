import { z } from 'zod';
import { contentSchema } from './blog-block.schema.js';
import { LIMITS, TONE_VALUES } from './limits.js';
import {
  bool, boolDefault, enumOf, intId, issue, line, multiline, optUploadUrl, slug, strictObject,
} from './common.js';

const P = LIMITS.blogPost;
const C = LIMITS.blogCategory;

export function blogPostSchema({ requireActive }) {
  return strictObject({
    slug: slug(P.slug),
    title: line(P.title),
    excerpt: multiline(P.excerpt),
    categoryId: intId,
    tone: enumOf(TONE_VALUES).default('slate'),
    coverImage: optUploadUrl,
    content: contentSchema.default([]),
    isActive: requireActive ? bool : boolDefault(false),
  }).superRefine((v, ctx) => {
    if (v.isActive && v.content.length === 0) issue(ctx, 'content', 'Artikel yang aktif harus punya minimal satu blok');
  });
}
export const blogPostCreateSchema = blogPostSchema({ requireActive: false });
export const blogPostUpdateSchema = blogPostSchema({ requireActive: true });

// GET /blog-posts?categoryId=
export const blogPostQuerySchema = z
  .object({ categoryId: z.coerce.number().int().positive().max(2147483647).optional() }, { error: 'Query tidak valid' })
  .strict();

export const blogCategorySchema = strictObject({ name: line(C.name), slug: slug(C.slug) });
