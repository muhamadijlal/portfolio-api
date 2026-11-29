/**
 * Isi artikel blog, berupa daftar blok. Kunci = slug tulisan.
 * Jenis blok:
 *   { type: "p", text }                 paragraf (`kode` di dalam backtick jadi kode inline)
 *   { type: "h2", text }                subjudul
 *   { type: "list", items: [] }         daftar poin
 *   { type: "code", lang, code }        blok kode
 *   { type: "quote", text }             kutipan
 */

// TODO: ini draf awal — sesuaikan dengan tulisanmu sendiri.
export const blogContent = {
  "rest-api-ramah-frontend": [
    { type: "p", text: "The frontend is usually the first to feel an inconsistent API: field names that keep changing, a different error format on every endpoint, and pagination you have to guess. Here are three small rules I follow so that doesn't happen." },
    { type: "h2", text: "1. Name endpoints with nouns" },
    { type: "p", text: "Use plural nouns for resources and let the HTTP method describe the action." },
    { type: "code", lang: "http", code: "GET    /api/tickets          # list\nGET    /api/tickets/:id      # detail\nPOST   /api/tickets          # create\nPATCH  /api/tickets/:id      # partial update\nDELETE /api/tickets/:id      # delete" },
    { type: "h2", text: "2. One format for every error" },
    { type: "p", text: "The frontend only needs one error handler when the shape is always the same, whatever the endpoint." },
    { type: "code", lang: "json", code: "{\n  \"error\": {\n    \"code\": \"VALIDATION_ERROR\",\n    \"message\": \"Invalid data\",\n    \"details\": [{ \"field\": \"email\", \"message\": \"Invalid email format\" }]\n  }\n}" },
    { type: "h2", text: "3. Readable pagination" },
    { type: "p", text: "Send metadata along with the data. Don't make the frontend count the pages itself." },
    { type: "code", lang: "json", code: "{\n  \"data\": [ ... ],\n  \"meta\": { \"page\": 1, \"perPage\": 20, \"total\": 134 }\n}" },
    { type: "quote", text: "A good API is one you can use without having to ask the person who built it." },
    { type: "p", text: "These three rules are simple, but they save a lot of \"what does this field mean?\" messages in the team chat." },
  ],
  "struktur-folder-react": [
    { type: "p", text: "In the beginning I put every component in a single `components` folder. Once the app grew, finding one file felt like a treasure hunt. Now I use a feature-based structure." },
    { type: "h2", text: "Group by feature" },
    { type: "code", lang: "text", code: "src/\n├── pages/          # one file per route\n├── features/       # one folder per feature\n│   └── projects/\n│       ├── components/\n│       ├── hooks/\n│       └── index.js\n├── components/     # shared components (Button, Container)\n├── services/       # data access (API / mock)\n└── data/           # mock data" },
    { type: "p", text: "The rule: pages only compose features, features use hooks, and hooks call services. Components never call the API directly." },
    { type: "h2", text: "Why a service layer matters" },
    { type: "p", text: "While the data is still mocked, a service just returns an array. When the backend is ready, only the service changes — the components don't need to be touched at all." },
    { type: "list", items: ["Easy to find: everything about projects lives in `features/projects`.", "Easy to remove: an unused feature is a single folder to delete.", "Easy to swap: the data source only lives in `services/`."] },
  ],
  "self-hosting-vps": [
    { type: "p", text: "A cheap VPS is enough to run a few small web apps. What usually causes the \"drama\" isn't the server — it's the steps that got skipped. This is the order I follow." },
    { type: "h2", text: "1. Lock down access first" },
    { type: "list", items: ["Create a regular user and disable root login over SSH.", "Use SSH keys, not passwords.", "Turn on the firewall and open only the ports you need (22, 80, 443)."] },
    { type: "code", lang: "bash", code: "sudo ufw allow OpenSSH\nsudo ufw allow 'Nginx Full'\nsudo ufw enable" },
    { type: "h2", text: "2. Nginx as the front door" },
    { type: "p", text: "The Node.js app runs on a local port, while Nginx accepts requests from outside and forwards them." },
    { type: "code", lang: "nginx", code: "server {\n  server_name app.yourdomain.com;\n\n  location / {\n    proxy_pass http://127.0.0.1:3000;\n    proxy_set_header Host $host;\n  }\n}" },
    { type: "h2", text: "3. SSL and automatic backups" },
    { type: "p", text: "Certbot installs a free SSL certificate and renews it on its own. For backups, schedule a database dump with cron and keep a copy outside the server." },
    { type: "quote", text: "A backup you've never tried to restore isn't a backup yet." },
  ],
  "event-loop-nodejs": [
    { type: "p", text: "Try to guess the output order of the code below before reading the explanation." },
    { type: "code", lang: "js", code: "console.log(\"1\");\nsetTimeout(() => console.log(\"2\"), 0);\nPromise.resolve().then(() => console.log(\"3\"));\nconsole.log(\"4\");" },
    { type: "p", text: "The answer: 1, 4, 3, 2. If you guessed differently, you're not alone." },
    { type: "h2", text: "One thread, several queues" },
    { type: "p", text: "Node.js runs JavaScript on a single thread. Synchronous code always runs to completion first. After that, the event loop picks the next job from a queue." },
    { type: "list", items: ["Microtasks (`Promise.then`, `queueMicrotask`) run right after the synchronous code finishes.", "Macrotasks (`setTimeout`, I/O) run on the next turn of the event loop."] },
    { type: "p", text: "That's why \"3\" appears before \"2\", even though the timeout is 0 ms." },
    { type: "quote", text: "setTimeout(fn, 0) doesn't mean \"now\" — it means \"as soon as everything happening now is done\"." },
  ],
};
