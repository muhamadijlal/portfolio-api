import { createReorderRepository, createToggleRepository } from '../repositories/admin-quick.repository.js';
import { AppError } from '../utils/app-error.js';
import { createBlogAdminService } from './admin-blog.service.js';
import {
  createJourneyAdminService, createPrincipleAdminService, createProjectAdminService,
  createSocialAdminService, createTechStackAdminService,
} from './admin-content.service.js';
import { guardDb } from './admin-crud.service.js';

// ---------------------------------------------------------------- urut-ulang
// Himpunan id harus SAMA PERSIS dengan himpunan baris pada lensa/kelompok:
// id asing -> 422 (ids.<i>); baris yang belum disertakan -> 409 (daftar klien usang, muat ulang).
function verifier(ids, label) {
  return (current) => {
    const unknown = {};
    ids.forEach((id, i) => {
      if (!current.has(id)) unknown[`ids.${i}`] = [`Id ${id} tidak ada pada ${label}`];
    });
    if (Object.keys(unknown).length) throw AppError.validation(unknown);
    const given = new Set(ids);
    const missing = [...current].filter((id) => !given.has(id)).sort((a, b) => a - b);
    if (missing.length) {
      throw AppError.conflict(`Daftar urutan tidak lengkap untuk ${label}; muat ulang daftar lalu coba lagi`, {
        ids: [`Id belum disertakan: ${missing.join(', ')}`],
      });
    }
  };
}

export function createReorderService(repo, planFor) {
  return {
    // planFor(input) -> { where, field, label }
    async reorder(input) {
      const { where, field, label } = planFor(input);
      await guardDb(() => repo.reorder({ where, field, ids: input.ids, verify: verifier(input.ids, label) }));
      return { lens: input.lens ?? null, ids: input.ids };
    },
  };
}

export const projectReorderPlan = (i) =>
  i.lens === 'site'
    ? { where: { showInSite: true }, field: 'sortOrder', label: 'proyek lensa situs' }
    : { where: { showInCv: true, cvSection: i.cvSection }, field: 'cvSortOrder', label: `proyek CV bagian ${i.cvSection}` };
export const techStackReorderPlan = (i) =>
  i.lens === 'site'
    ? { where: { showInSite: true }, field: 'sortOrder', label: 'tech stack lensa situs' }
    : { where: { showInCv: true, cvGroup: i.cvGroup }, field: 'cvSortOrder', label: `tech stack CV grup ${i.cvGroup}` };
export const allRowsPlan = (label) => () => ({ where: {}, field: 'sortOrder', label });

// ---------------------------------------------------------------- toggle
// rules(next, current) -> { field: [pesan] } untuk status SETELAH patch; meniru CHECK DB agar 422 per field.
export function createToggleService({ repo, entity, rules, extraData }) {
  return {
    async toggle(id, patch) {
      const current = await repo.findById(id);
      if (!current) throw AppError.notFound();
      const next = { ...current, ...patch };
      const details = rules(next, current, patch);
      if (Object.keys(details).length) throw AppError.validation(details);
      await guardDb(() => repo.update(id, { ...patch, ...extraData?.(next, current, patch) }));
      return entity.get(id);
    },
  };
}

const need = (d, next, field, msg) => {
  if (next[field] === null || next[field] === undefined || next[field] === '') d[field] = [msg];
};

const projectRules = (n, _c, patch) => {
  const d = {};
  if (!n.showInSite && !n.showInCv) d.showInCv = ['Proyek harus tampil di situs, di CV, atau keduanya'];
  if (n.isFeatured && !n.showInSite) d.isFeatured = ['Featured hanya untuk proyek yang tampil di situs'];
  if (n.showInCv && 'showInCv' in patch) {
    for (const [f, label] of [['cvSection', 'Bagian CV'], ['cvTitle', 'Judul CV']]) {
      if (n[f] === null) d[f] = [`${label} wajib diisi sebelum proyek ditampilkan di CV`];
    }
  }
  return d;
};
const techRules = (n, _c, patch) => {
  const d = {};
  if (!n.showInSite && !n.showInCv) d.showInCv = ['Baris harus tampil di situs, di CV, atau keduanya'];
  if (n.showInCv && 'showInCv' in patch) {
    need(d, n, 'cvGroup', 'Grup CV wajib diisi sebelum baris ditampilkan di CV');
    need(d, n, 'cvRowText', 'Teks baris CV wajib diisi sebelum baris ditampilkan di CV');
  }
  return d;
};
const blogRules = (n) => {
  const d = {};
  if (n.isActive && !(Array.isArray(n.content) && n.content.length > 0)) {
    d.content = ['Artikel yang aktif harus punya minimal satu blok'];
  }
  return d;
};

// reorderOptions(model) -> opsi repo urut-ulang; hanya dipakai tes (membatasi baris / menyuntik kegagalan).
export function createQuickServices({ reorderOptions } = {}) {
  const reorder = (model, plan) => createReorderService(createReorderRepository(model, reorderOptions?.(model)), plan);
  const tog = (model, entity, rules, opts = {}) =>
    createToggleService({ repo: createToggleRepository(model, opts.repo), entity, rules: rules ?? (() => ({})), extraData: opts.extraData });
  return {
    reorder: {
      projects: reorder('project', projectReorderPlan),
      techStack: reorder('techStack', techStackReorderPlan),
      journey: reorder('journeyEntry', allRowsPlan('daftar journey')),
      principles: reorder('principle', allRowsPlan('daftar prinsip')),
      socialLinks: reorder('socialLink', allRowsPlan('daftar tautan sosial')),
    },
    toggle: {
      projects: tog('project', createProjectAdminService(), projectRules),
      techStack: tog('techStack', createTechStackAdminService(), techRules),
      journey: tog('journeyEntry', createJourneyAdminService()),
      principles: tog('principle', createPrincipleAdminService()),
      socialLinks: tog('socialLink', createSocialAdminService()),
      // published_at otomatis saat pertama kali aktif (CHECK DB: aktif wajib punya published_at); tak pernah dikosongkan.
      blogPosts: tog('blogPost', createBlogAdminService(), blogRules, {
        extraData: (n, c, p) => (p.isActive && !c.publishedAt ? { publishedAt: new Date() } : {}),
      }),
    },
  };
}
