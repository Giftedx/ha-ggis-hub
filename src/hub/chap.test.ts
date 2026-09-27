import { describe, expect, it } from 'vitest';
import { CHAP_RETORTS, chapRetortAt } from './chap';

describe('chapRetortAt', () => {
  it('returns the first retort for index 0', () => {
    expect(chapRetortAt(0)).toBe(CHAP_RETORTS[0]);
  });

  it('advances one retort per index', () => {
    expect(chapRetortAt(1)).toBe(CHAP_RETORTS[1]);
    expect(chapRetortAt(2)).toBe(CHAP_RETORTS[2]);
  });

  it('wraps back to the start once the table is exhausted', () => {
    expect(chapRetortAt(CHAP_RETORTS.length)).toBe(CHAP_RETORTS[0]);
    expect(chapRetortAt(CHAP_RETORTS.length + 1)).toBe(CHAP_RETORTS[1]);
  });
});

describe('CHAP_RETORTS table', () => {
  it('offers more than one retort so repeated chaps feel alive', () => {
    expect(CHAP_RETORTS.length).toBeGreaterThan(1);
  });

  it('ships only spoken copy because the semantic status owns chap responses', () => {
    for (const retort of CHAP_RETORTS) {
      expect(Object.keys(retort)).toEqual(['spoken']);
      expect(retort.spoken.length).toBeGreaterThan(0);
    }
  });
});
