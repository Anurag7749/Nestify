/**
 * Safety service tests — block, report, moderation.
 */

jest.mock('../../db', () => ({
  prisma: {
    report: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn(), findMany: jest.fn() },
    block: {
      findUnique: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
      findMany: jest.fn(),
    },
    connectionRequest: { updateMany: jest.fn() },
    auditLog: { create: jest.fn() },
  },
}));

import { safetyService } from './safety.service';
import { prisma } from '../../db';

const mp = prisma as jest.Mocked<typeof prisma>;

describe('SafetyService', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('blockUser', () => {
    it('throws ValidationError when blocking self', async () => {
      await expect(safetyService.blockUser('u1', 'u1')).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
      });
    });

    it('throws ConflictError when already blocked', async () => {
      (mp.block.findUnique as jest.Mock).mockResolvedValue({ blockerId: 'u1', blockedId: 'u2' });
      await expect(safetyService.blockUser('u1', 'u2')).rejects.toMatchObject({
        code: 'CONFLICT',
      });
    });

    it('creates block and revokes connections', async () => {
      (mp.block.findUnique as jest.Mock).mockResolvedValue(null);
      (mp.block.create as jest.Mock).mockResolvedValue({});
      (mp.connectionRequest.updateMany as jest.Mock).mockResolvedValue({});
      (mp.auditLog.create as jest.Mock).mockResolvedValue({});

      await safetyService.blockUser('u1', 'u2');
      expect(mp.block.create).toHaveBeenCalled();
      expect(mp.connectionRequest.updateMany).toHaveBeenCalled();
    });
  });

  describe('createReport', () => {
    it('creates a report with correct fields', async () => {
      (mp.report.create as jest.Mock).mockResolvedValue({ id: 'r1' });
      (mp.auditLog.create as jest.Mock).mockResolvedValue({});

      const result = await safetyService.createReport('u1', {
        targetType: 'USER',
        targetId: '00000000-0000-0000-0000-000000000001',
        category: 'harassment',
      });
      expect(result.id).toBe('r1');
    });
  });
});
