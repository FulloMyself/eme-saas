import { z } from 'zod';

const email = z.string().trim().toLowerCase().email().max(254);
// bcrypt only uses the first 72 bytes, so cap by bytes rather than characters.
export const passwordSchema = z.string().min(10, 'At least 10 characters')
  .refine((v) => Buffer.byteLength(v, 'utf8') <= 72, 'Too long (max 72 bytes)');

export const registerBody = z.object({
  name: z.string().trim().min(1).max(120),
  email,
  password: passwordSchema,
  businessName: z.string().trim().min(1).max(160),
}).strict();

export const loginBody = z.object({
  email,
  password: z.string().min(1).max(200),
}).strict();
