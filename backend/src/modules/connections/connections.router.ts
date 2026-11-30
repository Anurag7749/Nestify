/**
 * Connections router — /api/v1/connections
 * Conversations router — /api/v1/conversations
 */

import { Router, Request, Response, NextFunction } from 'express';
import { connectionsService } from './connections.service';
import { authenticate } from '../../middleware/authenticate';
import {
  sendConnectionSchema,
  paginationSchema,
  sendMessageSchema,
  contactConsentSchema,
} from './connections.schema';
import { ConnectionStatus } from '@prisma/client';

export const connectionsRouter = Router();
export const conversationsRouter = Router();

// All routes require auth
connectionsRouter.use(authenticate);
conversationsRouter.use(authenticate);

// ── Connections ─────────────────────────────────────────────────────────────

// GET /api/v1/connections
connectionsRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const status = req.query['status'] as ConnectionStatus | undefined;
    const connections = await connectionsService.listConnections(req.userId, status);
    res.json({ success: true, data: connections });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/connections
connectionsRouter.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = sendConnectionSchema.parse(req.body);
    const request = await connectionsService.sendRequest(req.userId, input);
    res.status(201).json({ success: true, data: request });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/connections/:id/accept
connectionsRouter.post('/:id/accept', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await connectionsService.acceptRequest(req.userId, req.params['id']!);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/connections/:id/decline
connectionsRouter.post('/:id/decline', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await connectionsService.declineRequest(req.userId, req.params['id']!);
    res.json({ success: true, message: 'Request declined' });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/connections/:id/revoke
connectionsRouter.post('/:id/revoke', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await connectionsService.revokeConnection(req.userId, req.params['id']!);
    res.json({ success: true, message: 'Connection revoked' });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/connections/:id/contact-consent (FR-011, TR-010)
connectionsRouter.put('/:id/contact-consent', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = contactConsentSchema.parse(req.body);
    await connectionsService.updateContactConsent(req.userId, req.params['id']!, input);
    res.json({
      success: true,
      message: `Contact ${input.fieldType.toLowerCase()} consent ${input.status === 'GRANTED' ? 'granted' : 'revoked'}. Note: revocation cannot retract information already seen.`,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/connections/:id/contact-details
connectionsRouter.get('/:id/contact-details', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const details = await connectionsService.getContactDetails(req.userId, req.params['id']!);
    res.json({ success: true, data: details });
  } catch (err) {
    next(err);
  }
});

// ── Conversations ────────────────────────────────────────────────────────────

// GET /api/v1/conversations
conversationsRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const list = await connectionsService.listConversations(req.userId);
    res.json({ success: true, data: list });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/conversations/:id/messages
conversationsRouter.get('/:id/messages', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, pageSize } = paginationSchema.parse(req.query);
    const result = await connectionsService.getMessages(req.userId, req.params['id']!, page, pageSize);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/conversations/:id/messages
conversationsRouter.post('/:id/messages', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { body } = sendMessageSchema.parse(req.body);
    const message = await connectionsService.sendMessage(req.userId, req.params['id']!, body);
    res.status(201).json({ success: true, data: message });
  } catch (err) {
    next(err);
  }
});
