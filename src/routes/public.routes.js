import { Router } from 'express';
import { createPublicController } from '../controllers/public.controller.js';
import { blogService } from '../services/blog.service.js';
import { contentService } from '../services/content.service.js';
import { projectService } from '../services/project.service.js';

// Hanya GET. Service disuntik agar bisa dites tanpa database.
export function createPublicRoutes(services) {
  const c = createPublicController(services);
  const r = Router();
  r.get('/projects', c.listProjects);
  r.get('/projects/types', c.projectTypes); // sebelum :slug
  r.get('/projects/:slug', c.getProject);
  r.get('/blog', c.listPosts);
  r.get('/blog/categories', c.blogCategories); // sebelum :slug
  r.get('/blog/:slug', c.getPost);
  r.get('/about', c.about);
  r.get('/tech-stack', c.techStack);
  r.get('/journey', c.journey);
  r.get('/principles', c.principles);
  r.get('/site-settings', c.siteSettings);
  return r;
}

export const publicRoutes = createPublicRoutes({
  projects: projectService,
  blog: blogService,
  content: contentService,
});
