/**
 * Connections & Messaging schemas — Zod validation.
 */

import { z } from 'zod';

export const sendConnectionSchema = z.object({
  recipientId: z.string().uuid('Invalid recipient ID'),
  message: z.string().max(300, 'Intro message too long').optional(),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export const sendMessageSchema = z.object({
  body: z
    .string()
    .min(1, 'Message cannot be empty')
    .max(2000, 'Message too long'),
});

export const contactConsentSchema = z.object({
  fieldType: z.enum(['EMAIL', 'PHONE']),
  status: z.enum(['GRANTED', 'REVOKED']),
});

export type SendConnectionInput = z.infer<typeof sendConnectionSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type ContactConsentInput = z.infer<typeof contactConsentSchema>;
