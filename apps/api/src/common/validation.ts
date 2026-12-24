import { z } from 'zod';
export const registerSchema = z.object({
  email: z.string().email().max(254).transform(s => s.toLowerCase()),
  password: z.string().min(10).max(128),
  name: z.string().trim().min(1).max(100),
  orgName: z.string().trim().min(1).max(100),
});
export const loginSchema = z.object({ email: z.string().email().transform(s => s.toLowerCase()), password: z.string().min(1).max(128) });
