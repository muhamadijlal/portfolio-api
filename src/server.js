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

const server = createApp(env).listen(env.port, () => {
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
