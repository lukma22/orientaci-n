/** Por pregunta: milisegundos desde la primera respuesta y desde el último cambio hasta el envío. */
export type AnswerTimings = Record<string, [first: number, last: number]>;

/**
 * Anota cuándo se respondió cada pregunta y cuándo se cambió. Se envía en
 * milisegundos «antes de ahora» para no depender del reloj del navegador.
 */
export function createAnswerTimer(now: () => number = Date.now) {
  let seen: Record<string, { value: unknown; first: number; last: number }> = {};
  return {
    reset() { seen = {}; },
    /** Recibe todas las respuestas actuales cada vez que cambian. */
    track(answers: Record<string, unknown>) {
      for (const [key, value] of Object.entries(answers)) {
        if (value === undefined || value === '') continue;
        const entry = seen[key];
        if (!entry) seen[key] = { value, first: now(), last: now() };
        else if (entry.value !== value) { entry.value = value; entry.last = now(); }
      }
    },
    timings(): AnswerTimings {
      const t = now();
      return Object.fromEntries(
        Object.entries(seen).map(([key, e]) => [key, [Math.max(0, t - e.first), Math.max(0, t - e.last)]]),
      );
    },
  };
}
