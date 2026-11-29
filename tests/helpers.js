import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';

export const FRONTEND = 'http://localhost:5173';

export function testEnv(extra = {}) {
  return loadEnv({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://u:p@localhost:5432/x',
    FRONTEND_URL: FRONTEND,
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
