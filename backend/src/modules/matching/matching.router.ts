/**
 * Matching router — /api/v1/matches
 * GET /api/v1/matches — paginated discovery
 * GET /api/v1/matches/:id — single match detail (authorised)
 */

import { Router, Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { matchingService } from './matching.service';
import { authenticate } from '../../middleware/authenticate';
import { z } from 'zod';

export const matchingRouter = Router();

matchingRouter.use(authenticate);

// Throttle discovery to prevent profile scraping (§9)
const discoveryLimit = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  keyGenerator: (req) => req.userId,
  message: { success: false, code: 'RATE_LIMITED', message: 'Discovery rate limit exceeded' },
});

const discoveryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  cityId: z.string().min(1).max(60).optional(),
});

// GET /api/v1/matches
matchingRouter.get('/', discoveryLimit, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = discoveryQuerySchema.parse(req.query);
    const result = await matchingService.discover(req.userId, query);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/matches/:id — full score detail for a specific paired user
matchingRouter.get('/:targetUserId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const targetUserId = req.params['targetUserId']!;
    // Run a fresh single-pair score
    const page = await matchingService.discover(req.userId, { pageSize: 1 });
    // Filter to the specific match
    const match = page.items.find((m) => m.userId === targetUserId);
    if (!match) {
      return res.status(404).json({ success: false, code: 'RESOURCE_NOT_FOUND', message: 'Match not found' });
    }
    res.json({ success: true, data: match });
  } catch (err) {
    next(err);
  }
});
