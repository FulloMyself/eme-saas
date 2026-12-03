import { z } from 'zod'

z.config({ jitless: true })

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(12),
})

export const registerSchema = z.object({
  name: z.string().trim().min(1).max(160),
  email: z.string().trim().email(),
  password: z.string().min(12),
  businessName: z.string().trim().min(1).max(160),
})
