import { AppError } from './app-error.js';

// Jalankan schema Zod; gagal -> AppError.validation dengan { "path.bersarang": string[] }.
// Path akar (mis. body bukan objek / field tak dikenal di akar) ditulis "_".
export function parseWith(schema, data) {
  const result = schema.safeParse(data ?? {});
  if (result.success) return result.data;
  const details = {};
  for (const issue of result.error.issues) {
    let path = issue.path.join('.');
    let message = issue.message;
    if (issue.code === 'unrecognized_keys') {
      // Field tak dikenal dilaporkan per nama field.
      for (const key of issue.keys) (details[[...issue.path, key].join('.')] ??= []).push('Field tidak dikenal');
      continue;
    }
    path ||= '_';
    (details[path] ??= []).push(message);
  }
  throw AppError.validation(details);
}
