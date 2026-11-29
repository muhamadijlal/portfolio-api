import { Router } from 'express';
import { parseId } from '../controllers/admin.controller.js';
import { adminGuard } from '../middlewares/auth.middleware.js';
import {
  activeToggleSchema, journeyToggleSchema, projectReorderSchema, projectToggleSchema, simpleReorderSchema,
  techStackReorderSchema, techStackToggleSchema,
} from '../schemas/quick.schema.js';
import { createQuickServices } from '../services/admin-quick.service.js';
import { ok } from '../utils/response.js';
import { parseWith } from '../utils/validate.js';

// BE-5: PUT /<entitas>/order (urut-ulang batch atomik) dan PATCH /<entitas>/:id (toggle ringan).
// Guard dipasang per route; router ini dipasang SEBELUM CRUD agar "order" tidak dibaca sebagai :id.
export function createAdminQuickRoutes(q = createQuickServices()) {
  const r = Router();
  const entity = (path, key, { reorderSchema, toggleSchema }) => {
    if (reorderSchema) {
      r.put(`/${path}/order`, adminGuard, async (req, res) => ok(res, await q.reorder[key].reorder(parseWith(reorderSchema, req.body))));
    }
    r.patch(`/${path}/:id`, adminGuard, async (req, res) => {
      const id = parseId(req.params.id);
      ok(res, await q.toggle[key].toggle(id, parseWith(toggleSchema, req.body)));
    });
  };
  entity('projects', 'projects', { reorderSchema: projectReorderSchema, toggleSchema: projectToggleSchema });
  entity('tech-stack', 'techStack', { reorderSchema: techStackReorderSchema, toggleSchema: techStackToggleSchema });
  entity('journey', 'journey', { reorderSchema: simpleReorderSchema, toggleSchema: journeyToggleSchema });
  entity('principles', 'principles', { reorderSchema: simpleReorderSchema, toggleSchema: activeToggleSchema });
  entity('social-links', 'socialLinks', { reorderSchema: simpleReorderSchema, toggleSchema: activeToggleSchema });
  entity('blog-posts', 'blogPosts', { toggleSchema: activeToggleSchema });
  return r;
}
