/**
 * Auth router — /api/v1/auth/*
 * Endpoints per TRD §7.
 */

import { Router, Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { authService } from './auth.service';
import {
  loginSchema,
  recoveryRequestSchema,
  recoveryResetSchema,
  refreshSchema,
  registerSchema,
  verifyEmailSchema,
} from './auth.schema';

export const authRouter = Router();

// Tight rate limit on auth endpoints — §9.1 brute-force protection
const authLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, code: 'RATE_LIMITED', message: 'Too many requests' },
  keyGenerator: (req) => req.ip ?? 'unknown',
});

const strictLimit = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, code: 'RATE_LIMITED', message: 'Too many requests' },
  keyGenerator: (req) => req.ip ?? 'unknown',
});

// POST /api/v1/auth/register
authRouter.post('/register', authLimit, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = registerSchema.parse(req.body);
    const result = await authService.register(input);

    // In production: dispatch email with verification link
    // For now: return token in dev mode only
    const response: Record<string, unknown> = {
      success: true,
      message: 'Registration successful. Please verify your email.',
      userId: result.userId,
    };
    if (process.env['NODE_ENV'] === 'development') {
      response['_devEmailToken'] = result.emailVerificationToken;
    }

    res.status(201).json(response);
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/auth/verify-email?token=...
authRouter.get('/verify-email', authLimit, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { token } = verifyEmailSchema.parse({ token: req.query['token'] });
    await authService.verifyEmail(token);
    res.json({ success: true, message: 'Email verified successfully' });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/login
authRouter.post('/login', authLimit, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = loginSchema.parse(req.body);
    const tokens = await authService.login(input, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    // Include userId so the client can store it without decoding the JWT
    res.json({ success: true, userId: tokens.userId, accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/refresh
authRouter.post('/refresh', authLimit, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { refreshToken } = refreshSchema.parse(req.body);
    const tokens = await authService.refresh(refreshToken, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    res.json({ success: true, ...tokens });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/logout
authRouter.post('/logout', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { refreshToken } = refreshSchema.parse(req.body);
    await authService.logout(refreshToken);
    res.json({ success: true, message: 'Logged out' });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/recovery
authRouter.post('/recovery', strictLimit, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = recoveryRequestSchema.parse(req.body);
    // Always return the same response to prevent enumeration
    await authService.requestRecovery(input);
    res.json({
      success: true,
      message: 'If an account exists with that email, a recovery link has been sent.',
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/recovery/reset
authRouter.post(
  '/recovery/reset',
  strictLimit,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = recoveryResetSchema.parse(req.body);
      await authService.resetPassword(input);
      res.json({ success: true, message: 'Password reset successfully. Please log in.' });
    } catch (err) {
      next(err);
    }
  },
);
