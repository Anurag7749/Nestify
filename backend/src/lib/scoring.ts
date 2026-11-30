/**
 * Scoring engine — TRD §5
 *
 * Overall = 0.35 × Lifestyle + 0.25 × Schedule + 0.15 × Location + 0.15 × Budget + 0.10 × MoveTimeline
 *
 * Design decisions:
 *   - TR-007: deterministic for fixed input + scoring version
 *   - §5.3:  missing/stale data is never treated as perfect match
 *   - §5.4:  schedule overlap uses day-aware intervals in user-declared timezone
 *   - §5.5:  budget uses interval overlap; location uses area set intersection
 */

// ── Types ──────────────────────────────────────────────────────────────────

export interface CategoryScores {
  lifestyle: number | null;
  schedule: number | null;
  location: number | null;
  budget: number | null;
  moveTimeline: number | null;
}

export interface ScoreExplanation {
  categoryScores: CategoryScores;
  overallScore: number;
  coverage: number;         // 0-1, fraction of categories with data
  scoreVersion: string;
  calculatedAt: string;     // ISO timestamp
  alignments: string[];     // human-readable matched items
  differences: string[];    // human-readable differences
  unknownFields: string[];  // fields missing from one/both sides
}

// ── Weights (configurable, versioned) ─────────────────────────────────────

export const WEIGHTS = {
  lifestyle:    0.35,
  schedule:     0.25,
  location:     0.15,
  budget:       0.15,
  moveTimeline: 0.10,
} as const;

export const SCORE_VERSION = '1.0.0';

// ── Lifestyle scoring ──────────────────────────────────────────────────────

interface LifestylePrefs {
  cleanlinessLevel?: number | null;
  cleanlinessImportance?: string | null;
  guestPolicy?: string | null;
  guestImportance?: string | null;
  foodHabits?: string | null;
  foodImportance?: string | null;
  noiseLevel?: string | null;
  noiseImportance?: string | null;
  petsAllowed?: boolean | null;
  petsImportance?: string | null;
  workFromHome?: string | null;
  wfhImportance?: string | null;
  smoking?: boolean | null;
  smokingImportance?: string | null;
  alcohol?: string | null;
  alcoholImportance?: string | null;
}

interface LifestyleResult {
  score: number;
  alignments: string[];
  differences: string[];
  unknownFields: string[];
  hasData: boolean;
}

function importanceWeight(level: string | null | undefined): number {
  if (level === 'MUST_HAVE') return 1.5;
  if (level === 'PREFERRED') return 1.0;
  return 0.6; // FLEXIBLE
}

export function scoreLifestyle(a: LifestylePrefs, b: LifestylePrefs): LifestyleResult {
  const alignments: string[] = [];
  const differences: string[] = [];
  const unknownFields: string[] = [];

  let totalWeight = 0;
  let weightedScore = 0;

  function compareField(
    fieldName: string,
    aVal: unknown,
    bVal: unknown,
    importance: string | null | undefined,
    isMatch: (x: unknown, y: unknown) => boolean,
  ) {
    const w = importanceWeight(importance);
    totalWeight += w;

    if (aVal == null || bVal == null) {
      unknownFields.push(fieldName);
      // §5.3: missing data gets 0 score contribution, not full score
      return;
    }

    if (isMatch(aVal, bVal)) {
      weightedScore += w * 100;
      alignments.push(fieldName);
    } else {
      differences.push(fieldName);
    }
  }

  // Cleanliness: within 1 level = match
  compareField('cleanliness', a.cleanlinessLevel, b.cleanlinessLevel, a.cleanlinessImportance, (x, y) =>
    Math.abs((x as number) - (y as number)) <= 1,
  );

  compareField('guests', a.guestPolicy, b.guestPolicy, a.guestImportance, (x, y) => x === y);
  compareField('food habits', a.foodHabits, b.foodHabits, a.foodImportance, (x, y) =>
    x === y || x === 'any' || y === 'any',
  );
  compareField('noise level', a.noiseLevel, b.noiseLevel, a.noiseImportance, (x, y) => x === y);
  compareField('pets', a.petsAllowed, b.petsAllowed, a.petsImportance, (x, y) => x === y);
  compareField('work from home', a.workFromHome, b.workFromHome, a.wfhImportance, (x, y) => x === y);
  compareField('smoking', a.smoking, b.smoking, a.smokingImportance, (x, y) => x === y);
  compareField('alcohol', a.alcohol, b.alcohol, a.alcoholImportance, (x, y) =>
    x === y || (x !== 'regularly' && y !== 'regularly'),
  );

  const score = totalWeight > 0 ? Math.round(weightedScore / totalWeight) : 0;
  return {
    score,
    alignments,
    differences,
    unknownFields,
    hasData: totalWeight > 0,
  };
}

// ── Schedule scoring (TRD §5.4) ───────────────────────────────────────────

interface ScheduleBlock {
  category: string;
  startMin: number; // minutes from midnight
  endMin: number;
  dayPattern: string[];
  approximate: boolean;
}

