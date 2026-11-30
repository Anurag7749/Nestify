/**
 * Groups router — /api/v1/groups
 */

import { Router, Request, Response, NextFunction } from 'express';
import { groupsService, createGroupSchema } from './groups.service';
import { authenticate } from '../../middleware/authenticate';
import { z } from 'zod';

export const groupsRouter = Router();
groupsRouter.use(authenticate);

// POST /api/v1/groups
groupsRouter.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = createGroupSchema.parse(req.body);
    const group = await groupsService.createGroup(req.userId, input);
    res.status(201).json({ success: true, data: group });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/groups/:id
groupsRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await groupsService.getGroupWithScores(req.userId, req.params['id']!);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/groups/:id/invites
groupsRouter.post('/:id/invites', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { inviteeId } = z.object({ inviteeId: z.string().uuid() }).parse(req.body);
    await groupsService.inviteMember(req.userId, req.params['id']!, inviteeId);
    res.json({ success: true, message: 'Invitation sent' });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/groups/:id/join
groupsRouter.post('/:id/join', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await groupsService.acceptInvite(req.userId, req.params['id']!);
    res.json({ success: true, message: 'Joined group' });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/groups/:id/leave
groupsRouter.post('/:id/leave', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await groupsService.leaveGroup(req.userId, req.params['id']!);
    res.json({ success: true, message: 'Left group' });
  } catch (err) {
    next(err);
  }
});
