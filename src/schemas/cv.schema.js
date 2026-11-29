import { z } from 'zod';

// Query GET /api/cv: hanya `variant` (opsional; default 'public'). Parameter lain ditolak (strict).
export const cvQuerySchema = z
  .object({
    variant: z.enum(['public', 'full'], { error: "variant harus 'public' atau 'full'" }).optional(),
  })
  .strict();
