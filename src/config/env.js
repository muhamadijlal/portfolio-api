// Konfigurasi dari environment. Variabel wajib divalidasi saat start (fail fast).

const MIN_SECRET_LENGTH = 32;

// "15m" | "7d" | "30s" | "2h" -> detik; null bila format salah.
function parseDuration(value) {
  const m = /^(\d+)([smhd])$/.exec(value);
  if (!m || Number(m[1]) < 1) return null;
  return Number(m[1]) * { s: 1, m: 60, h: 3600, d: 86400 }[m[2]];
}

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

  // JWT (BE-2): secret min 32 karakter, berbeda satu sama lain, bukan placeholder.
  const accessSecret = source.JWT_ACCESS_SECRET ?? '';
  const refreshSecret = source.JWT_REFRESH_SECRET ?? '';
  for (const [name, value] of [
    ['JWT_ACCESS_SECRET', accessSecret],
    ['JWT_REFRESH_SECRET', refreshSecret],
  ]) {
    if (value.length < MIN_SECRET_LENGTH) {
      errors.push(`${name} wajib diisi, minimal ${MIN_SECRET_LENGTH} karakter (mis. openssl rand -hex 48)`);
    } else if (/^change-?me/i.test(value)) {
      errors.push(`${name} masih placeholder`);
    }
  }
  if (accessSecret && accessSecret === refreshSecret) {
    errors.push('JWT_ACCESS_SECRET dan JWT_REFRESH_SECRET harus berbeda');
  }
  const accessExpiresIn = source.JWT_ACCESS_EXPIRES_IN || '15m';
  const refreshExpiresIn = source.JWT_REFRESH_EXPIRES_IN || '7d';
  const accessTtlSeconds = parseDuration(accessExpiresIn);
  const refreshTtlSeconds = parseDuration(refreshExpiresIn);
  if (accessTtlSeconds === null) errors.push('JWT_ACCESS_EXPIRES_IN tidak valid (contoh 15m, 7d)');
  if (refreshTtlSeconds === null) errors.push('JWT_REFRESH_EXPIRES_IN tidak valid (contoh 15m, 7d)');

  // Rate limit login (opsional): maks percobaan gagal per IP per jendela waktu.
  const loginMax = source.LOGIN_RATE_LIMIT_MAX ? Number(source.LOGIN_RATE_LIMIT_MAX) : 10;
  const loginWindowMinutes = source.LOGIN_RATE_LIMIT_WINDOW_MINUTES
    ? Number(source.LOGIN_RATE_LIMIT_WINDOW_MINUTES)
    : 15;
  if (!Number.isInteger(loginMax) || loginMax < 1) errors.push('LOGIN_RATE_LIMIT_MAX harus bilangan bulat >= 1');
  if (!Number.isInteger(loginWindowMinutes) || loginWindowMinutes < 1) {
    errors.push('LOGIN_RATE_LIMIT_WINDOW_MINUTES harus bilangan bulat >= 1');
  }

  const bodyLimit = source.BODY_LIMIT || '100kb';

  // CV (BE-10b/10c): batas render dan rate limit permintaan CV per IP.
  const intEnv = (name, def, min) => {
    const n = source[name] ? Number(source[name]) : def;
    if (!Number.isInteger(n) || n < min) errors.push(`${name} harus bilangan bulat >= ${min}`);
    return n;
  };
  const cvTimeoutMs = intEnv('CV_RENDER_TIMEOUT_MS', 20_000, 1000);
  const cvMaxConcurrent = intEnv('CV_MAX_CONCURRENT_RENDERS', 2, 1);
  const cvMaxQueue = intEnv('CV_MAX_QUEUE', 10, 0);
  const cvRateMax = intEnv('CV_RATE_LIMIT_MAX', 10, 1);
  const cvRateWindowMinutes = intEnv('CV_RATE_LIMIT_WINDOW_MINUTES', 10, 1);

  if (errors.length > 0) {
    throw new Error(`Konfigurasi env tidak valid:\n- ${errors.join('\n- ')}`);
  }

  return Object.freeze({
    nodeEnv,
    isProduction: nodeEnv === 'production',
    // Cookie auth 'secure' hanya bila HTTPS. Default: ikut production; set COOKIE_SECURE=false bila deploy tanpa HTTPS.
    cookieSecure: source.COOKIE_SECURE ? source.COOKIE_SECURE === 'true' : nodeEnv === 'production',
    port,
    databaseUrl: source.DATABASE_URL,
    frontendUrl,
    bodyLimit,
    jwt: Object.freeze({
      accessSecret,
      refreshSecret,
      accessTtlSeconds,
      refreshTtlSeconds,
    }),
    loginRateLimit: Object.freeze({ max: loginMax, windowMs: loginWindowMinutes * 60_000 }),
    cv: Object.freeze({
      renderTimeoutMs: cvTimeoutMs,
      maxConcurrent: cvMaxConcurrent,
      maxQueue: cvMaxQueue,
      rateLimit: Object.freeze({ max: cvRateMax, windowMs: cvRateWindowMinutes * 60_000 }),
      // Default aman: sandbox Chromium aktif. Set true HANYA bila VPS/container mewajibkan (mis. root).
      noSandbox: source.PUPPETEER_NO_SANDBOX === 'true',
    }),
  });
}
