/**
 * Groups service — lifecycle, invitations, membership, pairwise scoring.
 * FR-013, FR-014, TRD §5.5, PRD §5.4.
 *
 * Rules:
 *   - Invited users must explicitly accept (invitation ≠ membership)
 *   - Pairwise scoring covers every unique pair n(n-1)/2
 *   - Former members lose group-only access
 *   - Group authorization checked on every request (TR-011)
 *   - Creator cannot force contact disclosure or override consent
 */

import { prisma } from '../../db';
import { logger } from '../../logger';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../errors';
import { GroupStatus, GroupMemberStatus, GroupMemberRole } from '@prisma/client';
import { computeOverallScore, type UserScoringData } from '../../lib/scoring';
import { z } from 'zod';

// ── Schemas ──────────────────────────────────────────────────────────────────

export const createGroupSchema = z.object({
  name: z.string().min(2).max(80),
  description: z.string().max(500).optional(),
  areaId: z.string().max(60).optional(),
  minBudget: z.number().int().min(0).optional(),
  maxBudget: z.number().int().min(0).optional(),
  currency: z.string().length(3).default('INR'),
  moveWindowStart: z.string().datetime().optional(),
  moveWindowEnd: z.string().datetime().optional(),
  maxMembers: z.number().int().min(2).max(10).default(6),
});

export type CreateGroupInput = z.infer<typeof createGroupSchema>;

// ── Service ───────────────────────────────────────────────────────────────────

export class GroupsService {
  /**
   * Create a group. Creator is auto-added as ACTIVE CREATOR member.
   */
  async createGroup(creatorId: string, input: CreateGroupInput) {
    const group = await prisma.$transaction(async (tx) => {
      const g = await tx.group.create({
        data: {
          creatorId,
          name: input.name,
          description: input.description ?? null,
          areaId: input.areaId ?? null,
          minBudget: input.minBudget ?? null,
          maxBudget: input.maxBudget ?? null,
          currency: input.currency,
          moveWindowStart: input.moveWindowStart ? new Date(input.moveWindowStart) : null,
          moveWindowEnd: input.moveWindowEnd ? new Date(input.moveWindowEnd) : null,
          maxMembers: input.maxMembers,
          status: GroupStatus.OPEN,
        },
      });

      await tx.groupMember.create({
        data: {
          groupId: g.id,
          userId: creatorId,
          role: GroupMemberRole.CREATOR,
          status: GroupMemberStatus.ACTIVE,
          joinedAt: new Date(),
        },
      });

      return g;
    });

    logger.info('Group created', { groupId: group.id, creatorId });
    return group;
  }

