import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { errorHandler, notFoundHandler } from './middlewares/error.middleware.js';
import { routes } from './routes/index.js';

// env disuntik agar mudah dites; mountExtra (opsional) hanya dipakai tes.
export function createApp(env, mountExtra) {
  const app = express();
  app.disable('x-powered-by');
  app.locals.env = env; // dipakai middleware/controller (mis. auth)

  // Tanpa HTTPS (COOKIE_SECURE=false): matikan HSTS dan upgrade-insecure-requests agar browser tidak memaksa https,
  // serta COOP dan Origin-Agent-Cluster yang diabaikan browser di origin HTTP (hanya memicu peringatan console).
  app.use(
    env.cookieSecure
      ? helmet()
      : helmet({
          hsts: false,
          crossOriginOpenerPolicy: false,
          originAgentCluster: false,
          contentSecurityPolicy: { directives: { 'upgrade-insecure-requests': null } },
        }),
  );
  app.use(
    cors({
      origin: env.frontendUrl, // hanya satu origin, bukan '*'
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      exposedHeaders: ['Content-Disposition', 'X-CV-Pages'],
      allowedHeaders: ['Content-Type', 'X-Requested-With'],
    }),
  );
  app.use(express.json({ limit: env.bodyLimit }));
  app.use(cookieParser());

  app.use(routes);
  mountExtra?.(app); // hook untuk tes

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
