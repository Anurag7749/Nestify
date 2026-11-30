/**
 * HTTP request logger middleware.
 * Logs method, path, status, and duration only — no bodies, headers with tokens, or personal data.
 */

import { Request, Response, NextFunction } from 'express';
import { logger } from '../logger';

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const startMs = Date.now();
  res.on('finish', () => {
    logger.info('HTTP', {
      correlationId: req.correlationId,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Date.now() - startMs,
    });
  });
  next();
}
