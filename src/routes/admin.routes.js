import { Router } from 'express';
import { createCrudController, createSiteController, metaController } from '../controllers/admin.controller.js';
import { adminGuard } from '../middlewares/auth.middleware.js';
import { createAdminQuickRoutes } from './admin-quick.routes.js';
import {
  blogCategorySchema, blogPostCreateSchema, blogPostQuerySchema, blogPostUpdateSchema,
} from '../schemas/blog.schema.js';
import { journeyCreateSchema, journeyUpdateSchema } from '../schemas/journey.schema.js';
import { principleCreateSchema, principleUpdateSchema } from '../schemas/principle.schema.js';
import { projectCreateSchema, projectUpdateSchema } from '../schemas/project.schema.js';
import { siteUpdateSchema, socialLinkCreateSchema, socialLinkUpdateSchema } from '../schemas/site.schema.js';
import { techStackCreateSchema, techStackUpdateSchema } from '../schemas/tech-stack.schema.js';
import { createBlogAdminService } from '../services/admin-blog.service.js';
import {
  createCategoryAdminService, createJourneyAdminService, createPrincipleAdminService, createProjectAdminService,
  createSiteAdminService, createSocialAdminService, createTechStackAdminService,
} from '../services/admin-content.service.js';

function crudRouter(c) {
  const r = Router();
  r.get('/', c.list);
  r.post('/', c.create);
  r.get('/:id', c.get);
  r.put('/:id', c.update); // penggantian penuh
  r.delete('/:id', c.remove);
  return r;
}

// Service disuntik agar bisa dites dengan repo palsu. Guard dipasang per prefix (bukan global)
// supaya route admin lain (upload, pengaturan CV) memasang guard-nya sendiri.
export function createAdminRoutes(s) {
  const r = Router();
  const mount = (path, router) => r.use(path, adminGuard, router);
  const crud = (service, createSchema, updateSchema, querySchema) =>
    crudRouter(createCrudController({ service, createSchema, updateSchema, querySchema }));

  r.use(createAdminQuickRoutes(s.quick)); // BE-5: order + toggle, sebelum CRUD
  mount('/meta', Router().get('/', metaController.get));
  mount('/projects', crud(s.projects, projectCreateSchema, projectUpdateSchema));
  mount('/tech-stack', crud(s.techStack, techStackCreateSchema, techStackUpdateSchema));
  mount('/journey', crud(s.journey, journeyCreateSchema, journeyUpdateSchema));
  mount('/principles', crud(s.principles, principleCreateSchema, principleUpdateSchema));
  mount('/blog-categories', crud(s.blogCategories, blogCategorySchema, blogCategorySchema));
  mount('/blog-posts', crud(s.blogPosts, blogPostCreateSchema, blogPostUpdateSchema, blogPostQuerySchema));
  mount('/social-links', crud(s.socialLinks, socialLinkCreateSchema, socialLinkUpdateSchema));

  const site = createSiteController({ service: s.site, updateSchema: siteUpdateSchema });
  mount('/site-settings', Router().get('/', site.get).patch('/', site.update));
  return r;
}

export const adminRoutes = createAdminRoutes({
  projects: createProjectAdminService(),
  techStack: createTechStackAdminService(),
  journey: createJourneyAdminService(),
  principles: createPrincipleAdminService(),
  blogCategories: createCategoryAdminService(),
  blogPosts: createBlogAdminService(),
  socialLinks: createSocialAdminService(),
  site: createSiteAdminService(),
});
