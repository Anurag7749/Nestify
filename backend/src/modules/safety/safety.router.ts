/**
 * Safety router — /api/v1/reports and /api/v1/blocks
 * Admin router — /api/v1/admin
 */

import { Router, Request, Response, NextFunction } from 'express';
import { safetyService, createReportSchema, moderateReportSchema } from './safety.service';
import { authenticate } from '../../middleware/authenticate';
import { requireAdmin } from '../../middleware/requireAdmin';
import { ReportStatus } from '@prisma/client';
import { z } from 'zod';

// ── Reports ──────────────────────────────────────────────────────────────────

export const reportsRouter = Router();
reportsRouter.use(authenticate);

// POST /api/v1/reports
reportsRouter.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = createReportSchema.parse(req.body);
    const report = await safetyService.createReport(req.userId, input);
    res.status(201).json({ success: true, data: { id: report.id } });
  } catch (err) {
    next(err);
  }
});

// ── Blocks ────────────────────────────────────────────────────────────────────

export const blocksRouter = Router();
blocksRouter.use(authenticate);

// GET /api/v1/blocks
blocksRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const blocks = await safetyService.listBlocks(req.userId);
    res.json({ success: true, data: blocks });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/blocks
blocksRouter.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { blockedId } = z.object({ blockedId: z.string().uuid() }).parse(req.body);
    await safetyService.blockUser(req.userId, blockedId);
    res.status(201).json({ success: true, message: 'User blocked' });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/blocks/:blockedId
blocksRouter.delete('/:blockedId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await safetyService.unblockUser(req.userId, req.params['blockedId']!);
    res.json({ success: true, message: 'User unblocked' });
  } catch (err) {
    next(err);
  }
});

// ── Admin ─────────────────────────────────────────────────────────────────────
// TR-013: least privilege, audited. requireAdmin enforces role.

export const adminRouter = Router();
adminRouter.use(authenticate);
adminRouter.use(requireAdmin);

// GET /api/v1/admin/reports?status=OPEN
adminRouter.get('/reports', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const status = req.query['status'] as ReportStatus | undefined;
    const reports = await safetyService.listReports(req.userId, status);
    res.json({ success: true, data: reports });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/admin/reports/:id
adminRouter.patch('/reports/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = moderateReportSchema.parse(req.body);
    const report = await safetyService.moderateReport(req.userId, req.params['id']!, input);
    res.json({ success: true, data: report });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/admin/audit-logs
adminRouter.get('/audit-logs', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { actorId, resourceType, limit } = z.object({
      actorId: z.string().optional(),
      resourceType: z.string().optional(),
      limit: z.coerce.number().int().min(1).max(200).default(50),
    }).parse(req.query);

    await safetyService._audit(req.userId, 'admin.audit-logs.list', 'audit_log', null, 'success');

    const logs = await (await import('../../db')).prisma.auditLog.findMany({
      where: {
        ...(actorId ? { actorId } : {}),
        ...(resourceType ? { resourceType } : {}),
      },
      orderBy: { timestamp: 'desc' },
      take: limit,
    });

    res.json({ success: true, data: logs });
  } catch (err) {
    next(err);
  }
});
