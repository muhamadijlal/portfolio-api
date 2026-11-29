// Konfigurasi dari environment. Variabel wajib divalidasi saat start (fail fast).
// JWT_* divalidasi oleh BE-2 (auth), bukan di sini.

export function loadEnv(source = process.env) {
  const errors = [];

  const nodeEnv = source.NODE_ENV || 'development';
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    errors.push(`NODE_ENV harus development | test | production (didapat "${nodeEnv}")`);
  }

  const port = source.PORT ? Number(source.PORT) : 4000;
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    errors.push('PORT harus bilangan bulat 0-65535');
  }

  if (!source.DATABASE_URL) {
    errors.push('DATABASE_URL wajib diisi (lihat .env.example)');
  }

  let frontendUrl = '';
  if (!source.FRONTEND_URL) {
    errors.push('FRONTEND_URL wajib diisi, mis. http://localhost:5173');
  } else {
    try {
      // Origin murni (tanpa path/slash akhir) agar cocok dengan header Origin browser.
      frontendUrl = new URL(source.FRONTEND_URL).origin;
    } catch {
      errors.push('FRONTEND_URL bukan URL yang valid');
    }
  }

  const bodyLimit = source.BODY_LIMIT || '100kb';

  if (errors.length > 0) {
    throw new Error(`Konfigurasi env tidak valid:\n- ${errors.join('\n- ')}`);
  }

  return Object.freeze({
    nodeEnv,
    isProduction: nodeEnv === 'production',
    port,
    databaseUrl: source.DATABASE_URL,
    frontendUrl,
    bodyLimit,
  });
}
