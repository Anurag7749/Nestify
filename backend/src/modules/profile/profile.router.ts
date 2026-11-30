/**
 * Profile router — /api/v1/profile/*
 * All routes require authentication (TR-002).
 */

import { Router, Request, Response, NextFunction } from 'express';
import { profileService } from './profile.service';
import { authenticate } from '../../middleware/authenticate';
import {
  updateProfileSchema,
  updateLifestyleSchema,
  createScheduleSchema,
  deleteScheduleSchema,
  updateBudgetSchema,
  updateLocationSchema,
} from './profile.schema';
import { ProfileVisibility } from '@prisma/client';

export const profileRouter = Router();

// All profile routes require authentication
profileRouter.use(authenticate);

// GET /api/v1/profile/me
profileRouter.get('/me', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const profile = await profileService.getMyProfile(req.userId);
    res.json({ success: true, data: profile });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/profile/me
profileRouter.put('/me', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = updateProfileSchema.parse(req.body);
    const profile = await profileService.upsertProfile(req.userId, input);
    res.json({ success: true, data: profile });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/profile/me/visibility
// MUST be registered before /:userId to prevent Express matching "me" as a userId param
profileRouter.put('/me/visibility', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { visibility } = req.body as { visibility: string };
    const valid = Object.values(ProfileVisibility);
    if (!valid.includes(visibility as ProfileVisibility)) {
      return res.status(422).json({ success: false, code: 'VALIDATION_ERROR', message: 'Invalid visibility value' });
    }
    await profileService.setVisibility(req.userId, visibility as ProfileVisibility);
    res.json({ success: true, message: 'Visibility updated' });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/profile/preferences/lifestyle
profileRouter.put('/preferences/lifestyle', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = updateLifestyleSchema.parse(req.body);
    const pref = await profileService.upsertLifestyle(req.userId, input);
    res.json({ success: true, data: pref });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/profile/schedules
profileRouter.post('/schedules', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = createScheduleSchema.parse(req.body);
    const schedule = await profileService.createSchedule(req.userId, input);
    res.status(201).json({ success: true, data: schedule });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/profile/schedules/:id
profileRouter.delete('/schedules/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = deleteScheduleSchema.parse({ id: req.params['id'] });
    await profileService.deleteSchedule(req.userId, id);
    res.json({ success: true, message: 'Schedule deleted' });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/profile/preferences/budget
profileRouter.put('/preferences/budget', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = updateBudgetSchema.parse(req.body);
    const budget = await profileService.upsertBudget(req.userId, input);
    res.json({ success: true, data: budget });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/profile/preferences/location
profileRouter.put('/preferences/location', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = updateLocationSchema.parse(req.body);
    const locations = await profileService.replaceLocationPreferences(req.userId, input);
    res.json({ success: true, data: locations });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/profile/me (request account deletion — TR-014)
profileRouter.delete('/me', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await profileService.requestDeletion(req.userId);
    res.json({ success: true, message: 'Account deletion initiated. Data will be anonymised per our retention policy.' });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/profile/:userId (public view — for discovery)
// Registered LAST so all /me/* named routes are matched first
profileRouter.get('/:userId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const profile = await profileService.getPublicProfile(req.userId, req.params['userId']!);
    res.json({ success: true, data: profile });
  } catch (err) {
    next(err);
  }
});
