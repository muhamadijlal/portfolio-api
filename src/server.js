import { createApp } from './app.js';
import { loadEnv } from './config/env.js';

let env;
try {
  env = loadEnv();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

createApp(env).listen(env.port, () => {
  console.log(`portfolio-api listening on :${env.port} (${env.nodeEnv})`);
});
