/**
 * Zod schemas for Profile and Preferences.
 * TR-005: Server-side validation.
 */

import { z } from 'zod';

// ── Profile ─────────────────────────────────────────────────────────────────

export const updateProfileSchema = z.object({
  displayName: z
    .string()
    .min(2, 'Display name must be at least 2 characters')
    .max(60, 'Display name too long')
    .optional(),
  bio: z.string().max(500, 'Bio too long').optional().nullable(),
  occupationType: z
    .enum(['student', 'intern', 'professional', 'freelancer', 'other'])
    .optional()
    .nullable(),
  visibility: z.enum(['DISCOVERABLE', 'HIDDEN', 'PAUSED']).optional(),
});

// ── Lifestyle preferences ────────────────────────────────────────────────────

const preferenceLevelEnum = z.enum(['MUST_HAVE', 'PREFERRED', 'FLEXIBLE']);

export const updateLifestyleSchema = z.object({
  cleanlinessLevel: z.number().int().min(1).max(5).optional().nullable(),
  cleanlinessImportance: preferenceLevelEnum.optional().nullable(),

  guestPolicy: z.enum(['rarely', 'occasionally', 'often']).optional().nullable(),
  guestImportance: preferenceLevelEnum.optional().nullable(),

  foodHabits: z.enum(['veg', 'non-veg', 'vegan', 'any']).optional().nullable(),
  foodImportance: preferenceLevelEnum.optional().nullable(),

  noiseLevel: z.enum(['quiet', 'moderate', 'lively']).optional().nullable(),
  noiseImportance: preferenceLevelEnum.optional().nullable(),

  petsAllowed: z.boolean().optional().nullable(),
  petsImportance: preferenceLevelEnum.optional().nullable(),

  workFromHome: z.enum(['never', 'hybrid', 'full']).optional().nullable(),
  wfhImportance: preferenceLevelEnum.optional().nullable(),

  smoking: z.boolean().optional().nullable(),
  smokingImportance: preferenceLevelEnum.optional().nullable(),

  alcohol: z.enum(['never', 'occasionally', 'regularly']).optional().nullable(),
  alcoholImportance: preferenceLevelEnum.optional().nullable(),
});

// ── Schedule blocks ──────────────────────────────────────────────────────────

export const createScheduleSchema = z.object({
  category: z.enum(['SLEEP', 'WORK', 'STUDY', 'QUIET_HOURS', 'PERSONAL']),
  // minutes from midnight, 0-1439
  startMin: z.number().int().min(0).max(1439),
  endMin: z.number().int().min(0).max(1439),
  dayPattern: z
    .array(z.enum(['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN', 'WEEKDAYS', 'WEEKENDS', 'DAILY']))
    .min(1),
  timezone: z.string().min(1).max(60), // IANA timezone
  approximate: z.boolean().default(false),
});

export const deleteScheduleSchema = z.object({
  id: z.string().uuid(),
});

// ── Budget preferences ───────────────────────────────────────────────────────

export const updateBudgetSchema = z.object({
  minBudget: z.number().int().min(0),
  maxBudget: z.number().int().min(0),
  currency: z.string().length(3).default('INR'),
  period: z.enum(['monthly', 'yearly']).default('monthly'),
  expenseAssumptions: z.string().max(200).optional().nullable(),
}).refine((d) => d.maxBudget >= d.minBudget, {
  message: 'maxBudget must be >= minBudget',
  path: ['maxBudget'],
});

// ── Location preferences ─────────────────────────────────────────────────────

export const locationPreferenceSchema = z.object({
  cityId: z.string().min(1).max(60),
  areaId: z.string().min(1).max(60),
  preferenceLevel: z.number().int().min(1).max(3).default(1),
});

export const updateLocationSchema = z.object({
  locations: z.array(locationPreferenceSchema).max(10, 'Maximum 10 location preferences'),
});

// ── Move timeline (part of preferences) ─────────────────────────────────────

export const updateMoveTimelineSchema = z.object({
  moveFrom: z.string().datetime({ message: 'Invalid date' }),
  moveTo: z.string().datetime({ message: 'Invalid date' }),
  flexibility: z.enum(['exact', 'week', 'month', 'flexible']).default('month'),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type UpdateLifestyleInput = z.infer<typeof updateLifestyleSchema>;
export type CreateScheduleInput = z.infer<typeof createScheduleSchema>;
export type UpdateBudgetInput = z.infer<typeof updateBudgetSchema>;
export type UpdateLocationInput = z.infer<typeof updateLocationSchema>;
export type UpdateMoveTimelineInput = z.infer<typeof updateMoveTimelineSchema>;
