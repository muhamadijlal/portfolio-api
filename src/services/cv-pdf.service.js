import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import { FONT_FILES, renderCvHtml } from '../../templates/cv/render.js';
import { AppError } from '../utils/app-error.js';

// Render PDF CV (BE-10b) dengan Puppeteer. Satu browser dipakai ulang (lazy launch, relaunch bila crash),
// satu halaman per permintaan (selalu ditutup), timeout, dan batas render bersamaan (BE-10c).
//
// HTML tidak dimuat dari disk maupun jaringan: halaman membuka URL virtual dan semua request dijawab lewat
// request interception. Hanya dokumen itu dan tiga font Carlito yang dilayani; request lain diblokir.
// Jadi tidak ada berkas sementara berisi data CV (varian full memuat telepon) dan tidak ada sumber eksternal.
const ORIGIN = 'https://cv.invalid';
const DOC_URL = `${ORIGIN}/cv.html`;
const FONT_BASE_URL = `${ORIGIN}/fonts/`;
const DEFAULT_FONTS_DIR = fileURLToPath(new URL('../../templates/cv/fonts/', import.meta.url));
const FONT_FACES = ['10pt Carlito', 'bold 10pt Carlito', 'italic 10pt Carlito'];

// Struktur halaman PDF Chromium tidak dikompres: hitung objek /Type /Page (bukan /Pages).
export const countPdfPages = (pdf) => (pdf.toString('latin1').match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;

const renderFailed = (cause) => {
  const err = new AppError(500, 'CV_RENDER_FAILED', 'CV gagal dibuat. Coba lagi nanti.');
  err.cause = cause;
  return err;
};

export function createCvPdfRenderer({
  timeoutMs = 20_000,
  maxConcurrent = 2,
  maxQueue = 10,
  noSandbox = false,
  fontsDir = DEFAULT_FONTS_DIR, // hanya diubah oleh tes (simulasi font hilang)
  launch = (opts) => puppeteer.launch(opts),
} = {}) {
  let browser = null;
  let launching = null;
  let active = 0;
  const waiters = [];
  const fontCache = new Map();

  async function getBrowser() {
    if (browser?.connected) return browser;
    launching ??= launch({
      headless: true,
      args: noSandbox ? ['--no-sandbox', '--disable-setuid-sandbox'] : [],
    })
      .then((b) => {
        browser = b;
        b.on('disconnected', () => {
          if (browser === b) browser = null; // crash/tutup -> permintaan berikut meluncurkan ulang
        });
        return b;
      })
      .finally(() => {
        launching = null;
      });
    return launching;
  }

  async function fontBytes(name) {
    if (!FONT_FILES.includes(name)) return null; // allowlist nama berkas
    if (!fontCache.has(name)) fontCache.set(name, await readFile(`${fontsDir}${name}`));
    return fontCache.get(name);
  }

  async function acquire() {
    if (active < maxConcurrent) {
      active += 1;
      return;
    }
    if (waiters.length >= maxQueue) {
      const err = new AppError(503, 'CV_BUSY', 'Server sedang sibuk membuat CV. Coba lagi sebentar.');
      err.retryAfter = 5;
      throw err;
    }
    await new Promise((resolve) => waiters.push(resolve)); // slot dioper langsung oleh release()
  }
  function release() {
    const next = waiters.shift();
    if (next) next();
    else active -= 1;
  }

  async function renderOnPage(page, html) {
    await page.setJavaScriptEnabled(false); // HTML murni; tanpa skrip
    await page.setRequestInterception(true);
    page.on('request', async (req) => {
      try {
        const url = new URL(req.url());
        if (url.origin === ORIGIN && url.pathname === '/cv.html') {
          return await req.respond({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
        }
        const font = url.origin === ORIGIN && url.pathname.startsWith('/fonts/') && (await fontBytes(url.pathname.slice(7)));
        if (font) {
          return await req.respond({ status: 200, contentType: 'font/ttf', body: font });
        }
        await req.abort('blockedbyclient');
      } catch {
        await req.abort('failed').catch(() => {});
      }
    });
    await page.goto(DOC_URL, { waitUntil: 'load', timeout: timeoutMs });

    // Carlito wajib termuat (tanpa fallback font): paksa muat tiap gaya lalu periksa status FontFace.
    const fontsOk = await page.evaluate(async (faces) => {
      await Promise.all(faces.map((f) => document.fonts.load(f)));
      await document.fonts.ready;
      const carlito = [...document.fonts].filter((f) => f.family.replaceAll('"', '') === 'Carlito');
      return carlito.length >= faces.length && carlito.every((f) => f.status === 'loaded');
    }, FONT_FACES);
    if (!fontsOk) throw new Error('Font Carlito gagal dimuat');

    return Buffer.from(await page.pdf({ preferCSSPageSize: true, printBackground: true, timeout: timeoutMs }));
  }

  return {
    /** @returns {Promise<{ pdf: Buffer, pages: number }>} */
    async renderPdf(cvData) {
      // Data tidak valid (error template) menjadi 500 generik; AppError dari lapisan lain diteruskan.
      let html;
      try {
        html = renderCvHtml(cvData, { fontBaseUrl: FONT_BASE_URL });
      } catch (cause) {
        throw renderFailed(cause);
      }
      await acquire();
      let page;
      let timer;
      let done = false;
      try {
        const work = (async () => {
          const b = await getBrowser();
          const p = await b.newPage();
          page = p;
          if (done) {
            await p.close().catch(() => {}); // timeout menang saat peluncuran: jangan biarkan tab menggantung
            throw new Error('dibatalkan');
          }
          return renderOnPage(p, html);
        })();
        work.catch(() => {}); // cegah unhandled bila timeout menang lebih dulu
        const timeout = new Promise((_, reject) => {
          timer = setTimeout(
            () => reject(new AppError(504, 'CV_RENDER_TIMEOUT', 'Pembuatan CV melebihi batas waktu.')),
            timeoutMs,
          );
        });
        const pdf = await Promise.race([work, timeout]);
        if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new Error('Keluaran bukan PDF');
        return { pdf, pages: countPdfPages(pdf) };
      } catch (err) {
        if (err instanceof AppError) throw err;
        throw renderFailed(err);
      } finally {
        done = true;
        clearTimeout(timer);
        if (page) await page.close().catch(() => {});
        release();
      }
    },
    /** Jumlah tab terbuka (termasuk tab kosong bawaan Chromium); untuk tes kebocoran halaman. */
    async pageCount() {
      return browser?.connected ? (await browser.pages()).length : 0;
    },
    stats: () => ({ active, queued: waiters.length }),
    async close() {
      const b = browser;
      browser = null;
      if (b) await b.close().catch(() => {});
    },
  };
}

let shared;
export const getCvPdfRenderer = (env) =>
  (shared ??= createCvPdfRenderer({
    timeoutMs: env.cv.renderTimeoutMs,
    maxConcurrent: env.cv.maxConcurrent,
    maxQueue: env.cv.maxQueue,
    noSandbox: env.cv.noSandbox,
  }));
export const closeCvPdfRenderer = async () => {
  await shared?.close();
  shared = undefined;
};
