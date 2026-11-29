import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';

export const FRONTEND = 'http://localhost:5173';

export function testEnv(extra = {}) {
  return loadEnv({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://u:p@localhost:5432/x',
    FRONTEND_URL: FRONTEND,
    // Secret khusus tes (bukan dari .env).
    JWT_ACCESS_SECRET: 'test-access-secret-0123456789abcdef-0123456789',
    JWT_REFRESH_SECRET: 'test-refresh-secret-fedcba9876543210-9876543210',
    ...extra,
  });
}

// Jalankan app (opsional dengan callback untuk menambah route) di port acak.
export async function startApp(extra = {}, setup) {
  const app = createApp(testEnv(extra), setup);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, close: () => new Promise((r) => { server.close(r); server.closeAllConnections(); }) };
}
