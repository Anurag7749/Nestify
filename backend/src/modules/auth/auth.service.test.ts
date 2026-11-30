/**
 * Auth service unit tests.
 * Tests the core auth business logic using mocked Prisma/Redis.
 */

import { hashPassword } from '../../lib/password';
import { signRefreshToken } from '../../lib/jwt';
import { v4 as uuidv4 } from 'uuid';

// ── Minimal mocks ──────────────────────────────────────────────────────────

jest.mock('../../db', () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    verificationRecord: {
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    refreshToken: {
      create: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn((fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        user: { create: jest.fn().mockResolvedValue({ id: 'user-1' }) },
        verificationRecord: { create: jest.fn() },
      }),
    ),
  },
}));

jest.mock('../../redis', () => ({
  redis: {
    incr: jest.fn().mockResolvedValue(1),
    expire: jest.fn(),
    setex: jest.fn(),
    get: jest.fn(),
    del: jest.fn(),
  },
}));

import { authService } from './auth.service';
import { prisma } from '../../db';

const mockPrisma = prisma as jest.Mocked<typeof prisma>;

describe('AuthService', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('register', () => {
    it('throws ConflictError if email already exists', async () => {
      (mockPrisma.user.findUnique as jest.Mock).mockResolvedValueOnce({ id: 'existing' });
      await expect(
        authService.register({ email: 'a@b.com', password: 'Password1' }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
    });

    it('creates a user and returns a verification token', async () => {
      (mockPrisma.user.findUnique as jest.Mock).mockResolvedValue(null);
      const result = await authService.register({ email: 'new@b.com', password: 'Password1' });
      expect(result.userId).toBe('user-1');
      expect(typeof result.emailVerificationToken).toBe('string');
      expect(result.emailVerificationToken).toHaveLength(64);
    });
  });

  describe('login', () => {
    it('throws InvalidCredentialsError for unknown email', async () => {
      (mockPrisma.user.findUnique as jest.Mock).mockResolvedValue(null);
      await expect(
        authService.login({ email: 'x@y.com', password: 'Password1' }, {}),
      ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    });

    it('throws InvalidCredentialsError for wrong password', async () => {
      const hash = await hashPassword('CorrectPass1');
      (mockPrisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'u1',
        passwordHash: hash,
        status: 'ACTIVE',
      });
      await expect(
        authService.login({ email: 'x@y.com', password: 'WrongPass1' }, {}),
      ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    });

    it('issues tokens on valid credentials', async () => {
      const hash = await hashPassword('CorrectPass1');
      (mockPrisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'u1',
        passwordHash: hash,
        status: 'ACTIVE',
      });
      (mockPrisma.refreshToken.create as jest.Mock).mockResolvedValue({});

      const tokens = await authService.login({ email: 'x@y.com', password: 'CorrectPass1' }, {});
      expect(tokens.accessToken).toBeTruthy();
      expect(tokens.refreshToken).toBeTruthy();
    });
  });

  describe('refresh', () => {
    it('throws TokenInvalidError if no stored token found', async () => {
      const jti = uuidv4();
      const rawRefresh = signRefreshToken('u1', jti);
      (mockPrisma.refreshToken.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(authService.refresh(rawRefresh, {})).rejects.toMatchObject({
        code: 'TOKEN_INVALID',
      });
    });

    it('throws TokenInvalidError for already-revoked token', async () => {
      const jti = uuidv4();
      const rawRefresh = signRefreshToken('u1', jti);
      (mockPrisma.refreshToken.findUnique as jest.Mock).mockResolvedValue({
        id: jti,
        userId: 'u1',
        expiresAt: new Date(Date.now() + 1_000_000),
        revokedAt: new Date(), // already revoked
      });

      await expect(authService.refresh(rawRefresh, {})).rejects.toMatchObject({
        code: 'TOKEN_INVALID',
      });
    });
  });

  describe('logout', () => {
    it('silently ignores invalid token', async () => {
      await expect(authService.logout('invalid-token')).resolves.toBeUndefined();
    });
  });
});
