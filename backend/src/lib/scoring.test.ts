/**
 * Scoring engine unit tests — TRD §5, §13
 * TR-007: deterministic for fixed input + scoring version
 */

import {
  overlapMinutes,
  scoreLifestyle,
  scoreBudget,
  scoreLocation,
  scoreMoveTimeline,
  scoreSchedule,
  computeOverallScore,
  SCORE_VERSION,
} from './scoring';

describe('overlapMinutes', () => {
  it('returns correct overlap for simple intervals', () => {
    expect(overlapMinutes(60, 120, 90, 150)).toBe(30);
    expect(overlapMinutes(0, 60, 61, 120)).toBe(0);
    expect(overlapMinutes(100, 200, 100, 200)).toBe(100);
  });

  it('handles no overlap', () => {
    expect(overlapMinutes(0, 100, 200, 300)).toBe(0);
  });

  it('handles overnight wrap (e.g., sleep 23:00-07:00)', () => {
    // 23:00 = 1380, 07:00 = 420
    // Both sleep at same time → full overlap of one window
    const overlap = overlapMinutes(1380, 420, 1380, 420);
    expect(overlap).toBeGreaterThan(0);
  });
});

describe('scoreLifestyle', () => {
  const baseA = {
    cleanlinessLevel: 4,
    cleanlinessImportance: 'PREFERRED',
    guestPolicy: 'rarely',
    guestImportance: 'MUST_HAVE',
    foodHabits: 'veg',
    foodImportance: 'PREFERRED',
    noiseLevel: 'quiet',
    noiseImportance: 'PREFERRED',
    petsAllowed: false,
    petsImportance: 'FLEXIBLE',
    workFromHome: 'hybrid',
    wfhImportance: 'FLEXIBLE',
    smoking: false,
    smokingImportance: 'MUST_HAVE',
    alcohol: 'occasionally',
    alcoholImportance: 'FLEXIBLE',
  };

  it('returns 100 when preferences are identical', () => {
    const result = scoreLifestyle(baseA, baseA);
    expect(result.score).toBe(100);
    expect(result.differences).toHaveLength(0);
    expect(result.hasData).toBe(true);
  });

  it('returns lower score for mismatched must-have', () => {
    const b = { ...baseA, guestPolicy: 'often' }; // must-have conflict
    const result = scoreLifestyle(baseA, b);
    expect(result.score).toBeLessThan(100);
    expect(result.differences).toContain('guests');
  });

  it('marks missing fields as unknown (not 100)', () => {
    const b = { ...baseA, cleanlinessLevel: null, foodHabits: null };
    const result = scoreLifestyle(baseA, b);
    expect(result.unknownFields).toContain('cleanliness');
    expect(result.unknownFields).toContain('food habits');
    // Score must NOT be 100 because of missing data (§5.3)
    expect(result.score).toBeLessThan(100);
  });

  it('is deterministic — same output for same input', () => {
    const r1 = scoreLifestyle(baseA, baseA);
    const r2 = scoreLifestyle(baseA, baseA);
    expect(r1.score).toBe(r2.score);
  });
});

describe('scoreBudget', () => {
  it('returns 100 for identical ranges', () => {
    const b = { minBudget: 5000, maxBudget: 15000, currency: 'INR' };
    expect(scoreBudget(b, b).score).toBe(100);
  });

  it('returns 0 for non-overlapping ranges', () => {
    const a = { minBudget: 5000, maxBudget: 8000, currency: 'INR' };
    const b = { minBudget: 20000, maxBudget: 30000, currency: 'INR' };
    expect(scoreBudget(a, b).score).toBe(0);
  });

  it('returns 0 for different currencies', () => {
    const a = { minBudget: 5000, maxBudget: 15000, currency: 'INR' };
    const b = { minBudget: 500, maxBudget: 1500, currency: 'USD' };
    expect(scoreBudget(a, b).score).toBe(0);
  });

  it('returns 0 and hasData=false when null', () => {
    const result = scoreBudget(null, null);
    expect(result.score).toBe(0);
    expect(result.hasData).toBe(false);
  });
});

describe('scoreLocation', () => {
  it('returns 0 for different cities', () => {
    const a = [{ cityId: 'bengaluru', areaId: 'koramangala', preferenceLevel: 1 }];
    const b = [{ cityId: 'mumbai', areaId: 'bandra', preferenceLevel: 1 }];
    expect(scoreLocation(a, b).score).toBe(0);
  });

  it('returns >0 for same city', () => {
    const a = [{ cityId: 'bengaluru', areaId: 'koramangala', preferenceLevel: 1 }];
    const b = [{ cityId: 'bengaluru', areaId: 'hsr-layout', preferenceLevel: 1 }];
    expect(scoreLocation(a, b).score).toBeGreaterThan(0);
  });

  it('returns high score for identical area', () => {
    const a = [{ cityId: 'bengaluru', areaId: 'koramangala', preferenceLevel: 1 }];
    expect(scoreLocation(a, a).score).toBeGreaterThanOrEqual(80);
  });
});

describe('scoreMoveTimeline', () => {
  it('returns 100 for identical windows', () => {
    const t = { moveFrom: new Date('2027-01-01'), moveTo: new Date('2027-02-01') };
    expect(scoreMoveTimeline(t, t).score).toBe(100);
  });

  it('returns 0 for non-overlapping windows', () => {
    const a = { moveFrom: new Date('2027-01-01'), moveTo: new Date('2027-01-15') };
    const b = { moveFrom: new Date('2027-03-01'), moveTo: new Date('2027-04-01') };
    expect(scoreMoveTimeline(a, b).score).toBe(0);
  });
});

describe('computeOverallScore', () => {
  it('returns correct version', () => {
    const empty = { lifestyle: null, schedules: [], budget: null, locations: [], moveTimeline: null };
    const result = computeOverallScore(empty, empty);
    expect(result.scoreVersion).toBe(SCORE_VERSION);
  });

  it('marks all unknown when no data provided', () => {
    const empty = { lifestyle: null, schedules: [], budget: null, locations: [], moveTimeline: null };
    const result = computeOverallScore(empty, empty);
    expect(result.unknownFields).toContain('lifestyle');
    expect(result.unknownFields).toContain('budget');
    expect(result.overallScore).toBe(0);
  });

  it('is deterministic — same input produces same score', () => {
    const a = {
      lifestyle: { cleanlinessLevel: 3, guestPolicy: 'occasionally' },
      schedules: [],
      budget: { minBudget: 8000, maxBudget: 12000, currency: 'INR' },
      locations: [{ cityId: 'bengaluru', areaId: 'hsr-layout', preferenceLevel: 1 }],
      moveTimeline: { moveFrom: new Date('2027-02-01'), moveTo: new Date('2027-03-01') },
    };
    const r1 = computeOverallScore(a, a);
    const r2 = computeOverallScore(a, a);
    expect(r1.overallScore).toBe(r2.overallScore);
    expect(r1.categoryScores).toEqual(r2.categoryScores);
  });
});
