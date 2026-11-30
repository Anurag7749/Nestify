/**
 * Groups service tests — pairwise scoring, isolation, membership.
 */

jest.mock('../../db', () => ({
  prisma: {
    group: { create: jest.fn(), findUnique: jest.fn() },
    groupMember: {
      create: jest.fn(),
      findUnique: jest.fn(),
      upsert: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    user: { findMany: jest.fn() },
    $transaction: jest.fn((fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        group: { create: jest.fn().mockResolvedValue({ id: 'g1', maxMembers: 6, status: 'OPEN' }) },
        groupMember: { create: jest.fn() },
      }),
    ),
  },
}));

import { groupsService } from './groups.service';
import { prisma } from '../../db';

const mp = prisma as jest.Mocked<typeof prisma>;

describe('GroupsService', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('createGroup', () => {
    it('creates a group and returns it', async () => {
      const result = await groupsService.createGroup('creator-1', {
        name: 'Koramangala crew',
        currency: 'INR',
        maxMembers: 4,
      });
      expect(result.id).toBe('g1');
    });
  });

  describe('inviteMember', () => {
    it('throws ForbiddenError if inviter is not active member', async () => {
      (mp.group.findUnique as jest.Mock).mockResolvedValue({ id: 'g1', maxMembers: 6, status: 'OPEN' });
      (mp.groupMember.findUnique as jest.Mock).mockResolvedValue(null); // not a member
      await expect(
        groupsService.inviteMember('u1', 'g1', 'u2'),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });

    it('throws ValidationError if group is full', async () => {
      (mp.group.findUnique as jest.Mock).mockResolvedValue({ id: 'g1', maxMembers: 3, status: 'OPEN' });
      (mp.groupMember.findUnique as jest.Mock)
        .mockResolvedValueOnce({ status: 'ACTIVE' }) // inviter is member
        .mockResolvedValueOnce(null); // invitee not yet member
      (mp.groupMember.count as jest.Mock).mockResolvedValue(3); // at max
      await expect(
        groupsService.inviteMember('u1', 'g1', 'u2'),
      ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    });
  });

  describe('_uniquePairs', () => {
    it('generates correct n(n-1)/2 pairs', () => {
      const ids = ['a', 'b', 'c', 'd'];
      // 4 members → 6 pairs
      const pairs = (groupsService as unknown as { _uniquePairs: (ids: string[]) => Array<[string, string]> })
        ._uniquePairs(ids);
      expect(pairs).toHaveLength(6);
      // No duplicate pairs
      const pairStrs = pairs.map(([x, y]) => [x, y].sort().join(':'));
      expect(new Set(pairStrs).size).toBe(6);
    });
  });
});
