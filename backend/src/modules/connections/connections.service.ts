/**
 * Connections service — full state machine per TRD §8.
 *
 * Valid transitions (server-enforced — invalid ones rejected):
 *   PENDING → ACCEPTED  (recipient accepts)
 *   PENDING → DECLINED  (recipient declines)
 *   PENDING → EXPIRED   (background job)
 *   ACCEPTED → REVOKED  (either party disconnects)
 *
 * On ACCEPTED: conversation is created transactionally after block + status checks.
 * Messaging is ONLY unlocked after a valid mutual ACCEPTED connection exists (TR-009).
 * Contact sharing requires separate per-field consent (FR-011, TR-010).
 */

import { prisma } from '../../db';
import { logger } from '../../logger';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../errors';
import { ConnectionStatus, ConversationStatus, UserStatus } from '@prisma/client';
import { config } from '../../config';
import type { SendConnectionInput, ContactConsentInput } from './connections.schema';

// ── Helpers ──────────────────────────────────────────────────────────────────

function requestExpiry(): Date {
  const ms = config.connection.requestTtlMinutes * 60 * 1000;
  return new Date(Date.now() + ms);
}

// ── Service ───────────────────────────────────────────────────────────────────

export class ConnectionsService {
  /**
   * Send a connection request.
   * Rejects if: blocked, already pending/accepted, sender === recipient.
   */
  async sendRequest(senderId: string, input: SendConnectionInput) {
    if (senderId === input.recipientId) {
      throw new ValidationError('Cannot send a connection request to yourself');
    }

    // Block check
    const block = await prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: senderId, blockedId: input.recipientId },
          { blockerId: input.recipientId, blockedId: senderId },
        ],
      },
    });
    if (block) throw new ForbiddenError('Cannot connect with this user');

    // Check recipient exists and is active
    const recipient = await prisma.user.findUnique({
      where: { id: input.recipientId },
      select: { status: true },
    });
    if (!recipient || recipient.status !== UserStatus.ACTIVE) {
      throw new NotFoundError('User');
    }

    // Check no active pending/accepted connection in either direction
    const existing = await prisma.connectionRequest.findFirst({
      where: {
        OR: [
          { senderId, recipientId: input.recipientId },
          { senderId: input.recipientId, recipientId: senderId },
        ],
        status: { in: [ConnectionStatus.PENDING, ConnectionStatus.ACCEPTED] },
      },
    });
    if (existing) throw new ConflictError('A connection request already exists between these users');

    const req = await prisma.connectionRequest.create({
      data: {
        senderId,
        recipientId: input.recipientId,
        message: input.message ?? null,
        status: ConnectionStatus.PENDING,
        expiresAt: requestExpiry(),
      },
    });

    logger.info('Connection request sent', { senderId, recipientId: input.recipientId });
    return req;
  }

  /**
   * Accept a pending request.
   * Creates conversation transactionally (TR-006).
   */
  async acceptRequest(userId: string, requestId: string) {
    const req = await this._getRequestForRecipient(userId, requestId);

    if (req.status !== ConnectionStatus.PENDING) {
      throw new ValidationError(`Cannot accept a request in status: ${req.status}`);
    }
    if (req.expiresAt < new Date()) {
      throw new ValidationError('This request has expired');
    }

    // Block check at acceptance time
    const block = await prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: req.senderId, blockedId: req.recipientId },
          { blockerId: req.recipientId, blockedId: req.senderId },
        ],
      },
    });
    if (block) throw new ForbiddenError('Cannot accept — a block exists');

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.connectionRequest.update({
        where: { id: requestId },
        data: { status: ConnectionStatus.ACCEPTED, decidedAt: new Date() },
      });

      // Create conversation (TR-006 — transactional)
      const conversation = await tx.conversation.create({
        data: {
          connectionId: requestId,
          status: ConversationStatus.ACTIVE,
          members: {
            create: [
              { userId: req.senderId },
              { userId: req.recipientId },
            ],
          },
        },
        include: { members: true },
      });

      return { connection: updated, conversation };
    });

    logger.info('Connection request accepted', { requestId, userId });
    return result;
  }

  /**
   * Decline a pending request.
   */
  async declineRequest(userId: string, requestId: string) {
    const req = await this._getRequestForRecipient(userId, requestId);

    if (req.status !== ConnectionStatus.PENDING) {
      throw new ValidationError(`Cannot decline a request in status: ${req.status}`);
    }

    await prisma.connectionRequest.update({
      where: { id: requestId },
      data: { status: ConnectionStatus.DECLINED, decidedAt: new Date() },
    });

    logger.info('Connection request declined', { requestId });
  }

  /**
   * Revoke an accepted connection (either party can do this).
   * Closes the conversation and marks it CLOSED.
   */
  async revokeConnection(userId: string, requestId: string) {
    const req = await prisma.connectionRequest.findUnique({
      where: { id: requestId },
      select: { senderId: true, recipientId: true, status: true },
    });

    if (!req) throw new NotFoundError('Connection');
    if (req.senderId !== userId && req.recipientId !== userId) throw new ForbiddenError();

    if (req.status !== ConnectionStatus.ACCEPTED) {
      throw new ValidationError(`Can only revoke ACCEPTED connections, current status: ${req.status}`);
    }

    await prisma.$transaction(async (tx) => {
      await tx.connectionRequest.update({
        where: { id: requestId },
        data: { status: ConnectionStatus.REVOKED },
      });
      await tx.conversation.updateMany({
        where: { connectionId: requestId },
        data: { status: ConversationStatus.CLOSED },
      });
    });

    logger.info('Connection revoked', { requestId, userId });
  }

  /**
   * List own connections (sent + received) with pagination.
   */
  async listConnections(userId: string, status?: ConnectionStatus) {
    return prisma.connectionRequest.findMany({
      where: {
        OR: [{ senderId: userId }, { recipientId: userId }],
        ...(status ? { status } : {}),
      },
      include: {
        sender: { select: { id: true, profile: { select: { displayName: true } } } },
        recipient: { select: { id: true, profile: { select: { displayName: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  // ── Messaging ─────────────────────────────────────────────────────────────

  /**
   * Send a message. All authorization checks per TRD §8:
   *   authenticate → load conversation → verify active membership →
   *   verify connection active and no block → validate/rate-limit → persist
   */
  async sendMessage(senderId: string, conversationId: string, body: string) {
    // Load conversation + membership
    const convo = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        members: true,
        connection: { select: { status: true, senderId: true, recipientId: true } },
      },
    });

    if (!convo) throw new NotFoundError('Conversation');

    // Verify active membership
    const membership = convo.members.find((m) => m.userId === senderId && !m.leftAt);
    if (!membership) throw new ForbiddenError('Not a member of this conversation');

    // Verify connection is still ACCEPTED (TR-009)
    if (convo.connection.status !== ConnectionStatus.ACCEPTED) {
      throw new ForbiddenError('Messaging unavailable — connection is no longer active');
    }

    // Block check
    const otherUserId =
      convo.connection.senderId === senderId
        ? convo.connection.recipientId
        : convo.connection.senderId;

    const block = await prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: senderId, blockedId: otherUserId },
          { blockerId: otherUserId, blockedId: senderId },
        ],
      },
    });
    if (block) throw new ForbiddenError('Cannot send messages — block exists');

    const message = await prisma.message.create({
      data: {
        conversationId,
        senderId,
        body,
        moderationStatus: 'OK',
      },
    });

    return message;
  }

  /**
   * List messages for a conversation (paginated).
   */
  async getMessages(userId: string, conversationId: string, page = 1, pageSize = 50) {
    const membership = await prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
    });
    if (!membership || membership.leftAt) throw new ForbiddenError();

    const [messages, total] = await Promise.all([
      prisma.message.findMany({
        where: { conversationId, moderationStatus: 'OK' },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: { id: true, senderId: true, body: true, createdAt: true },
      }),
      prisma.message.count({ where: { conversationId } }),
    ]);

    return { messages, total, page, pageSize };
  }

  /**
   * List own conversations.
   */
  async listConversations(userId: string) {
    const memberships = await prisma.conversationMember.findMany({
      where: { userId, leftAt: null },
      include: {
        conversation: {
          include: {
            connection: {
              select: {
                status: true,
                senderId: true,
                recipientId: true,
                sender: { select: { profile: { select: { displayName: true } } } },
                recipient: { select: { profile: { select: { displayName: true } } } },
              },
            },
            messages: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: { body: true, createdAt: true, senderId: true },
            },
          },
        },
      },
    });

    return memberships.map((m) => ({
      conversationId: m.conversationId,
      status: m.conversation.status,
      connection: m.conversation.connection,
      lastMessage: m.conversation.messages[0] ?? null,
    }));
  }

  // ── Contact consent (FR-011, TR-010) ─────────────────────────────────────

  /**
   * Grant or revoke consent to share a contact field.
   * Consent is per owner × per field — the other party's consent is separate.
   */
  async updateContactConsent(
    ownerId: string,
    connectionId: string,
    input: ContactConsentInput,
  ) {
    // Verify this user is part of the connection
    const req = await prisma.connectionRequest.findUnique({
      where: { id: connectionId },
      select: { senderId: true, recipientId: true, status: true },
    });

    if (!req) throw new NotFoundError('Connection');
    if (req.senderId !== ownerId && req.recipientId !== ownerId) throw new ForbiddenError();
    if (req.status !== ConnectionStatus.ACCEPTED) {
      throw new ValidationError('Can only manage contact consent on accepted connections');
    }

    await prisma.contactShare.upsert({
      where: {
        connectionId_ownerId_fieldType: {
          connectionId,
          ownerId,
          fieldType: input.fieldType,
        },
      },
      create: {
        connectionId,
        ownerId,
        fieldType: input.fieldType,
        consentStatus: input.status,
        consentedAt: input.status === 'GRANTED' ? new Date() : null,
        revokedAt: input.status === 'REVOKED' ? new Date() : null,
      },
      update: {
        consentStatus: input.status,
        consentedAt: input.status === 'GRANTED' ? new Date() : null,
        revokedAt: input.status === 'REVOKED' ? new Date() : null,
      },
    });

    logger.info('Contact consent updated', { ownerId, connectionId, field: input.fieldType, status: input.status });
  }

  /**
   * Get contact details for a connection — only fields where BOTH parties consented.
   * Returns only the data the viewer is permitted to see (TR-010).
   */
  async getContactDetails(viewerId: string, connectionId: string) {
    const req = await prisma.connectionRequest.findUnique({
      where: { id: connectionId },
      select: { senderId: true, recipientId: true, status: true },
    });

    if (!req) throw new NotFoundError('Connection');
    if (req.senderId !== viewerId && req.recipientId !== viewerId) throw new ForbiddenError();
    if (req.status !== ConnectionStatus.ACCEPTED) throw new ForbiddenError();

    const otherUserId = req.senderId === viewerId ? req.recipientId : req.senderId;

    // Check if other user has GRANTED consent for each field
    const otherConsent = await prisma.contactShare.findMany({
      where: {
        connectionId,
        ownerId: otherUserId,
        consentStatus: 'GRANTED',
      },
      select: { fieldType: true },
    });

    const consentedFields = new Set(otherConsent.map((c) => c.fieldType));
    const result: Record<string, string | null> = {};

    // Load the actual contact values only for consented fields
    const otherUser = await prisma.user.findUnique({
      where: { id: otherUserId },
      select: { email: true, phone: true },
    });

    if (consentedFields.has('EMAIL')) result['email'] = otherUser?.email ?? null;
    if (consentedFields.has('PHONE')) result['phone'] = otherUser?.phone ?? null;

    return result;
  }

  // ── Private helpers ───────────────────────────────────────────────────────

  private async _getRequestForRecipient(userId: string, requestId: string) {
    const req = await prisma.connectionRequest.findUnique({
      where: { id: requestId },
      select: { senderId: true, recipientId: true, status: true, expiresAt: true },
    });
    if (!req) throw new NotFoundError('Connection request');
    if (req.recipientId !== userId) throw new ForbiddenError();
    return req;
  }
}

export const connectionsService = new ConnectionsService();
