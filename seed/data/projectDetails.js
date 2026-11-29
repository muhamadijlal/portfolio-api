/**
 * Isi halaman detail proyek, dipisah dari projects.js supaya daftar proyek tetap ringkas.
 * Kunci = slug proyek. Gambar galeri: /images/projects/<slug>-1.jpg dan <slug>-2.jpg.
 *
 * @typedef {Object} ProjectDetail
 * @property {string} role
 * @property {string} overview
 * @property {string} challenge
 * @property {string} solution
 * @property {string[]} highlights
 * @property {{ label: string, href: string }[]} [links]
 */

// Ditulis dari CV + README/struktur repo masing-masing proyek di D:/var/www/html.
// Detail internal (IP, kredensial, nama tabel sensitif) sengaja tidak dicantumkan.
/** @type {Record<string, ProjectDetail>} */
export const projectDetails = {
  rams: {
    role: "Fullstack developer",
    overview: "RAMS (Rest Area Monitoring System) monitors toll-road rest-area facilities in real time — parking slots, CCTV, EV charging stations (SPKLU), fuel stations, mosques, merchants, and ATMs — grouped by region and by rest area.",
    challenge: "Every rest area has a different mix of facilities, each with its own data: parking capacity per zone and vehicle type, charging connectors by type and power, fuel nozzles, merchant transactions, and live CCTV. Operators needed one place to see all of it, per region and per rest area.",
    solution: "I modeled every facility type under a single facility umbrella linked to its rest area and region, exposed it through a Laravel 12 REST API with Sanctum auth and Spatie role permissions, and built a React 19 dashboard with maps (Leaflet), charts (ApexCharts), live CCTV streams (HLS.js), data tables, and Excel export. Traffic and revenue are rolled up into daily aggregates for fast charts.",
    highlights: ["Map of rest areas & facilities", "Parking slot capacity per zone", "Live CCTV streams (HLS)", "EV charging & fuel nozzle status", "Daily traffic & revenue charts", "Role-based access & Excel export"],
  },
  "travoyhub-travoy-rest": {
    role: "Fullstack developer",
    overview: "TravoyHub is the back-office system for the TMII LRT transit area, which combines a mall and a hospital in one district. Travoy Rest is its sibling for toll-road rest areas. Both cover parking, tenants and merchants, CCTV, EV charging, advertising, and dashboards.",
    challenge: "The two products share most of their operations but differ in business rules — especially tenant partnership schemes, where some tenants pay rent and others share revenue. Reports had to stay correct for both models.",
    solution: "Both apps were built on the RAMS foundation: a Laravel 12 backend organized as Controller → Service → Repository with Sanctum and Spatie Permission, and a React 19 admin panel (Vite, Tailwind v4, Zustand, React Query) organized as Service → Hook → Component. Shared modules stay identical while partnership and revenue logic lives in dedicated services.",
    highlights: ["Parking & tenant management", "Rent vs revenue-share schemes", "CCTV & EV charging modules", "Advertisement management", "Operational dashboards", "Role-based admin panel"],
  },
  "gate-sync-server": {
    role: "Backend / integration developer",
    overview: "A synchronization server (SMT Parkir Sync & Lattol SMT Realtime) that distributes transaction data from every toll and parking gate to the central data center, with signature validation and sync-status tracking.",
    challenge: "The original sync ran as a Java service whose behaviour other systems depended on — including its edge cases. Any rewrite had to produce exactly the same results, row for row, while being easier to run and maintain.",
    solution: "I ported the service to a Python CLI that picks up unsynced transactions, validates each signature, writes valid ones to the realtime table, and marks every row as synced or invalid. It runs continuously or once per schedule (Task Scheduler / cron), ships with a connection self-test and unit tests, and documents every place where it intentionally mirrors the Java behaviour. I also maintained the Java (Ant) toll application for ATT report maintenance, including AGS-KTS e-toll report queries.",
    highlights: ["Java → Python port, 1:1 behaviour", "Signature validation per transaction", "Sync status tracking", "Continuous or scheduled runs", "Connection self-test & unit tests", "Java toll report maintenance"],
  },
  "bridge-mr": {
    role: "Fullstack developer",
    overview: "Bridge MR connects handheld Mobile Readers (MR) to the parking server in each area. When queues build up at entry or exit gates, officers walk to the vehicles and record transactions straight from the handheld, without waiting for the car to reach the gate machine.",
    challenge: "The handheld only runs a web view and must never touch the parking server or its database directly. Tariffs, validation, photos, and counters are owned by the parking core, so the bridge had to stay a thin, safe middle layer — and payments must never use a stale checkout.",
    solution: "I built an Express bridge (one per area) that checks input format, fills gate and vehicle data from the selected gate, and forwards detection, entry, checkout, payment, and exit to the core API. Payments only use a still-valid checkout within a set time window. The handheld UI and a gate/terminal configuration panel are React + Tailwind + shadcn apps, with session timeouts, rotating logs, and deployment guides for Ubuntu and CentOS.",
    highlights: ["Entry, checkout, payment & exit", "Ticket, member, e-toll & cash", "Checkout time-window guard", "Gate & terminal config panel", "Per-area deployment with PM2", "Rotating logs & session timeout"],
  },
  tudos: {
    role: "Author",
    overview: "Tudos is a Jira-style project and task manager I built from scratch — a REST API (Express + Prisma) and a React SPA.",
    challenge: "I wanted a task tool that fits how my team actually reports work, including a monthly daily-activity report that handles weekends and national holidays automatically.",
    solution: "Tasks support multiple assignees, status rules and history, attachments, and two-level comments with in-app notifications. Projects have Notion-style Markdown notes with slash commands. Access is custom role-based (RBAC), auth uses JWT access + refresh tokens, and most pages export to Excel or PDF.",
    highlights: ["List, Kanban & timeline views", "Notion-style project notes", "Custom roles & permissions", "Comments & notifications", "Daily Activity report export", "National holiday calendar"],
  },
  "kartu-dinas": {
    role: "Fullstack developer",
    overview: "Kartu Dinas manages service cards for toll-road operations: card requests, multi-step approvals, issuance, and distributing whitelist and blacklist data to toll gates.",
    challenge: "Card data has to be correct at every gate across regions and road sections, card requests pass through several approvers, and expired or blocked cards must stop working everywhere.",
    solution: "The backend is Node.js (Express, Sequelize) with role permissions, approvals, notifications, and exports, running in Docker with GitLab CI. A Python service pulls distribution data (whitelist, blacklist, issuance) from the external API and keeps the database in sync. The React frontend covers requests, approvals, card types, regions, road sections, gates, and expiry tracking.",
    highlights: ["Request & approval workflow", "Whitelist & blacklist distribution", "Region, road & gate master data", "Card expiry tracking", "Python sync service", "Docker & GitLab CI"],
  },
  travoypark: {
    role: "Fullstack developer",
    overview: "Travoy Park is the core parking web application used by parking areas, with an operational dashboard, data tables, and Excel reporting.",
    challenge: "Parking operations produce a high volume of transactions that operators and management need to search, filter, and report on every day.",
    solution: "I worked on the CodeIgniter / Laravel application and its MySQL queries — data tables for daily operations, report queries, and Excel exports — delivered through GitLab CI.",
    highlights: ["Parking operations data", "Searchable data tables", "Excel reporting", "GitLab CI delivery"],
  },
  "tmii-dashboard": {
    role: "Fullstack developer",
    overview: "A dashboard for TMII that shows visitor traffic through the entrance gates.",
    challenge: "Management wanted to see visitors by ticket type, compare realization with targets, follow daily trends per gate, and know when a gate device went offline.",
    solution: "A Laravel app with summary cards and charts for traffic per gate and ticket type, daily trends, and visitor realization, plus a device page that pings gate devices in batches, and transaction detail and recap pages with export.",
    highlights: ["Traffic per gate & ticket type", "Daily trend charts", "Visitor realization", "Gate device status (ping)", "Transaction recap & export"],
  },
  "face-recognition-dishub": {
    role: "Frontend developer",
    overview: "An admin dashboard for a face-recognition system used by Dishub (Department of Transportation).",
    challenge: "Admins needed a simple way to review detection events and manage who is registered in the system.",
    solution: "A React + Vite app with shadcn/ui and Tailwind CSS: an events page with data tables, user and officer registration flows, user updates, and access-controlled routes with clear 403/404 pages.",
    highlights: ["Detection event log", "User & officer registration", "Data tables", "Access-controlled pages"],
  },
  "monitoring-apps": {
    role: "Fullstack developer",
    overview: "An internal monitoring app for parking operations, with a Laravel backend and a React frontend.",
    challenge: "The operations team needed to know, at a glance, which areas, services, and databases were healthy and where equipment was damaged.",
    solution: "A React + shadcn/ui dashboard with area status, a parking dashboard, database and service checks, a damage-report page, and a dedicated connection-error screen, backed by a Laravel API.",
    highlights: ["Area status", "Parking dashboard", "Service & database checks", "Damage reports"],
  },
  "sentiment-dashboard": {
    role: "Fullstack developer",
    overview: "A sentiment-analysis dashboard with a Laravel API backend and a React web application.",
    challenge: "Turning analysis results into something non-technical users can read quickly.",
    solution: "A Laravel API serves the analysis data; the React app (Vite, Tailwind CSS, shadcn/ui) presents it as summaries and charts.",
    highlights: ["Laravel API", "React dashboard", "Sentiment summaries & charts"],
  },
  libsui: {
    role: "Author",
    overview: "libsui is a React component library built on Base UI primitives and styled with Tailwind CSS, distributed shadcn-style: you copy the component source into your own project instead of installing a package.",
    challenge: "I wanted accessible, unstyled primitives with full control over the code — without locking projects into a dependency.",
    solution: "A monorepo with a component registry (the single source of truth) and a Next.js documentation site with live previews. Next steps on the roadmap: more Base UI components, a CLI with init/add commands, and theme presets.",
    highlights: ["Base UI primitives", "Copy-paste distribution", "Next.js docs with live preview", "Tailwind v4 styling"],
  },
  "nodejs-starter-pack": {
    role: "Author",
    overview: "A production-ready REST API starter for Node.js (Express 5, ESM) with a modular structure and interactive API docs.",
    challenge: "Every new API started with the same days of setup: auth, validation, error handling, logging, docs, and tests.",
    solution: "A modular monolith with a service layer, JWT auth with rotating refresh tokens, zod validation that also generates Swagger/Scalar docs, idempotency keys, structured logging with Prometheus metrics, a CRUD module generator, Vitest tests, and per-folder rules for AI coding assistants. Redis, BullMQ, Socket.IO, and S3 are optional add-ons.",
    highlights: ["Express 5 + Prisma + PostgreSQL", "JWT with refresh-token rotation", "Auto API docs from zod", "Module generator", "Logging, metrics & health checks", "Vitest + CI ready"],
  },
  portfolio: {
    role: "Design & development",
    overview: "The portfolio website you're looking at right now.",
    challenge: "I wanted something simple and elegant that still feels alive, without looking like a template.",
    solution: "Built with React and Tailwind CSS, scroll-driven animations, Three.js illustrations, and data kept behind a service layer so it's easy to connect to a backend later.",
    highlights: ["Scroll-driven animation", "Three.js illustrations", "Project & blog pages", "Light, dark & system themes"],
  },
};
