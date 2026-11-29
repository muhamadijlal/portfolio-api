// Batas panjang/jumlah, satu sumber untuk schema Zod DAN endpoint GET /api/admin/meta
// (frontend menampilkan hitung karakter dari sini, bukan menebak).
export const LIMITS = Object.freeze({
  project: {
    title: 120, slug: 100, category: 60, year: 20, summary: 400,
    stackItem: 40, stackMax: 15,
    role: 120, overview: 1500, challenge: 1500, solution: 2000,
    highlightItem: 300, highlightsMax: 10,
    linkLabel: 60, linkHref: 500, linksMax: 10,
    cvTitle: 150, cvDescription: 1200,
  },
  techStack: { name: 60, cvRowLabel: 40, cvRowText: 400 },
  journey: { title: 120, place: 120, location: 100, gpa: 20, thesis: 300, cvDetailItem: 300, cvDetailsMax: 8 },
  principle: { title: 80, body: 600 },
  site: {
    brand: 40, fullName: 80, role: 80, roleItem: 80, rolesMax: 6, location: 80,
    email: 254, heroBio: 400, aboutText: 2000,
  },
  socialLink: { label: 40, href: 500 },
  blogCategory: { name: 40, slug: 60 },
  blogPost: { title: 150, slug: 100, excerpt: 300 },
  blog: {
    maxBlocks: 100,
    textBlock: 4000, // p
    headingBlock: 150, // h2, h3
    quoteBlock: 1000,
    listItem: 500, listItemsMax: 30,
    codeBlock: 10000,
    imageAlt: 200, imageCaption: 200,
    marksMax: 100, // marks inline per blok p/quote atau per item list
    linkHref: 2048, // href mark link (https saja)
    maxContentChars: 80000, // total JSON isi artikel (termasuk marks); di bawah BODY_LIMIT default 100kb
  },
});

export const CODE_LANGS = Object.freeze([
  { value: 'text', label: 'Teks polos' },
  { value: 'bash', label: 'Bash / shell' },
  { value: 'js', label: 'JavaScript' },
  { value: 'jsx', label: 'JSX' },
  { value: 'json', label: 'JSON' },
  { value: 'http', label: 'HTTP' },
  { value: 'nginx', label: 'Nginx' },
  { value: 'sql', label: 'SQL' },
  { value: 'yaml', label: 'YAML' },
  { value: 'html', label: 'HTML' },
  { value: 'css', label: 'CSS' },
]);
export const CODE_LANG_VALUES = CODE_LANGS.map((l) => l.value);

export const PROJECT_TYPE_VALUES = ['webapp', 'dashboard', 'integration', 'personal'];
export const TONE_VALUES = ['crimson', 'cobalt', 'sage', 'coral', 'sand', 'slate', 'mono'];
export const SIZE_VALUES = ['sm', 'lg'];
export const JOURNEY_KIND_VALUES = ['Work', 'Certification', 'Education'];
export const CV_SECTION_VALUES = ['JMTO', 'PERSONAL', 'EARLIER'];
export const CV_GROUP_VALUES = ['BACKEND', 'FRONTEND', 'DATABASE', 'TOOLS'];
export const SOCIAL_KEY_VALUES = ['linkedin', 'github', 'email'];
