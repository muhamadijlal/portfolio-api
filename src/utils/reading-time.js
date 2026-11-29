// Q36: p, h2, h3, list, quote dihitung (kata); code dan caption gambar tidak. /200, dibulatkan ke atas, min 1.
const WORDS_PER_MINUTE = 200;
const words = (s) => s.trim().split(/\s+/).filter(Boolean).length;

export function computeReadingMinutes(blocks) {
  let n = 0;
  for (const b of blocks) {
    if (b.type === 'p' || b.type === 'h2' || b.type === 'h3' || b.type === 'quote') n += words(b.text);
    else if (b.type === 'list') n += b.items.reduce((sum, item) => sum + words(typeof item === 'string' ? item : item.text), 0);
  }
  return Math.max(1, Math.ceil(n / WORDS_PER_MINUTE));
}
