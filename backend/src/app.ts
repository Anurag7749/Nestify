/**
 * Express application factory.
 * Separated from server startup to enable supertest integration testing.
 */

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';

import { config } from './config';
import { correlationId } from './middleware/correlationId';
import { requestLogger } from './middleware/requestLogger';
import { errorHandler } from './middleware/errorHandler';
import { healthRouter } from './routes/health';
import { authRouter } from './modules/auth/auth.router';
import { profileRouter } from './modules/profile/profile.router';
import { matchingRouter } from './modules/matching/matching.router';
import { connectionsRouter, conversationsRouter } from './modules/connections/connections.router';
import { groupsRouter } from './modules/groups/groups.router';
import { reportsRouter, blocksRouter, adminRouter } from './modules/safety/safety.router';

export function createApp(): express.Application {
  const app = express();

  // ── Security headers (TR-001) ──────────────────────────────────────────
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
      hsts: { maxAge: 31536000, includeSubDomains: true },
    }),
  );

  // ── CORS ───────────────────────────────────────────────────────────────
  app.use(
    cors({
      origin: config.corsOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Idempotency-Key'],
    }),
  );

  // ── Global rate limit (coarse guard; fine-grained limits on routes) ────
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 300,
      standardHeaders: true,
      legacyHeaders: false,
      message: { success: false, code: 'RATE_LIMITED', message: 'Too many requests' },
    }),
  );

  // ── Body parsing ───────────────────────────────────────────────────────
  app.use(express.json({ limit: '64kb' }));
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());
  app.use(compression());

  // ── Observability ──────────────────────────────────────────────────────
  app.use(correlationId);
  app.use(requestLogger);

  // ── Routes ─────────────────────────────────────────────────────────────
  app.use('/api/v1', healthRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/profile', profileRouter);
  app.use('/api/v1/matches', matchingRouter);
  app.use('/api/v1/connections', connectionsRouter);
  app.use('/api/v1/conversations', conversationsRouter);
  app.use('/api/v1/groups', groupsRouter);
  app.use('/api/v1/reports', reportsRouter);
  app.use('/api/v1/blocks', blocksRouter);
  app.use('/api/v1/admin', adminRouter);

  // ── Error handler (must be last) ───────────────────────────────────────
  app.use(errorHandler);

  return app;
}
