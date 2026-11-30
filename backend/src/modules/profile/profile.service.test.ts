/**
 * Profile service unit tests.
 */

jest.mock('../../db', () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    userProfile: {
      upsert: jest.fn(),
      updateMany: jest.fn(),
    },
    lifestylePreference: { upsert: jest.fn() },
    schedule: {
      create: jest.fn(),
      findUnique: jest.fn(),
      delete: jest.fn(),
    },
    budgetPreference: { upsert: jest.fn() },
    locationPreference: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
      findMany: jest.fn(),
    },
    refreshToken: { updateMany: jest.fn() },
    $transaction: jest.fn((fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        user: { update: jest.fn() },
        userProfile: { updateMany: jest.fn() },
        refreshToken: { updateMany: jest.fn() },
        locationPreference: { deleteMany: jest.fn(), createMany: jest.fn() },
      }),
    ),
  },
}));

import { profileService } from './profile.service';
import { prisma } from '../../db';

const mp = prisma as jest.Mocked<typeof prisma>;

describe('ProfileService', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('getPublicProfile', () => {
    it('throws NotFoundError if user is deleted', async () => {
      (mp.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'u2',
        status: 'DELETED',
        profile: null,
        lifestylePreferences: null,
        schedules: [],
        locationPreferences: [],
        budgetPreference: null,
        verificationRecords: [],
      });
      await expect(profileService.getPublicProfile('u1', 'u2')).rejects.toMatchObject({
        code: 'RESOURCE_NOT_FOUND',
      });
    });

    it('throws NotFoundError if profile is HIDDEN to other users', async () => {
      (mp.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'u2',
        status: 'ACTIVE',
        profile: { visibility: 'HIDDEN' },
        lifestylePreferences: null,
        schedules: [],
        locationPreferences: [],
        budgetPreference: null,
        verificationRecords: [],
      });
      await expect(profileService.getPublicProfile('u1', 'u2')).rejects.toMatchObject({
        code: 'RESOURCE_NOT_FOUND',
      });
    });
  });

  describe('deleteSchedule', () => {
    it('throws ForbiddenError if schedule belongs to another user', async () => {
      (mp.schedule.findUnique as jest.Mock).mockResolvedValue({ userId: 'other-user' });
      await expect(profileService.deleteSchedule('u1', 'schedule-id')).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
    });
  });

  describe('upsertBudget', () => {
    it('calls prisma with correct data', async () => {
      (mp.budgetPreference.upsert as jest.Mock).mockResolvedValue({});
      await profileService.upsertBudget('u1', {
        minBudget: 5000,
        maxBudget: 15000,
        currency: 'INR',
        period: 'monthly',
        expenseAssumptions: null,
      });
      expect(mp.budgetPreference.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'u1' } }),
      );
    });
  });
});
