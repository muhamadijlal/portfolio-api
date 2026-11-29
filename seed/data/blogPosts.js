/**
 * @typedef {Object} BlogPost
 * @property {string} id
 * @property {string} slug
 * @property {string} title
 * @property {string} excerpt
 * @property {string} category
 * @property {string} publishedAt
 * @property {number} readingMinutes
 * @property {"crimson"|"cobalt"|"sage"|"coral"|"sand"|"slate"} tone
 */

// TODO: judul masih contoh — ganti dengan tulisan aslimu.
/** @type {BlogPost[]} */
export const blogPosts = [
  { id: "b1", slug: "rest-api-ramah-frontend", title: "Designing REST APIs that don't confuse your frontend", excerpt: "Consistent endpoint naming, error formats, and pagination.", category: "Backend", publishedAt: "[date]", readingMinutes: 8, tone: "cobalt" },
  { id: "b2", slug: "struktur-folder-react", title: "A React folder structure I don't get lost in", excerpt: "The feature-based pattern and service layer I use every day.", category: "Frontend", publishedAt: "[date]", readingMinutes: 6, tone: "sage" },
  { id: "b3", slug: "self-hosting-vps", title: "Self-hosting on a cheap VPS without the drama", excerpt: "Nginx, SSL, and automatic backups.", category: "DevOps", publishedAt: "[date]", readingMinutes: 10, tone: "coral" },
  { id: "b4", slug: "event-loop-nodejs", title: "The Node.js event loop for humans", excerpt: "Why async code sometimes runs in a surprising order.", category: "Backend", publishedAt: "[date]", readingMinutes: 7, tone: "sand" },
];
