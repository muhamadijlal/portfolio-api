import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Ekstrak teks PDF (urutan baca) + metadata Info untuk tes CV.
export async function readPdf(buffer) {
  const task = getDocument({ data: new Uint8Array(buffer), useSystemFonts: false, verbosity: 0 });
  const doc = await task.promise;
  try {
    let text = '';
    for (let i = 1; i <= doc.numPages; i += 1) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      for (const item of content.items) text += item.str + (item.hasEOL ? '\n' : '');
      text += '\n';
    }
    const meta = await doc.getMetadata();
    return { pages: doc.numPages, text, info: meta.info ?? {}, xmp: meta.metadata ? JSON.stringify([...meta.metadata]) : '' };
  } finally {
    await task.destroy();
  }
}

export const digits = (s) => String(s).replace(/\D/g, '');
