import { z } from 'zod';
import { CATEGORIES } from './readiness';
const short = z.string().trim().min(1).max(200);
export const brandSchema = z.object({ name: short, website: z.string().url().max(500).optional(), tone: z.string().max(500).optional(),
  targetMarkets: z.array(z.string().max(80)).max(30).default([]), languages: z.array(z.string().max(20)).max(10).default(['en']) });
export const productSchema = z.object({ name: short, description: z.string().max(5000).optional(), priceMinor: z.number().int().min(0).max(1e12).optional(), currency: z.string().length(3).toUpperCase().optional() });
export const pasteSchema = z.object({ title: short, text: z.string().min(1).max(200_000) });
export const urlSchema = z.object({ url: z.string().url().max(2000) });
export const factSchema = z.object({ category: z.enum(CATEGORIES), statement: z.string().trim().min(1).max(2000) });
export const factUpdateSchema = z.object({ statement: z.string().trim().min(1).max(2000).optional(), status: z.enum(['PROPOSED', 'APPROVED', 'REJECTED']).optional() });
export const projectSchema = z.object({ brandId: z.string().uuid(), productId: z.string().uuid().optional(), name: short, objective: short, audience: short, market: short,
  language: z.string().max(20), desiredOutcome: z.string().max(1000).optional() });
