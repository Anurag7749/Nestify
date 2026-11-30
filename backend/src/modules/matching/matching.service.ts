/**
 * Matching service — eligibility filters, scoring, caching, paginated discovery.
 * TRD §5.1 processing pipeline.
 */

import { prisma } from '../../db';
import { redis } from '../../redis';
import { logger } from '../../logger';
import { computeOverallScore, SCORE_VERSION, type UserScoringData } from '../../lib/scoring';
import { ProfileVisibility, UserStatus } from '@prisma/client';

const MATCH_CACHE_TTL = 60 * 60; // 1 hour

export interface DiscoveryResult {
  userId: string;
  displayName: string;
  occupationType: string | null;
  score: number;
  categoryScores: Record<string, number | null>;
  coverage: number;
  scoreVersion: string;
  alignments: string[];
  differences: string[];
  unknownFields: string[];
  verification: Array<{ type: string; checkedAt: Date | null }>;
}

export interface DiscoveryPage {
  items: DiscoveryResult[];
  total: number;
  page: number;
  pageSize: number;
}

export class MatchingService {
  /**
   * Run the full TRD §5.1 pipeline for a given user.
   * Returns paginated, scored, filtered candidates.
   */
  async discover(
    userId: string,
    opts: { page?: number; pageSize?: number; cityId?: string } = {},
  ): Promise<DiscoveryPage> {
    const page = Math.max(1, opts.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, opts.pageSize ?? 20));

    // Step 1 — load viewer data for scoring
    const viewer = await this._loadScoringData(userId);

    // Step 2 — fetch candidate IDs (active, discoverable, same city filter)
    const candidates = await this._fetchEligibleCandidates(userId, opts.cityId);

    // Step 3 — score candidates, exclude blocked
    const blocks = await prisma.block.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      select: { blockerId: true, blockedId: true },
    });
    const blockedSet = new Set(
      blocks.map((b) => (b.blockerId === userId ? b.blockedId : b.blockerId)),
    );

    const scored: Array<{ candidateId: string; result: ReturnType<typeof computeOverallScore> }> = [];

    for (const candidateId of candidates) {
      if (blockedSet.has(candidateId)) continue;

      // Try cache first
      const cacheKey = `match:${[userId, candidateId].sort().join(':')}`;
      const cached = await redis.get(cacheKey).catch(() => null);
      if (cached) {
        const parsed = JSON.parse(cached) as ReturnType<typeof computeOverallScore>;
        scored.push({ candidateId, result: parsed });
        continue;
      }

      const candidateData = await this._loadScoringData(candidateId);
      const result = computeOverallScore(viewer, candidateData);

      // Persist to matches table
      await prisma.match.upsert({
        where: { userAId_userBId: { userAId: userId < candidateId ? userId : candidateId, userBId: userId < candidateId ? candidateId : userId } },
        create: {
          userAId: userId < candidateId ? userId : candidateId,
          userBId: userId < candidateId ? candidateId : userId,
          score: result.overallScore,
          categoryScores: result.categoryScores as object,
          scoreVersion: SCORE_VERSION,
        },
        update: {
          score: result.overallScore,
          categoryScores: result.categoryScores as object,
          scoreVersion: SCORE_VERSION,
          calculatedAt: new Date(),
        },
      }).catch((err: Error) => logger.warn('Match upsert failed', { message: err.message }));

      // Cache the result
      await redis.setex(cacheKey, MATCH_CACHE_TTL, JSON.stringify(result)).catch(() => null);
      scored.push({ candidateId, result });
    }

    // Sort by score descending
    scored.sort((a, b) => b.result.overallScore - a.result.overallScore);

    const total = scored.length;
    const slice = scored.slice((page - 1) * pageSize, page * pageSize);

    // Load profile previews for the page
    const profileMap = await this._loadProfilePreviews(slice.map((s) => s.candidateId));

    const items: DiscoveryResult[] = slice.map(({ candidateId, result }) => {
      const p = profileMap[candidateId];
      return {
        userId: candidateId,
        displayName: p?.displayName ?? 'User',
        occupationType: p?.occupationType ?? null,
        score: result.overallScore,
        categoryScores: result.categoryScores as Record<string, number | null>,
        coverage: result.coverage,
        scoreVersion: result.scoreVersion,
        alignments: result.alignments,
        differences: result.differences,
        unknownFields: result.unknownFields,
        verification: p?.verification ?? [],
      };
    });

    return { items, total, page, pageSize };
  }

  // ── Private helpers ──────────────────────────────────────────────────────

  private async _fetchEligibleCandidates(userId: string, cityId?: string): Promise<string[]> {
    // Step 1: active, discoverable profiles only (BR-01)
    const profiles = await prisma.userProfile.findMany({
      where: {
        visibility: ProfileVisibility.DISCOVERABLE,
        userId: { not: userId },
        user: {
          status: UserStatus.ACTIVE,
        },
      },
      select: {
        userId: true,
        user: {
          select: {
            locationPreferences: cityId
              ? { where: { cityId }, select: { userId: true } }
              : { select: { userId: true } },
          },
        },
      },
    });

    // If cityId filter provided, only return users who have that city preference
    return profiles
      .filter((p) => !cityId || p.user.locationPreferences.length > 0)
      .map((p) => p.userId);
  }

  private async _loadScoringData(userId: string): Promise<UserScoringData> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        lifestylePreferences: true,
        schedules: true,
        budgetPreference: true,
        locationPreferences: true,
        profile: { select: { updatedAt: true } },
      },
    });

    return {
      lifestyle: user?.lifestylePreferences ?? null,
      schedules: (user?.schedules ?? []).map((s) => ({
        category: s.category,
        startMin: s.startMin,
        endMin: s.endMin,
        dayPattern: s.dayPattern,
        approximate: s.approximate,
      })),
      budget: user?.budgetPreference
        ? {
            minBudget: user.budgetPreference.minBudget,
            maxBudget: user.budgetPreference.maxBudget,
            currency: user.budgetPreference.currency,
          }
        : null,
      locations: (user?.locationPreferences ?? []).map((l) => ({
        cityId: l.cityId,
        areaId: l.areaId,
        preferenceLevel: l.preferenceLevel,
      })),
      moveTimeline: null, // TODO: add moveTimeline fields to schema in next iteration
    };
  }

  private async _loadProfilePreviews(userIds: string[]): Promise<
    Record<string, { displayName: string; occupationType: string | null; verification: Array<{ type: string; checkedAt: Date | null }> }>
  > {
    if (userIds.length === 0) return {};

    const profiles = await prisma.userProfile.findMany({
      where: { userId: { in: userIds } },
      select: {
        userId: true,
        displayName: true,
        occupationType: true,
        user: {
          select: {
            verificationRecords: {
              where: { status: 'VERIFIED' },
              select: { type: true, checkedAt: true },
            },
          },
        },
      },
    });

    return Object.fromEntries(
      profiles.map((p) => [
        p.userId,
        {
          displayName: p.displayName,
          occupationType: p.occupationType,
          verification: p.user.verificationRecords,
        },
      ]),
    );
  }
}

export const matchingService = new MatchingService();
