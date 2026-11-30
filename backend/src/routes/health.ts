/**
 * Health check route — /api/v1/health
 * Returns service status; used by load balancers and monitoring.
 */

import { Router, Request, Response } from 'express';
import { prisma } from '../db';
import { redis } from '../redis';

export const healthRouter = Router();

healthRouter.get('/health', async (_req: Request, res: Response) => {
  const checks: Record<string, 'ok' | 'error'> = {};

  // DB check
  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.database = 'ok';
  } catch {
    checks.database = 'error';
  }

  // Redis check
  try {
    await redis.ping();
    checks.redis = 'ok';
  } catch {
    checks.redis = 'error';
  }

  const healthy = Object.values(checks).every((v) => v === 'ok');
  res.status(healthy ? 200 : 503).json({
    success: healthy,
    checks,
    timestamp: new Date().toISOString(),
  });
});
