/**
 * Request correlation ID middleware.
 * Attaches a unique ID to every request for distributed tracing.
 * Does NOT log personal data.
 */

import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';

declare global {
  namespace Express {
    interface Request {
      correlationId: string;
    }
  }
}

export function correlationId(req: Request, res: Response, next: NextFunction): void {
  const id = uuidv4();
  req.correlationId = id;
  res.setHeader('X-Correlation-Id', id);
  next();
}
