/**
 * Authentication middleware — TR-002.
 * Authenticates every protected route via JWT access token.
 * Token comes from Authorization: Bearer <token> header.
 */

import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../lib/jwt';
import { AuthRequiredError } from '../errors';
import { prisma } from '../db';
import { UserStatus } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      userId: string;
    }
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AuthRequiredError();
    }

    const token = authHeader.slice(7);
    const payload = verifyAccessToken(token);

    // Verify the user still exists and is active
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, status: true },
    });

    if (!user || user.status === UserStatus.DELETED || user.status === UserStatus.SUSPENDED) {
      throw new AuthRequiredError();
    }

    req.userId = user.id;
    next();
  } catch (err) {
    next(err);
  }
}
