import { describe, expect, it } from 'vitest';
import { createAnswerTimer } from './answer-timing';

describe('createAnswerTimer', () => {
  it('distingue la primera respuesta de la corrección', () => {
    let t = 1_000;
    const timer = createAnswerTimer(() => t);
    timer.track({});
    timer.track({ a: '1' });
    t = 2_000;
    timer.track({ a: '1', b: '3' });
    t = 5_000;
    timer.track({ a: '4', b: '3' });
    t = 6_000;
    expect(timer.timings()).toEqual({ a: [5_000, 1_000], b: [4_000, 4_000] });
    timer.reset();
    expect(timer.timings()).toEqual({});
  });
});
