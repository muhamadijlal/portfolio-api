import express from 'express';
import { routes } from './routes/index.js';

export function createApp() {
  const app = express();
  app.use(routes);
  return app;
}
