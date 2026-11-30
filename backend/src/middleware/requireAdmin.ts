/**
 * Admin role middleware.
 * TR-013: least privilege, MFA-protected (MFA TBD) and audited.
 *
 * For MVP: role is stored in a simple in-memory set of admin user IDs
 * configured via environment variable ADMIN_USER_IDS (comma-separated).
 * Production: use a roles table with DB-backed checks.
 */

import { Request, Response, NextFunction } from 'express';
import { ForbiddenError } from '../errors';

const adminIds = new Set(
  (process.env['ADMIN_USER_IDS'] ?? '').split(',').filter(Boolean),
);

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!adminIds.has(req.userId)) {
    next(new ForbiddenError('Admin access required'));
    return;
  }
  next();
}
