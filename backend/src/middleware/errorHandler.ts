/**
 * Global error handler middleware.
 * Never exposes stack traces or internal details in production.
 */

import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError, ValidationError } from '../errors';
import { logger } from '../logger';
import { config } from '../config';

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  // Zod validation errors
  if (err instanceof ZodError) {
    const appErr = new ValidationError('Validation failed', err.flatten().fieldErrors);
    res.status(appErr.statusCode).json({
      success: false,
      code: appErr.code,
      message: appErr.message,
      details: appErr.details,
    });
    return;
  }

  // Known application errors
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error('Application error', { code: err.code, message: err.message, url: req.url });
    }
    res.status(err.statusCode).json({
      success: false,
      code: err.code,
      message: err.message,
      ...(config.isDev && err.details ? { details: err.details } : {}),
    });
    return;
  }

  // Unknown errors — log fully, return generic message
  logger.error('Unhandled error', {
    error: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack : undefined,
    url: req.url,
    method: req.method,
  });

  res.status(500).json({
    success: false,
    code: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred',
  });
}
