/**
 * Safety service — reports, blocks, moderation queue, audit logs.
 * FR-012, FR-015, TR-012, TR-013.
 */

import { prisma } from '../../db';
import { logger } from '../../logger';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../errors';
import { ReportStatus } from '@prisma/client';
import { z } from 'zod';

// ── Schemas ──────────────────────────────────────────────────────────────────

export const createReportSchema = z.object({
  targetType: z.enum(['USER', 'MESSAGE', 'GROUP']),
  targetId: z.string().uuid(),
  category: z.enum(['harassment', 'spam', 'fake_profile', 'inappropriate', 'other']),
  details: z.string().max(1000).optional(),
});

export const moderateReportSchema = z.object({
  status: z.enum(['RESOLVED', 'DISMISSED', 'UNDER_REVIEW']),
  moderatorNote: z.string().max(500).optional(),
});

export type CreateReportInput = z.infer<typeof createReportSchema>;
export type ModerateReportInput = z.infer<typeof moderateReportSchema>;

// ── Service ───────────────────────────────────────────────────────────────────

export class SafetyService {
  /**
   * Submit a report — available from profile and conversation (TR-012).
   */
  async createReport(reporterId: string, input: CreateReportInput) {
    const report = await prisma.report.create({
      data: {
        reporterId,
        targetType: input.targetType,
        targetId: input.targetId,
        category: input.category,
        details: input.details ?? null,
        status: ReportStatus.OPEN,
      },
    });

    // Audit log
    await this._audit(reporterId, 'report.created', 'report', report.id, 'success');
    logger.info('Report submitted', { reportId: report.id, reporterId });
    return report;
  }

  /**
   * Block a user. Prevents new contact and restricts visibility (BR-07).
   */
  async blockUser(blockerId: string, blockedId: string) {
    if (blockerId === blockedId) throw new ValidationError('Cannot block yourself');

    const existing = await prisma.block.findUnique({
      where: { blockerId_blockedId: { blockerId, blockedId } },
    });
    if (existing) throw new ConflictError('User is already blocked');

    await prisma.block.create({ data: { blockerId, blockedId } });

    // Also revoke any active connections
    await prisma.connectionRequest.updateMany({
      where: {
        OR: [
          { senderId: blockerId, recipientId: blockedId, status: 'ACCEPTED' },
          { senderId: blockedId, recipientId: blockerId, status: 'ACCEPTED' },
        ],
      },
      data: { status: 'REVOKED' },
    });

    await this._audit(blockerId, 'user.blocked', 'user', blockedId, 'success');
    logger.info('User blocked', { blockerId, blockedId });
  }

  /**
   * Unblock a user.
   */
  async unblockUser(blockerId: string, blockedId: string) {
    const existing = await prisma.block.findUnique({
      where: { blockerId_blockedId: { blockerId, blockedId } },
    });
    if (!existing) throw new NotFoundError('Block');

    await prisma.block.delete({ where: { blockerId_blockedId: { blockerId, blockedId } } });
    await this._audit(blockerId, 'user.unblocked', 'user', blockedId, 'success');
  }

  /**
   * List own blocks.
   */
  async listBlocks(userId: string) {
    return prisma.block.findMany({
      where: { blockerId: userId },
      select: {
        blockedId: true,
        createdAt: true,
        blocked: { select: { profile: { select: { displayName: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // ── Moderation (FR-015) ───────────────────────────────────────────────────

  /**
   * List reports in the moderation queue — moderator/admin only.
   * TR-013: least privilege, MFA-protected and audited.
   */
  async listReports(moderatorId: string, status?: ReportStatus) {
    await this._audit(moderatorId, 'moderation.reports.list', 'report', null, 'success');
    return prisma.report.findMany({
      where: status ? { status } : {},
      orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
      take: 100,
    });
  }

  /**
   * Update a report status — moderator only.
   */
  async moderateReport(
    moderatorId: string,
    reportId: string,
    input: ModerateReportInput,
  ) {
    const report = await prisma.report.findUnique({ where: { id: reportId } });
    if (!report) throw new NotFoundError('Report');

    const updated = await prisma.report.update({
      where: { id: reportId },
      data: {
        status: input.status as ReportStatus,
        moderatorNote: input.moderatorNote ?? null,
        resolvedAt: ['RESOLVED', 'DISMISSED'].includes(input.status) ? new Date() : null,
      },
    });

    await this._audit(moderatorId, 'moderation.report.updated', 'report', reportId, 'success', {
      newStatus: input.status,
    });
    logger.info('Report moderated', { reportId, moderatorId, status: input.status });
    return updated;
  }

  // ── Audit log helper ──────────────────────────────────────────────────────

  async _audit(
    actorId: string | null,
    action: string,
    resourceType: string,
    resourceId: string | null,
    outcome: 'success' | 'failure',
    metadata?: Record<string, unknown>,
  ) {
    await prisma.auditLog.create({
      data: {
        actorId,
        action,
        resourceType,
        resourceId,
        outcome,
        metadata: metadata ?? null,
      },
    }).catch((err: Error) => logger.error('Audit log failed', { message: err.message }));
  }
}

export const safetyService = new SafetyService();
