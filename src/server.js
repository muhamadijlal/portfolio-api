import { createApp } from './app.js';
import { env } from './config/env.js';

createApp().listen(env.port, () => {
  console.log(`portfolio-api listening on :${env.port} (${env.nodeEnv})`);
});
