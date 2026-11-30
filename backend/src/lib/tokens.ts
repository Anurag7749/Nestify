/**
 * Secure random token utilities for OTP / verification flows.
 * Tokens are hashed before storage — raw value is sent to user via email/SMS.
 */

import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { config } from '../config';

/** Generate a 6-digit numeric OTP */
export function generateOtp(): string {
  return String(crypto.randomInt(100000, 999999));
}

/** Generate a 32-byte URL-safe random token */
export function generateSecureToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/** Hash an OTP or token for storage */
export async function hashToken(token: string): Promise<string> {
  return bcrypt.hash(token, config.bcrypt.rounds);
}

/** Verify a raw token against its stored hash */
export async function verifyToken(raw: string, hash: string): Promise<boolean> {
  return bcrypt.compare(raw, hash);
}
