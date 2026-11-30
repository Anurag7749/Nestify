/**
 * Profile service — CRUD for profile, lifestyle, schedule, budget, location.
 *
 * Privacy controls:
 *   PRD-AC-04 — Private fields not exposed to unmatched users.
 *   BR-09     — Pause discovery without deleting account.
 *   TR-014    — Deletion workflow.
 */

import { prisma } from '../../db';
import { logger } from '../../logger';
import { NotFoundError, ForbiddenError } from '../../errors';
import { UserStatus, ProfileVisibility } from '@prisma/client';
import type {
  UpdateProfileInput,
  UpdateLifestyleInput,
  CreateScheduleInput,
  UpdateBudgetInput,
  UpdateLocationInput,
} from './profile.schema';

// ── Profile ──────────────────────────────────────────────────────────────────

export class ProfileService {
  /**
   * Get own full profile (all fields visible to self).
   */
  async getMyProfile(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        phone: true,
        status: true,
        createdAt: true,
        profile: true,
        lifestylePreferences: true,
        schedules: {
          where: { userId },
          orderBy: { createdAt: 'asc' },
        },
        locationPreferences: true,
        budgetPreference: true,
        verificationRecords: {
          select: { id: true, type: true, status: true, checkedAt: true, expiresAt: true },
        },
      },
    });

    if (!user) throw new NotFoundError('User');
    return user;
  }

  /**
   * Get a public view of another user's profile.
   * Respects field-level visibility: only returns fields safe for discovery.
   * PRD-AC-04: Private schedule/location details are not exposed.
   */
  async getPublicProfile(viewerId: string, targetUserId: string) {
    // Check target user is discoverable
    const target = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        status: true,
        profile: { select: { displayName: true, bio: true, occupationType: true, visibility: true, updatedAt: true } },
        lifestylePreferences: {
          select: {
            cleanlinessLevel: true, cleanlinessImportance: true,
            guestPolicy: true, guestImportance: true,
            foodHabits: true, foodImportance: true,
            noiseLevel: true, noiseImportance: true,
            petsAllowed: true, petsImportance: true,
            workFromHome: true, wfhImportance: true,
            smoking: true, smokingImportance: true,
            alcohol: true, alcoholImportance: true,
          },
        },
        schedules: {
          select: { category: true, startMin: true, endMin: true, dayPattern: true, timezone: true, approximate: true },
        },
        locationPreferences: {
          select: { cityId: true, areaId: true, preferenceLevel: true },
        },
        budgetPreference: {
          select: { minBudget: true, maxBudget: true, currency: true, period: true },
        },
        verificationRecords: {
          where: { status: 'VERIFIED' },
          select: { type: true, checkedAt: true },
        },
      },
    });

    if (
      !target ||
      target.status === UserStatus.DELETED ||
      target.status === UserStatus.SUSPENDED
    ) {
      throw new NotFoundError('Profile');
    }

    if (target.profile?.visibility !== ProfileVisibility.DISCOVERABLE) {
      // Only viewer themselves can always see their own profile
      if (viewerId !== targetUserId) throw new NotFoundError('Profile');
    }

    // Never expose email, phone, or exact home/work location
    return target;
  }

  /**
   * Create or update profile fields.
   */
  async upsertProfile(userId: string, input: UpdateProfileInput) {
    const profile = await prisma.userProfile.upsert({
      where: { userId },
      create: {
        userId,
        displayName: input.displayName ?? 'New User',
        bio: input.bio ?? null,
        occupationType: input.occupationType ?? null,
        visibility: (input.visibility as ProfileVisibility) ?? ProfileVisibility.DISCOVERABLE,
      },
      update: {
        ...(input.displayName !== undefined && { displayName: input.displayName }),
        ...(input.bio !== undefined && { bio: input.bio }),
        ...(input.occupationType !== undefined && { occupationType: input.occupationType }),
        ...(input.visibility !== undefined && { visibility: input.visibility as ProfileVisibility }),
      },
    });
    logger.info('Profile updated', { userId });
    return profile;
  }

  /**
   * Pause or resume discovery (BR-09).
   */
  async setVisibility(userId: string, visibility: ProfileVisibility) {
    await prisma.userProfile.upsert({
      where: { userId },
      create: { userId, displayName: 'User', visibility },
      update: { visibility },
    });
    logger.info('Visibility changed', { userId, visibility });
  }

  // ── Lifestyle ────────────────────────────────────────────────────────────

  async upsertLifestyle(userId: string, input: UpdateLifestyleInput) {
    const data = {
      cleanlinessLevel: input.cleanlinessLevel,
      cleanlinessImportance: input.cleanlinessImportance ?? null,
      guestPolicy: input.guestPolicy ?? null,
      guestImportance: input.guestImportance ?? null,
      foodHabits: input.foodHabits ?? null,
      foodImportance: input.foodImportance ?? null,
      noiseLevel: input.noiseLevel ?? null,
      noiseImportance: input.noiseImportance ?? null,
      petsAllowed: input.petsAllowed ?? null,
      petsImportance: input.petsImportance ?? null,
      workFromHome: input.workFromHome ?? null,
      wfhImportance: input.wfhImportance ?? null,
      smoking: input.smoking ?? null,
      smokingImportance: input.smokingImportance ?? null,
      alcohol: input.alcohol ?? null,
      alcoholImportance: input.alcoholImportance ?? null,
    };

    const pref = await prisma.lifestylePreference.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
    logger.info('Lifestyle preferences updated', { userId });
    return pref;
  }

  // ── Schedules ────────────────────────────────────────────────────────────

  async createSchedule(userId: string, input: CreateScheduleInput) {
    const schedule = await prisma.schedule.create({
      data: {
        userId,
        category: input.category as import('@prisma/client').ScheduleCategory,
        startMin: input.startMin,
        endMin: input.endMin,
        dayPattern: input.dayPattern as import('@prisma/client').DayPattern[],
        timezone: input.timezone,
        approximate: input.approximate,
      },
    });
    logger.info('Schedule created', { userId, scheduleId: schedule.id });
    return schedule;
  }

  async deleteSchedule(userId: string, scheduleId: string) {
    const schedule = await prisma.schedule.findUnique({
      where: { id: scheduleId },
      select: { userId: true },
    });
    if (!schedule) throw new NotFoundError('Schedule');
    if (schedule.userId !== userId) throw new ForbiddenError();

    await prisma.schedule.delete({ where: { id: scheduleId } });
    logger.info('Schedule deleted', { userId, scheduleId });
  }

  // ── Budget ───────────────────────────────────────────────────────────────

  async upsertBudget(userId: string, input: UpdateBudgetInput) {
    const budget = await prisma.budgetPreference.upsert({
      where: { userId },
      create: { userId, ...input },
      update: input,
    });
    logger.info('Budget updated', { userId });
    return budget;
  }

  // ── Location ─────────────────────────────────────────────────────────────

  async replaceLocationPreferences(userId: string, input: UpdateLocationInput) {
    // Replace all existing preferences in a transaction
    await prisma.$transaction(async (tx) => {
      await tx.locationPreference.deleteMany({ where: { userId } });
      if (input.locations.length > 0) {
        await tx.locationPreference.createMany({
          data: input.locations.map((l) => ({
            userId,
            cityId: l.cityId,
            areaId: l.areaId,
            preferenceLevel: l.preferenceLevel,
          })),
        });
      }
    });
    logger.info('Location preferences updated', { userId });
    return prisma.locationPreference.findMany({ where: { userId } });
  }

  // ── Deletion ─────────────────────────────────────────────────────────────

  /**
   * Soft-delete: mark user as DELETED and hide profile.
   * Hard deletion / anonymisation is handled by a background job per TR-014.
   */
  async requestDeletion(userId: string) {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { status: UserStatus.DELETED },
      });
      await tx.userProfile.updateMany({
        where: { userId },
        data: { visibility: ProfileVisibility.HIDDEN },
      });
      // Revoke all sessions
      await tx.refreshToken.updateMany({
        where: { userId },
        data: { revokedAt: new Date() },
      });
    });
    logger.info('Account deletion requested', { userId });
  }
}

export const profileService = new ProfileService();
