/**
 * Socket.IO chat server — TRD §8 Realtime authorization.
 *
 * Security requirements implemented:
 *   - Authorise every socket event and conversation room (TR-002, §16)
 *   - Authenticate via access token on connection
 *   - Verify active membership before joining room
 *   - Reject messages after revocation or block
 *   - Emit only to authorised room members
 *   - Disconnect/revocation handled
 */

import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { config } from '../config';
import { logger } from '../logger';
import { verifyAccessToken } from '../lib/jwt';
import { prisma } from '../db';
import { ConnectionStatus, UserStatus } from '@prisma/client';
import { connectionsService } from '../modules/connections/connections.service';

// ── Types ──────────────────────────────────────────────────────────────────

interface AuthenticatedSocket extends Socket {
  userId?: string;
}

// ── Setup ──────────────────────────────────────────────────────────────────

export function setupSocketIO(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: config.corsOrigins,
      credentials: true,
    },
  });

  // ── Auth middleware — runs before any event ──────────────────────────────
  io.use(async (socket: AuthenticatedSocket, next) => {
    try {
      const token =
        socket.handshake.auth?.['token'] ||
        socket.handshake.headers?.['authorization']?.replace('Bearer ', '');

      if (!token) return next(new Error('AUTH_REQUIRED'));

      const payload = verifyAccessToken(token);

      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, status: true },
      });

      if (!user || user.status === UserStatus.DELETED || user.status === UserStatus.SUSPENDED) {
        return next(new Error('AUTH_REQUIRED'));
      }

      socket.userId = user.id;
      next();
    } catch {
      next(new Error('AUTH_REQUIRED'));
    }
  });

  // ── Connection handler ───────────────────────────────────────────────────
  io.on('connection', (socket: AuthenticatedSocket) => {
    const userId = socket.userId!;
    logger.info('Socket connected', { userId, socketId: socket.id });

    // ── Join a conversation room ─────────────────────────────────────────
    socket.on('join:conversation', async (conversationId: string) => {
      try {
        // Verify active membership (TR-011)
        const membership = await prisma.conversationMember.findUnique({
          where: { conversationId_userId: { conversationId, userId } },
          select: { leftAt: true },
        });

        if (!membership || membership.leftAt) {
          socket.emit('error', { code: 'FORBIDDEN', message: 'Not a member of this conversation' });
          return;
        }

        // Verify connection still active (TR-009)
        const convo = await prisma.conversation.findUnique({
          where: { id: conversationId },
          select: { connection: { select: { status: true } } },
        });

        if (!convo || convo.connection.status !== ConnectionStatus.ACCEPTED) {
          socket.emit('error', { code: 'FORBIDDEN', message: 'Connection is no longer active' });
          return;
        }

        await socket.join(`conversation:${conversationId}`);
        logger.info('Socket joined room', { userId, conversationId });
      } catch {
        socket.emit('error', { code: 'INTERNAL_ERROR', message: 'Failed to join conversation' });
      }
    });

    // ── Send a message ───────────────────────────────────────────────────
    socket.on('message:send', async (data: { conversationId: string; body: string }) => {
      try {
        if (!data?.conversationId || !data?.body) {
          socket.emit('error', { code: 'VALIDATION_ERROR', message: 'conversationId and body required' });
          return;
        }

        // Full auth chain delegated to service (membership, connection, block)
        const message = await connectionsService.sendMessage(userId, data.conversationId, data.body);

        // Emit only to authorised room members (not broadcast to all)
        io.to(`conversation:${data.conversationId}`).emit('message:new', {
          id: message.id,
          conversationId: data.conversationId,
          senderId: userId,
          body: message.body,
          createdAt: message.createdAt,
        });
      } catch (err: unknown) {
        const error = err as { code?: string; message?: string };
        socket.emit('error', {
          code: error.code ?? 'INTERNAL_ERROR',
          message: error.message ?? 'Failed to send message',
        });
      }
    });

    // ── Leave a conversation room ────────────────────────────────────────
    socket.on('leave:conversation', (conversationId: string) => {
      socket.leave(`conversation:${conversationId}`);
      logger.info('Socket left room', { userId, conversationId });
    });

    // ── Disconnect ───────────────────────────────────────────────────────
    socket.on('disconnect', (reason) => {
      logger.info('Socket disconnected', { userId, socketId: socket.id, reason });
    });
  });

  return io;
}
