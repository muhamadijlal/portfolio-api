import { createApp } from './app.js';
import { closeCvPdfRenderer } from './services/cv-pdf.service.js';
import { loadEnv } from './config/env.js';

let env;
try {
  env = loadEnv();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

// Express 5: callback listen menerima error (mis. EADDRINUSE) sebagai argumen; jangan dianggap sukses.
const server = createApp(env).listen(env.port, (err) => {
  if (err) {
    console.error(`Gagal listen di :${env.port}: ${err.code ?? ''} ${err.message}`);
    process.exit(1);
  }
  console.log(`portfolio-api listening on :${env.port} (${env.nodeEnv})`);
});

// Tutup browser Puppeteer saat proses dihentikan.
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.once(sig, async () => {
    server.close();
    await closeCvPdfRenderer();
    process.exit(0);
  });
}
