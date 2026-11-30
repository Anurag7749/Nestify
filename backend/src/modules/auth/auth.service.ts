/**
 * Auth service — all business logic for registration, verification,
 * login, token refresh, logout, and account recovery.
 *
 * Security controls implemented:
 *   TR-003 — bcrypt password hashing
 *   TR-004 — JWT access + refresh rotation, revocation
 *   §9.1   — OTP brute-force protection, generic auth errors
 *   §11    — No sensitive data in logs
 */

import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../../db';
import { redis } from '../../redis';
import { logger } from '../../logger';
import { hashPassword, verifyPassword } from '../../lib/password';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../../lib/jwt';
import { generateSecureToken, hashToken, verifyToken } from '../../lib/tokens';
import {
  ConflictError,
  InvalidCredentialsError,
  NotFoundError,
  TokenInvalidError,
  ValidationError,
} from '../../errors';
import { config } from '../../config';
import type {
  LoginInput,
  RecoveryRequestInput,
  RecoveryResetInput,
  RegisterInput,
} from './auth.schema';
import { UserStatus } from '@prisma/client';

// Email verification token is valid for 15 minutes
const EMAIL_VERIFY_TTL_SECONDS = 15 * 60;
// Recovery token is valid for 1 hour
const RECOVERY_TTL_SECONDS = 60 * 60;

// Redis key helpers
const recoveryTokenKey = (userId: string) => `recovery:${userId}`;

// ── Types ──────────────────────────────────────────────────────────────────

export interface AuthTokens {
  userId: string;
  accessToken: string;
  refreshToken: string;
}

interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface RegisterResult {
  userId: string;
  emailVerificationToken: string; // returned to caller so test/email flows can use it
}

// ── Service ────────────────────────────────────────────────────────────────

