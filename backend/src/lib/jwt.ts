/**
 * JWT helpers — sign/verify access and refresh tokens.
 * TR-004: short access lifetime, refresh rotation, revocation.
 */

import jwt from 'jsonwebtoken';
import { config } from '../config';
import { TokenExpiredError, TokenInvalidError } from '../errors';

export interface AccessTokenPayload {
  sub: string; // userId
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string; // userId
  jti: string; // unique token id (stored hashed in DB for revocation)
  type: 'refresh';
}

export function signAccessToken(userId: string): string {
  return jwt.sign({ sub: userId, type: 'access' }, config.jwt.accessSecret, {
    expiresIn: config.jwt.accessExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export function signRefreshToken(userId: string, jti: string): string {
  return jwt.sign({ sub: userId, jti, type: 'refresh' }, config.jwt.refreshSecret, {
    expiresIn: config.jwt.refreshExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const payload = jwt.verify(token, config.jwt.accessSecret) as AccessTokenPayload;
    if (payload.type !== 'access') throw new TokenInvalidError();
    return payload;
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) throw new TokenExpiredError();
    if (err instanceof TokenExpiredError || err instanceof TokenInvalidError) throw err;
    throw new TokenInvalidError();
  }
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  try {
    const payload = jwt.verify(token, config.jwt.refreshSecret) as RefreshTokenPayload;
    if (payload.type !== 'refresh') throw new TokenInvalidError();
    return payload;
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) throw new TokenExpiredError();
    if (err instanceof TokenExpiredError || err instanceof TokenInvalidError) throw err;
    throw new TokenInvalidError();
  }
}
