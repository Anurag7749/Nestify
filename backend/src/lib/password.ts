/**
 * Password hashing utilities using bcryptjs.
 * TR-003: Properly configured bcrypt with unique salts.
 */

import bcrypt from 'bcryptjs';
import { config } from '../config';

export async function hashPassword(plaintext: string): Promise<string> {
  return bcrypt.hash(plaintext, config.bcrypt.rounds);
}

export async function verifyPassword(plaintext: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plaintext, hash);
}
