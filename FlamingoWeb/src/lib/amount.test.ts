import { describe, expect, it } from 'vitest';
import { parseAmount } from './amount';

describe('parseAmount', () => {
  it('reads a comma as a decimal point', () => {
    expect(parseAmount('12,5')).toBe(12.5);
    expect(parseAmount(' 7.25 ')).toBe(7.25);
    expect(parseAmount('0')).toBe(0);
  });

  it('refuses what is not a positive number', () => {
    for (const text of ['', '  ', '-3', 'abc', '1,2,3', '12 DT', 'Infinity']) expect(parseAmount(text)).toBeNull();
  });
});
