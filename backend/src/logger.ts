/**
 * Structured logger using Winston.
 * Redacts sensitive fields; uses JSON in production, pretty-print in dev.
 */

import winston from 'winston';
import { config } from './config';

const REDACTED = '[REDACTED]';
const sensitiveKeys = new Set([
  'password', 'passwordHash', 'password_hash',
  'token', 'accessToken', 'refreshToken', 'access_token', 'refresh_token',
  'otp', 'secret', 'authorization', 'cookie',
]);

function redact(obj: unknown, seen = new WeakSet()): unknown {
  if (typeof obj !== 'object' || obj === null) return obj;
  if (seen.has(obj as object)) return '[Circular]';
  seen.add(obj as object);
  if (Array.isArray(obj)) return obj.map((v) => redact(v, seen));
  const redacted: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    redacted[k] = sensitiveKeys.has(k.toLowerCase()) ? REDACTED : redact(v, seen);
  }
  return redacted;
}

const { combine, timestamp, json, colorize, printf, errors } = winston.format;

const devFormat = combine(
  colorize(),
  timestamp(),
  errors({ stack: true }),
  printf(({ level, message, timestamp: ts, ...meta }) => {
    const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(redact(meta))}` : '';
    return `${ts} [${level}] ${message}${metaStr}`;
  }),
);

const prodFormat = combine(
  timestamp(),
  errors({ stack: true }),
  json(),
);

export const logger = winston.createLogger({
  level: config.isDev ? 'debug' : 'info',
  format: config.isDev ? devFormat : prodFormat,
  transports: [new winston.transports.Console()],
});
