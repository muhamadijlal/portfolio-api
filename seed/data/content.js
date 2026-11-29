/** Konten statis halaman Home. Ganti teksnya sesuai kamu. */

export const about = {
  // Bagian di dalam **...** ditampilkan tebal (kalimat penting), sisanya tipis.
  text: "I'm Haidar, a **fullstack web developer** with **3+ years** of experience. At Jasamarga Tollroad Operator I build **monitoring dashboards**, **parking systems**, and **data-sync services** for toll roads and rest areas — from the database and API to the final interface, always with **attention to detail**.",
};

// `logo` = kunci di src/constants/techLogos.js
export const techStack = [
  { name: "Laravel", logo: "laravel" },
  { name: "PHP", logo: "php" },
  { name: "Node.js", logo: "nodejs" },
  { name: "Express", logo: "express" },
  { name: "React", logo: "react" },
  { name: "Vue.js", logo: "vue" },
  { name: "Vite", logo: "vite" },
  { name: "Tailwind CSS", logo: "tailwindcss" },
  { name: "shadcn/ui", logo: "shadcnui" },
  { name: "PostgreSQL", logo: "postgresql" },
  { name: "MySQL", logo: "mysql" },
  { name: "Python", logo: "python" },
  { name: "Docker", logo: "docker" },
  { name: "Git", logo: "git" },
  { name: "GitLab CI", logo: "gitlab" },
];

// Sesuai CV (urut terbaru → terlama).
export const journey = [
  { id: "j1", kind: "Work", period: "04/2024 — Present", title: "IT Consultant / Fullstack Web Developer", place: "PT Jasamarga Tollroad Operator (JMTO)", isCurrent: true },
  { id: "j2", kind: "Work", period: "03/2023 — 04/2024", title: "Fullstack Web Developer", place: "Galuh Citarum", isCurrent: false },
  { id: "j3", kind: "Certification", period: "09/2021 — 10/2021", title: "Junior Web Developer Certification", place: "BPPTIK Kominfo · Bekasi", isCurrent: false },
  { id: "j4", kind: "Work", period: "10/2020 — 10/2021", title: "Junior Web Developer", place: "Universitas Buana Perjuangan Karawang", isCurrent: false },
  { id: "j5", kind: "Education", period: "2018 — 2022", title: "Informatics Engineering · GPA 3.70", place: "Universitas Buana Perjuangan Karawang", isCurrent: false },
];

// Prinsip kerja di section "How I work". TODO: sesuaikan dengan cara kerjamu.
export const principles = [
  { id: "01", title: "Understand before building", body: "I start by learning how people actually work today, so the app solves the real problem — not the one I assumed." },
  { id: "02", title: "Clean code, clear structure", body: "Readable code and predictable folders, so the next developer — often future me — can move fast without fear." },
  { id: "03", title: "Ship small, ship often", body: "Small releases you can try right away beat one big launch. Feedback comes early, and so do the fixes." },
  { id: "04", title: "Communicate clearly", body: "Regular updates, honest estimates, and plain-language explanations. No surprises at the end." },
];