/** Overlap of two intervals [aStart, aEnd) and [bStart, bEnd) in minutes */
export function overlapMinutes(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  // Handle overnight wrap (e.g., sleep 23:00-07:00 → endMin < startMin)
  if (aEnd < aStart) {
    // Split at midnight: [aStart, 1440) ∪ [0, aEnd)
    return (
      overlapMinutes(aStart, 1440, bStart, bEnd) +
      overlapMinutes(0, aEnd, bStart, bEnd)
    );
  }
  if (bEnd < bStart) {
    return (
      overlapMinutes(aStart, aEnd, bStart, 1440) +
      overlapMinutes(aStart, aEnd, 0, bEnd)
    );
  }
  const start = Math.max(aStart, bStart);
  const end = Math.min(aEnd, bEnd);
  return Math.max(0, end - start);
}

/** Fraction of days that two dayPatterns share */
function dayOverlap(a: string[], b: string[]): number {
  const allDays = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
  const expand = (p: string[]): Set<string> => {
    const s = new Set<string>();
    p.forEach((d) => {
      if (d === 'WEEKDAYS') allDays.slice(0, 5).forEach((x) => s.add(x));
      else if (d === 'WEEKENDS') allDays.slice(5).forEach((x) => s.add(x));
      else if (d === 'DAILY') allDays.forEach((x) => s.add(x));
      else s.add(d);
    });
    return s;
  };
  const setA = expand(a);
  const setB = expand(b);
  const intersection = [...setA].filter((d) => setB.has(d)).length;
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

export function scoreSchedule(
  aSchedules: ScheduleBlock[],
  bSchedules: ScheduleBlock[],
): { score: number; hasData: boolean } {
  if (aSchedules.length === 0 || bSchedules.length === 0) {
    return { score: 0, hasData: false };
  }

  // For sleep blocks: more overlap = better alignment
  const aSleep = aSchedules.filter((s) => s.category === 'SLEEP');
  const bSleep = bSchedules.filter((s) => s.category === 'SLEEP');

  // For work/study blocks: moderate overlap = ok; identical hours = great
  const aWork = aSchedules.filter((s) => ['WORK', 'STUDY'].includes(s.category));
  const bWork = bSchedules.filter((s) => ['WORK', 'STUDY'].includes(s.category));

  let totalScore = 0;
  let components = 0;

  if (aSleep.length > 0 && bSleep.length > 0) {
    const s = aSleep[0]!, b2 = bSleep[0]!;
    const dayFrac = dayOverlap(s.dayPattern, b2.dayPattern);
    const totalMins = 24 * 60;
    const overlap = overlapMinutes(s.startMin, s.endMin, b2.startMin, b2.endMin);
    const sleepWindow = Math.max(
      s.endMin > s.startMin ? s.endMin - s.startMin : 1440 - s.startMin + s.endMin,
      1,
    );
    const fraction = overlap / sleepWindow;
    totalScore += fraction * dayFrac * 100 / (totalMins / sleepWindow);
    totalScore += fraction * 100 * 0.8; // weight sleep overlap heavily
    components += 2;
  }

  if (aWork.length > 0 && bWork.length > 0) {
    const w1 = aWork[0]!, w2 = bWork[0]!;
    const dayFrac = dayOverlap(w1.dayPattern, w2.dayPattern);
    const overlap = overlapMinutes(w1.startMin, w1.endMin, w2.startMin, w2.endMin);
    const window = Math.max(w1.endMin - w1.startMin, 1);
    totalScore += (overlap / window) * dayFrac * 100;
    components++;
  }

  const score = components > 0 ? Math.round(Math.min(100, totalScore / components)) : 50;
  return { score, hasData: true };
}

// ── Budget scoring (TRD §5.5) ─────────────────────────────────────────────

interface BudgetPrefs {
  minBudget: number;
  maxBudget: number;
  currency: string;
}

export function scoreBudget(a: BudgetPrefs | null, b: BudgetPrefs | null): { score: number; hasData: boolean } {
  if (!a || !b) return { score: 0, hasData: false };
  if (a.currency !== b.currency) return { score: 0, hasData: true }; // incompatible currencies

  const overlapMin = Math.max(a.minBudget, b.minBudget);
  const overlapMax = Math.min(a.maxBudget, b.maxBudget);
  const overlapAmount = Math.max(0, overlapMax - overlapMin);

  const rangeA = Math.max(a.maxBudget - a.minBudget, 1);
  const rangeB = Math.max(b.maxBudget - b.minBudget, 1);
  const avgRange = (rangeA + rangeB) / 2;

  const score = Math.round(Math.min(100, (overlapAmount / avgRange) * 100));
  return { score, hasData: true };
}

// ── Location scoring (TRD §5.5) ───────────────────────────────────────────

interface LocationPref {
  cityId: string;
  areaId: string;
  preferenceLevel: number;
}

export function scoreLocation(
  a: LocationPref[],
  b: LocationPref[],
): { score: number; hasData: boolean } {
  if (a.length === 0 || b.length === 0) return { score: 0, hasData: false };

  // Same city at minimum
  const citiesA = new Set(a.map((l) => l.cityId));
  const citiesB = new Set(b.map((l) => l.cityId));
  const sharedCities = [...citiesA].filter((c) => citiesB.has(c));

  if (sharedCities.length === 0) return { score: 0, hasData: true };

  // Area overlap within shared cities
  const areasA = new Set(a.filter((l) => sharedCities.includes(l.cityId)).map((l) => l.areaId));
  const areasB = new Set(b.filter((l) => sharedCities.includes(l.cityId)).map((l) => l.areaId));
  const sharedAreas = [...areasA].filter((ar) => areasB.has(ar)).length;
  const totalAreas = new Set([...areasA, ...areasB]).size;

  const areaScore = totalAreas > 0 ? (sharedAreas / totalAreas) * 100 : 50;
  // Bonus for city match
  const cityBonus = (sharedCities.length / Math.max(citiesA.size, citiesB.size)) * 20;

  return { score: Math.min(100, Math.round(areaScore + cityBonus)), hasData: true };
}

// ── Move timeline scoring ─────────────────────────────────────────────────

interface MoveTimeline {
  moveFrom: Date;
  moveTo: Date;
}

export function scoreMoveTimeline(
  a: MoveTimeline | null,
  b: MoveTimeline | null,
): { score: number; hasData: boolean } {
  if (!a || !b) return { score: 0, hasData: false };

  // Overlap of move windows
  const overlapStart = new Date(Math.max(a.moveFrom.getTime(), b.moveFrom.getTime()));
  const overlapEnd = new Date(Math.min(a.moveTo.getTime(), b.moveTo.getTime()));
  const overlapDays = Math.max(0, (overlapEnd.getTime() - overlapStart.getTime()) / 86400000);

  const windowA = Math.max((a.moveTo.getTime() - a.moveFrom.getTime()) / 86400000, 1);
  const windowB = Math.max((b.moveTo.getTime() - b.moveFrom.getTime()) / 86400000, 1);
  const avgWindow = (windowA + windowB) / 2;

  const score = Math.round(Math.min(100, (overlapDays / avgWindow) * 100));
  return { score, hasData: true };
}

// ── Overall score computation (TRD §5.2) ─────────────────────────────────

export interface UserScoringData {
  lifestyle: LifestylePrefs | null;
  schedules: ScheduleBlock[];
  budget: BudgetPrefs | null;
  locations: LocationPref[];
  moveTimeline: MoveTimeline | null;
}

export function computeOverallScore(a: UserScoringData, b: UserScoringData): ScoreExplanation {
  const lifestyleResult = a.lifestyle && b.lifestyle
    ? scoreLifestyle(a.lifestyle, b.lifestyle)
    : { score: 0, hasData: false, alignments: [], differences: [], unknownFields: ['lifestyle'] };

  const scheduleResult = scoreSchedule(a.schedules, b.schedules);
  const budgetResult = scoreBudget(a.budget, b.budget);
  const locationResult = scoreLocation(a.locations, b.locations);
  const timelineResult = scoreMoveTimeline(a.moveTimeline, b.moveTimeline);

  const categoryScores: CategoryScores = {
    lifestyle:    lifestyleResult.hasData ? lifestyleResult.score : null,
    schedule:     scheduleResult.hasData ? scheduleResult.score : null,
    location:     locationResult.hasData ? locationResult.score : null,
    budget:       budgetResult.hasData ? budgetResult.score : null,
    moveTimeline: timelineResult.hasData ? timelineResult.score : null,
  };

  // §5.3: coverage-adjusted scoring
  // Only include categories that have data; renormalise weights
  let totalWeight = 0;
  let weightedSum = 0;
  const categories = [
    { key: 'lifestyle' as const,    weight: WEIGHTS.lifestyle,    result: lifestyleResult },
    { key: 'schedule' as const,     weight: WEIGHTS.schedule,     result: scheduleResult },
    { key: 'location' as const,     weight: WEIGHTS.location,     result: locationResult },
    { key: 'budget' as const,       weight: WEIGHTS.budget,       result: budgetResult },
    { key: 'moveTimeline' as const, weight: WEIGHTS.moveTimeline, result: timelineResult },
  ];

  for (const { weight, result } of categories) {
    if (result.hasData) {
      totalWeight += weight;
      weightedSum += result.score * weight;
    }
  }

  const overallScore = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;
  const coverage = totalWeight; // sum of weights that had data

  const unknownFields = [
    ...(lifestyleResult.hasData ? [] : ['lifestyle']),
    ...(scheduleResult.hasData ? [] : ['schedule']),
    ...(locationResult.hasData ? [] : ['location']),
    ...(budgetResult.hasData ? [] : ['budget']),
    ...(timelineResult.hasData ? [] : ['moveTimeline']),
    ...((lifestyleResult as LifestyleResult).unknownFields ?? []),
  ];

  return {
    categoryScores,
    overallScore,
    coverage,
    scoreVersion: SCORE_VERSION,
    calculatedAt: new Date().toISOString(),
    alignments: (lifestyleResult as LifestyleResult).alignments ?? [],
    differences: (lifestyleResult as LifestyleResult).differences ?? [],
    unknownFields,
  };
}
