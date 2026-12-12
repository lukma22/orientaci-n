import { z } from 'zod';

/** POST /api/feedback */
export const FeedbackRequest = z.object({
  message: z
    .string({ error: 'La opinión debe tener entre 1 y 1200 caracteres.' })
    .trim()
    .min(1, 'La opinión debe tener entre 1 y 1200 caracteres.')
    .max(1200, 'La opinión debe tener entre 1 y 1200 caracteres.'),
  assessmentId: z.uuid({ error: 'Evaluación inválida.' }).nullish().transform((v) => v ?? null),
});
export type FeedbackRequestInput = z.input<typeof FeedbackRequest>;
export type FeedbackRequest = z.output<typeof FeedbackRequest>;

export const FeedbackResponse = z.object({ id: z.string(), createdAt: z.string() });
export type FeedbackResponse = z.infer<typeof FeedbackResponse>;
