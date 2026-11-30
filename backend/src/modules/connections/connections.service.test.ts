/**
 * Connections state machine tests — TRD §8, §13.
 */

jest.mock('../../db', () => ({
  prisma: {
    block: { findFirst: jest.fn() },
    user: { findUnique: jest.fn() },
    connectionRequest: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      findMany: jest.fn(),
    },
    conversationMember: { findUnique: jest.fn() },
    conversation: {
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
    message: { create: jest.fn() },
    contactShare: { upsert: jest.fn(), findMany: jest.fn() },
    $transaction: jest.fn((fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        connectionRequest: { update: jest.fn().mockResolvedValue({ status: 'ACCEPTED' }) },
        conversation: {
          create: jest.fn().mockResolvedValue({ id: 'conv-1', members: [] }),
          updateMany: jest.fn(),
        },
      }),
    ),
  },
}));

import { connectionsService } from './connections.service';
import { prisma } from '../../db';

const mp = prisma as jest.Mocked<typeof prisma>;

describe('ConnectionsService', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('sendRequest', () => {
    it('rejects when sender === recipient', async () => {
      await expect(
        connectionsService.sendRequest('u1', { recipientId: 'u1' }),
      ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    });

    it('rejects when block exists', async () => {
      (mp.block.findFirst as jest.Mock).mockResolvedValue({ id: 'b1' });
      await expect(
        connectionsService.sendRequest('u1', { recipientId: 'u2' }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });

    it('rejects when connection already exists', async () => {
      (mp.block.findFirst as jest.Mock).mockResolvedValue(null);
      (mp.user.findUnique as jest.Mock).mockResolvedValue({ status: 'ACTIVE' });
      (mp.connectionRequest.findFirst as jest.Mock).mockResolvedValue({ id: 'existing' });
      await expect(
        connectionsService.sendRequest('u1', { recipientId: 'u2' }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
    });

    it('creates request successfully', async () => {
      (mp.block.findFirst as jest.Mock).mockResolvedValue(null);
      (mp.user.findUnique as jest.Mock).mockResolvedValue({ status: 'ACTIVE' });
      (mp.connectionRequest.findFirst as jest.Mock).mockResolvedValue(null);
      (mp.connectionRequest.create as jest.Mock).mockResolvedValue({ id: 'new-req', status: 'PENDING' });

      const result = await connectionsService.sendRequest('u1', { recipientId: 'u2' });
      expect(result).toMatchObject({ status: 'PENDING' });
    });
  });

  describe('declineRequest', () => {
    it('throws ForbiddenError if user is not the recipient', async () => {
      (mp.connectionRequest.findUnique as jest.Mock).mockResolvedValue({
        senderId: 'u1',
        recipientId: 'other',
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 1_000_000),
      });
      await expect(
        connectionsService.declineRequest('u1', 'req-id'),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });
  });

  describe('sendMessage', () => {
    it('throws ForbiddenError if not a conversation member', async () => {
      (mp.conversation.findUnique as jest.Mock).mockResolvedValue({
        members: [],
        connection: { status: 'ACCEPTED', senderId: 'u1', recipientId: 'u2' },
      });
      await expect(
        connectionsService.sendMessage('u3', 'conv-1', 'hello'),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });

    it('throws ForbiddenError if connection is not ACCEPTED', async () => {
      (mp.conversation.findUnique as jest.Mock).mockResolvedValue({
        members: [{ userId: 'u1', leftAt: null }],
        connection: { status: 'REVOKED', senderId: 'u1', recipientId: 'u2' },
      });
      await expect(
        connectionsService.sendMessage('u1', 'conv-1', 'hello'),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });
  });

  describe('revokeConnection', () => {
    it('throws ForbiddenError if user not part of connection', async () => {
      (mp.connectionRequest.findUnique as jest.Mock).mockResolvedValue({
        senderId: 'u1',
        recipientId: 'u2',
        status: 'ACCEPTED',
      });
      await expect(
        connectionsService.revokeConnection('u3', 'req-id'),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });
  });
});