  /**
   * Invite a user to a group.
   * Only active members (or creator) can invite.
   */
  async inviteMember(inviterId: string, groupId: string, inviteeId: string) {
    const group = await this._getActiveGroup(groupId);

    // Check inviter is active member
    await this._requireActiveMember(groupId, inviterId);

    // Check group is not full
    const memberCount = await prisma.groupMember.count({
      where: { groupId, status: GroupMemberStatus.ACTIVE },
    });
    if (memberCount >= group.maxMembers) {
      throw new ValidationError('Group is full');
    }

    // Check invitee not already a member or invited
    const existing = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId: inviteeId } },
    });
    if (existing && [GroupMemberStatus.ACTIVE, GroupMemberStatus.INVITED].includes(existing.status)) {
      throw new ConflictError('User is already a member or has been invited');
    }

    await prisma.groupMember.upsert({
      where: { groupId_userId: { groupId, userId: inviteeId } },
      create: { groupId, userId: inviteeId, role: GroupMemberRole.MEMBER, status: GroupMemberStatus.INVITED },
      update: { status: GroupMemberStatus.INVITED, joinedAt: null, leftAt: null },
    });

    logger.info('Member invited to group', { groupId, inviteeId });
  }

  /**
   * Accept group invitation.
   */
  async acceptInvite(userId: string, groupId: string) {
    const membership = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
    });
    if (!membership || membership.status !== GroupMemberStatus.INVITED) {
      throw new NotFoundError('Invitation');
    }

    await prisma.groupMember.update({
      where: { groupId_userId: { groupId, userId } },
      data: { status: GroupMemberStatus.ACTIVE, joinedAt: new Date() },
    });

    logger.info('Group invite accepted', { groupId, userId });
  }

  /**
   * Leave a group. Former members lose access.
   */
  async leaveGroup(userId: string, groupId: string) {
    const membership = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
    });
    if (!membership || membership.status !== GroupMemberStatus.ACTIVE) {
      throw new NotFoundError('Membership');
    }

    await prisma.groupMember.update({
      where: { groupId_userId: { groupId, userId } },
      data: { status: GroupMemberStatus.LEFT, leftAt: new Date() },
    });

    logger.info('User left group', { groupId, userId });
  }

  /**
   * Get group details with pairwise compatibility matrix.
   * TR-011: active membership checked on every request.
   * FR-014 / BR-08: n(n-1)/2 unique pairs, lowest pair highlighted.
   */
  async getGroupWithScores(viewerId: string, groupId: string) {
    // TR-011: check active membership
    await this._requireActiveMember(groupId, viewerId);

    const group = await prisma.group.findUnique({
      where: { id: groupId },
      include: {
        members: {
          where: { status: GroupMemberStatus.ACTIVE },
          include: { user: { select: { id: true, profile: { select: { displayName: true } } } } },
        },
      },
    });

    if (!group) throw new NotFoundError('Group');

    // Calculate all n(n-1)/2 unique pairs
    const memberIds = group.members.map((m) => m.userId);
    const pairs = this._uniquePairs(memberIds);

    // Load scoring data for all members
    const scoringDataMap = await this._loadScoringDataBatch(memberIds);

    const pairScores = pairs.map(([aId, bId]) => {
      const a = scoringDataMap[aId];
      const b = scoringDataMap[bId];
      const result = a && b ? computeOverallScore(a, b) : null;
      const aName = group.members.find((m) => m.userId === aId)?.user.profile?.displayName ?? 'User';
      const bName = group.members.find((m) => m.userId === bId)?.user.profile?.displayName ?? 'User';
      return {
        userA: { id: aId, displayName: aName },
        userB: { id: bId, displayName: bName },
        score: result?.overallScore ?? null,
        categoryScores: result?.categoryScores ?? null,
        unknownFields: result?.unknownFields ?? [],
      };
    });

    // BR-08: average must not hide critical conflicts — also return lowest pair
    const lowestPair = pairScores.reduce(
      (min, p) => (p.score != null && (min.score == null || p.score < (min.score ?? Infinity)) ? p : min),
      pairScores[0] ?? { score: null },
    );

    const validScores = pairScores.map((p) => p.score).filter((s): s is number => s != null);
    const avgScore =
      validScores.length > 0
        ? Math.round(validScores.reduce((a, b) => a + b, 0) / validScores.length)
        : null;

    return {
      group: { id: group.id, name: group.name, status: group.status, maxMembers: group.maxMembers },
      members: group.members.map((m) => ({
        userId: m.userId,
        displayName: m.user.profile?.displayName ?? 'User',
        role: m.role,
      })),
      pairScores,
      lowestPair,
      avgScore,
    };
  }

  // ── Private helpers ───────────────────────────────────────────────────────

  /** Generate all unique pairs from an array of IDs */
  private _uniquePairs(ids: string[]): Array<[string, string]> {
    const pairs: Array<[string, string]> = [];
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        pairs.push([ids[i]!, ids[j]!]);
      }
    }
    return pairs;
  }

  private async _getActiveGroup(groupId: string) {
    const group = await prisma.group.findUnique({ where: { id: groupId } });
    if (!group || group.status === GroupStatus.ARCHIVED) throw new NotFoundError('Group');
    return group;
  }

  private async _requireActiveMember(groupId: string, userId: string) {
    const membership = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
    });
    if (!membership || membership.status !== GroupMemberStatus.ACTIVE) {
      throw new ForbiddenError('Not an active member of this group');
    }
    return membership;
  }

  private async _loadScoringDataBatch(userIds: string[]): Promise<Record<string, UserScoringData>> {
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: {
        id: true,
        lifestylePreferences: true,
        schedules: true,
        budgetPreference: true,
        locationPreferences: true,
      },
    });

    return Object.fromEntries(
      users.map((u) => [
        u.id,
        {
          lifestyle: u.lifestylePreferences,
          schedules: u.schedules.map((s) => ({
            category: s.category,
            startMin: s.startMin,
            endMin: s.endMin,
            dayPattern: s.dayPattern,
            approximate: s.approximate,
          })),
          budget: u.budgetPreference
            ? { minBudget: u.budgetPreference.minBudget, maxBudget: u.budgetPreference.maxBudget, currency: u.budgetPreference.currency }
            : null,
          locations: u.locationPreferences.map((l) => ({
            cityId: l.cityId, areaId: l.areaId, preferenceLevel: l.preferenceLevel,
          })),
          moveTimeline: null,
        } as UserScoringData,
      ]),
    );
  }
}

export const groupsService = new GroupsService();
