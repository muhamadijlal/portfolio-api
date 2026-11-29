/**
 * @typedef {Object} Project
 * @property {string} id
 * @property {string} slug         - juga nama file gambar: /images/projects/<slug>.jpg
 * @property {string} title
 * @property {string} category
 * @property {"webapp"|"dashboard"|"integration"|"personal"} type
 * @property {string} year
 * @property {string} summary
 * @property {string[]} stack
 * @property {boolean} isFeatured
 * @property {"crimson"|"cobalt"|"sage"|"coral"|"sand"|"slate"} tone  - warna placeholder
 * @property {"sm"|"lg"} size      - ukuran kartu di grid "Selected Work"
 */

// Diambil dari CV + isi repo di D:/var/www/html. Tahun = commit pertama repo (TODO cek: Travoy Park).
// Urutan proyek ber-isFeatured menentukan susunan "Selected Work" di Home (berpasangan: kecil-besar, besar-kecil, ...).
/** @type {Project[]} */
export const projects = [
  { id: "p1", slug: "travoyhub-travoy-rest", title: "TravoyHub & Travoy Rest", category: "Web App · Back-office", type: "webapp", year: "2026", summary: "Back-office systems for the TMII LRT transit area and toll-road rest areas: parking, tenants, CCTV, EV charging, and ads.", stack: ["Laravel 12", "React 19", "Tailwind v4", "Zustand", "React Query", "MySQL"], isFeatured: true, tone: "coral", size: "sm" },
  { id: "p2", slug: "rams", title: "RAMS — Rest Area Monitoring", category: "Dashboard · Real-time monitoring", type: "dashboard", year: "2026", summary: "Real-time monitoring of rest-area facilities — parking slots, CCTV, EV charging, fuel stations, merchants — on maps and charts.", stack: ["Laravel 12", "React 19", "TanStack Query", "Leaflet", "ApexCharts", "HLS.js", "MariaDB"], isFeatured: true, tone: "cobalt", size: "lg" },
  { id: "p3", slug: "gate-sync-server", title: "Gate-to-Data-Center Sync", category: "Integration · Data sync", type: "integration", year: "2024", summary: "A sync server that moves transaction data from every toll and parking gate to the central data center, with signature validation.", stack: ["Python", "Java (Ant)", "MySQL"], isFeatured: true, tone: "slate", size: "lg" },
  { id: "p4", slug: "bridge-mr", title: "Bridge MR (Mobile Reader)", category: "Integration · Handheld parking", type: "integration", year: "2026", summary: "A Node.js bridge that lets officers record parking entry, checkout, payment, and exit from a handheld device, right in the queue.", stack: ["Node.js", "Express", "React", "Tailwind CSS", "shadcn/ui", "MySQL"], isFeatured: true, tone: "sage", size: "sm" },
  { id: "p5", slug: "tudos", title: "Tudos", category: "Personal · Project management", type: "personal", year: "2026", summary: "A Jira-style project and task manager with Kanban, timeline, notes, role-based access, and Excel/PDF reports.", stack: ["Express", "Prisma", "React 19", "Vite", "Tailwind v4", "MySQL"], isFeatured: true, tone: "sand", size: "sm" },
  { id: "p6", slug: "kartu-dinas", title: "Kartu Dinas", category: "Web App · Card management", type: "webapp", year: "2025", summary: "Service-card issuance for toll roads: requests, approvals, whitelist/blacklist distribution to gates, and expiry tracking.", stack: ["Node.js", "Express", "Sequelize", "React", "Python", "Docker", "GitLab CI"], isFeatured: true, tone: "crimson", size: "lg" },
  { id: "p7", slug: "travoypark", title: "Travoy Park", category: "Web App · Parking core", type: "webapp", year: "2024", summary: "The core parking web application — operational data tables and Excel reporting for parking areas.", stack: ["CodeIgniter", "Laravel", "MySQL", "GitLab CI"], isFeatured: false, tone: "crimson", size: "sm" },
  { id: "p8", slug: "tmii-dashboard", title: "TMII Dashboard", category: "Dashboard · Gate traffic", type: "dashboard", year: "2026", summary: "Visitor and gate-traffic dashboard for TMII: ticket types, daily trends, device status, and transaction recaps.", stack: ["Laravel", "MySQL", "JavaScript"], isFeatured: false, tone: "cobalt", size: "sm" },
  { id: "p9", slug: "face-recognition-dishub", title: "Face Recognition Dashboard", category: "Dashboard · Dishub", type: "dashboard", year: "2026", summary: "Admin dashboard for a face-recognition system: detection events, user and officer registration, and access roles.", stack: ["React", "Vite", "shadcn/ui", "Tailwind CSS"], isFeatured: false, tone: "slate", size: "sm" },
  { id: "p10", slug: "monitoring-apps", title: "Monitoring Apps", category: "Dashboard · Operations", type: "dashboard", year: "2025", summary: "Operations monitoring for parking areas: area status, parking dashboard, databases, services, and damage reports.", stack: ["React", "Vite", "shadcn/ui", "Laravel"], isFeatured: false, tone: "sage", size: "sm" },
  { id: "p11", slug: "sentiment-dashboard", title: "Sentiment Dashboard", category: "Dashboard · Analytics", type: "dashboard", year: "2026", summary: "A sentiment-analysis dashboard with a Laravel API backend and a React web app.", stack: ["Laravel", "React", "shadcn/ui", "Tailwind CSS"], isFeatured: false, tone: "coral", size: "sm" },
  { id: "p12", slug: "libsui", title: "libsui", category: "Personal · Component library", type: "personal", year: "2026", summary: "A React component library on Base UI primitives and Tailwind CSS, distributed shadcn-style with a Next.js docs site.", stack: ["React", "Base UI", "Tailwind v4", "Next.js"], isFeatured: false, tone: "sand", size: "sm" },
  { id: "p13", slug: "nodejs-starter-pack", title: "Node.js Starter Pack", category: "Personal · Open source", type: "personal", year: "2026", summary: "A production-ready REST API starter: Express 5, Prisma, zod, JWT auth, API docs, logging, tests, and AI coding rules.", stack: ["Node.js", "Express 5", "Prisma", "PostgreSQL", "zod", "Vitest"], isFeatured: false, tone: "slate", size: "sm" },
  { id: "p14", slug: "portfolio", title: "This portfolio", category: "Personal · Website", type: "personal", year: "2026", summary: "The website you're looking at — React, Tailwind CSS, scroll-driven motion, and Three.js.", stack: ["React", "Tailwind CSS", "Three.js"], isFeatured: false, tone: "mono", size: "sm" },
];

export const projectTypes = [
  { id: "all", label: "All" },
  { id: "webapp", label: "Web App" },
  { id: "dashboard", label: "Dashboard" },
  { id: "integration", label: "Integration" },
  { id: "personal", label: "Personal" },
];
