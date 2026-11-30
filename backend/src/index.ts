/**
 * Server entry point.
 * Starts Express + Socket.IO; graceful shutdown on SIGTERM/SIGINT.
 */

import 'dotenv/config';
import http from 'http';
import { createApp } from './app';
import { config } from './config';
import { logger } from './logger';
import { prisma } from './db';
import { redis } from './redis';
import { setupSocketIO } from './lib/socket';

async function main(): Promise<void> {
  const app = createApp();
  const httpServer = http.createServer(app);

  // Socket.IO — fully authorised per TRD §8
  setupSocketIO(httpServer);

  // Connect to Redis lazily
  await redis.connect().catch((err: Error) => {
    logger.warn('Redis not available at startup — continuing without cache', {
      message: err.message,
    });
  });

  httpServer.listen(config.port, () => {
    logger.info('Server started', { port: config.port, env: config.nodeEnv });
  });

  // ── Graceful shutdown ────────────────────────────────────────────────────
  async function shutdown(signal: string): Promise<void> {
    logger.info(`Received ${signal} — shutting down`);
    httpServer.close(async () => {
      await prisma.$disconnect();
      await redis.quit();
      logger.info('Shutdown complete');
      process.exit(0);
    });
    // Force exit after 10 s
    setTimeout(() => process.exit(1), 10_000);
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  logger.error('Fatal startup error', { message: (err as Error).message });
  process.exit(1);
});
