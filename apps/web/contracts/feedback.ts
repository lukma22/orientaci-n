import { z } from 'zod';

/** POST /api/feedback — requiere sesión; la opinión se asocia al test de la cuenta. */
export const FeedbackRequest = z.object({
  message: z
    .string({ error: 'La opinión debe tener entre 1 y 1200 caracteres.' })
    .trim()
    .min(1, 'La opinión debe tener entre 1 y 1200 caracteres.')
    .max(1200, 'La opinión debe tener entre 1 y 1200 caracteres.'),
});
export type FeedbackRequestInput = z.input<typeof FeedbackRequest>;
export type FeedbackRequest = z.output<typeof FeedbackRequest>;

export const FeedbackResponse = z.object({ id: z.string(), createdAt: z.string() });
export type FeedbackResponse = z.infer<typeof FeedbackResponse>;