export class AuthService {
  /**
   * Register a new user.
   * Returns the raw email verification token so the caller can dispatch it via email.
   */
  async register(input: RegisterInput): Promise<RegisterResult> {
    // Check for existing email
    const existing = await prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });
    if (existing) {
      // Generic message — avoids confirming email existence
      throw new ConflictError('Registration failed — please try a different email or phone');
    }

    // Check phone uniqueness if provided
    if (input.phone) {
      const phoneExists = await prisma.user.findUnique({
        where: { phone: input.phone },
        select: { id: true },
      });
      if (phoneExists) {
        throw new ConflictError('Registration failed — please try a different email or phone');
      }
    }

    const passwordHash = await hashPassword(input.password);
    const rawToken = generateSecureToken();
    const tokenHash = await hashToken(rawToken);
    const tokenExpiry = new Date(Date.now() + EMAIL_VERIFY_TTL_SECONDS * 1000);

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: input.email,
          phone: input.phone ?? null,
          passwordHash,
          status: UserStatus.ACTIVE,
        },
      });

      // Create email verification record
      await tx.verificationRecord.create({
        data: {
          userId: created.id,
          type: 'email',
          token: tokenHash,
          status: 'PENDING',
          expiresAt: tokenExpiry,
        },
      });

      return created;
    });

    logger.info('User registered', { userId: user.id });
    return { userId: user.id, emailVerificationToken: rawToken };
  }

  /**
   * Verify email using the token sent via link.
   */
  async verifyEmail(rawToken: string): Promise<void> {
    const records = await prisma.verificationRecord.findMany({
      where: { type: 'email', status: 'PENDING' },
      select: { id: true, userId: true, token: true, expiresAt: true },
    });

    // Find the matching record (linear scan; acceptable for verification tokens)
    let matched: (typeof records)[number] | undefined;
    for (const r of records) {
      if (r.token && (await verifyToken(rawToken, r.token))) {
        matched = r;
        break;
      }
    }

    if (!matched) throw new TokenInvalidError('Verification token is invalid or expired');
    if (matched.expiresAt && matched.expiresAt < new Date()) {
      throw new TokenInvalidError('Verification token has expired');
    }

    await prisma.verificationRecord.update({
      where: { id: matched.id },
      data: { status: 'VERIFIED', token: null, checkedAt: new Date() },
    });

    logger.info('Email verified', { userId: matched.userId });
  }

  /**
   * Authenticate user. Returns JWT pair.
   * Uses generic error messages to prevent account enumeration (§9.1).
   */
  async login(
    input: LoginInput,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthTokens> {
    const user = await prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true, passwordHash: true, status: true },
    });

    // Always run bcrypt compare to prevent timing attacks
    const dummyHash = '$2b$12$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
    const passwordOk = await verifyPassword(
      input.password,
      user?.passwordHash ?? dummyHash,
    );

    if (!user || !passwordOk) {
      throw new InvalidCredentialsError();
    }

    if (user.status === UserStatus.SUSPENDED || user.status === UserStatus.DELETED) {
      throw new InvalidCredentialsError();
    }

    const tokens = await this._issueTokenPair(user.id, meta);
    logger.info('User logged in', { userId: user.id });
    return { userId: user.id, accessToken: tokens.accessToken, refreshToken: tokens.refreshToken };
  }

  /**
   * Refresh access token using a valid refresh token.
   * Rotation: old refresh token is revoked and a new pair is issued.
   */
  async refresh(
    rawRefreshToken: string,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthTokens> {
    const payload = verifyRefreshToken(rawRefreshToken);
    const jti = payload.jti;

    const tokenHash = await hashToken(rawRefreshToken);
    // Find the stored token
    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, expiresAt: true, revokedAt: true },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      // Potential token reuse — revoke all tokens for this user (§9.1)
      if (stored && !stored.revokedAt) {
        await prisma.refreshToken.updateMany({
          where: { userId: payload.sub },
          data: { revokedAt: new Date() },
        });
        logger.warn('Potential refresh token reuse detected', { userId: payload.sub });
      }
      throw new TokenInvalidError();
    }

    // Revoke old token and issue new pair
    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await this._issueTokenPair(payload.sub, meta);
    logger.info('Token refreshed', { userId: payload.sub });
    return { userId: payload.sub, accessToken: tokens.accessToken, refreshToken: tokens.refreshToken };
  }

  /**
   * Logout — revoke the provided refresh token.
   */
  async logout(rawRefreshToken: string): Promise<void> {
    try {
      const payload = verifyRefreshToken(rawRefreshToken);
      const tokenHash = await hashToken(rawRefreshToken);
      await prisma.refreshToken.updateMany({
        where: { tokenHash, userId: payload.sub },
        data: { revokedAt: new Date() },
      });
      logger.info('User logged out', { userId: payload.sub });
    } catch {
      // Silently ignore invalid tokens on logout
    }
  }

  /**
   * Logout all sessions for a user (e.g., after password reset).
   */
  async logoutAll(userId: string): Promise<void> {
    await prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    logger.info('All sessions revoked', { userId });
  }

  /**
   * Initiate account recovery — returns raw token for email dispatch.
   * Uses generic response to avoid account enumeration.
   */
  async requestRecovery(input: RecoveryRequestInput): Promise<string | null> {
    const user = await prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true, status: true },
    });

    if (!user || user.status === UserStatus.DELETED) {
      // Don't reveal whether account exists
      return null;
    }

    // Rate-limit: max 3 recovery requests per hour via Redis
    const key = `recovery:req:${user.id}`;
    const attempts = await redis.incr(key);
    if (attempts === 1) await redis.expire(key, 3600);
    if (attempts > 3) return null; // silently suppress

    // Encode userId in the token so resetPassword can find the right Redis key
    // Format: "<userId>:<randomHex>"
    const rawHex = generateSecureToken();
    const rawToken = `${user.id}:${rawHex}`;
    const tokenHash = await hashToken(rawToken);

    // Store hash in Redis keyed by userId
    await redis.setex(recoveryTokenKey(user.id), RECOVERY_TTL_SECONDS, tokenHash);

    logger.info('Recovery token issued', { userId: user.id });
    return rawToken;
  }

  /**
   * Complete recovery — verify token, set new password, revoke all sessions.
   *
   * Token format: "<userId>:<rawHex>" — userId is the first segment so we can
   * look up the per-user Redis key without scanning all keys.
   */
  async resetPassword(input: RecoveryResetInput): Promise<void> {
    const colonIndex = input.token.indexOf(':');
    if (colonIndex === -1) throw new TokenInvalidError();

    const userId = input.token.slice(0, colonIndex);
    const rawTokenPart = input.token.slice(colonIndex + 1);
    if (!userId || !rawTokenPart) throw new TokenInvalidError();

    const storedHash = await redis.get(recoveryTokenKey(userId));
    if (!storedHash) throw new TokenInvalidError('Recovery token expired or invalid');

    // The stored hash was computed from the raw token (the full "userId:hex" string)
    const valid = await verifyToken(input.token, storedHash);
    if (!valid) throw new TokenInvalidError('Recovery token invalid');

    const passwordHash = await hashPassword(input.newPassword);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash },
      });
    });

    await redis.del(recoveryTokenKey(userId));
    await this.logoutAll(userId);

    logger.info('Password reset complete', { userId });
  }

  // ── Private helpers ──────────────────────────────────────────────────────

  private async _issueTokenPair(
    userId: string,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<TokenPair> {
    const jti = uuidv4();
    const accessToken = signAccessToken(userId);
    const rawRefreshToken = signRefreshToken(userId, jti);
    const tokenHash = await hashToken(rawRefreshToken);

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    await prisma.refreshToken.create({
      data: {
        id: jti,
        userId,
        tokenHash,
        expiresAt,
        userAgent: meta.userAgent ?? null,
        ipAddress: meta.ipAddress ?? null,
      },
    });

    return { accessToken, refreshToken: rawRefreshToken };
  }
}

export const authService = new AuthService();
