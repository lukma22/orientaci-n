import { z } from 'zod';

/** GET /api/questionnaire — preguntas y opciones activas (sin ids internos ni dimensiones). */
export const QuestionnaireResponse = z.object({
  code: z.string(),
  version: z.number().int().positive(),
  options: z.array(z.object({ value: z.number().int(), label: z.string().min(1) })).min(2),
  questions: z.array(z.object({ key: z.string().min(1), text: z.string().min(1) })).min(1),
});
export type QuestionnaireResponse = z.infer<typeof QuestionnaireResponse>;
