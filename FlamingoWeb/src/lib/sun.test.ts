import { describe, expect, it } from 'vitest';
import { skyAt, sunTimes } from './sun';

const at = (month: number, day: number, hour = 12, minute = 0) => new Date(2026, month - 1, day, hour, minute);

describe('sun', () => {
  it('follows the seasons in Tunisia', () => {
    expect(sunTimes(at(12, 27)).sunset).toBeCloseTo(17.17, 0);
    expect(sunTimes(at(6, 21)).sunset).toBeCloseTo(19.68, 0);
    expect(sunTimes(at(6, 21)).sunrise).toBeCloseTo(5.0, 0);
  });

  it('gives the sky of each moment', () => {
    expect(skyAt(at(12, 27, 7, 30)).sky).toBe('dawn');
    expect(skyAt(at(12, 27, 12)).sky).toBe('day');
    expect(skyAt(at(12, 27, 17)).sky).toBe('dusk');
    expect(skyAt(at(12, 27, 19)).sky).toBe('night');
    // The same hour is still daylight in summer.
    expect(skyAt(at(6, 21, 17)).sky).toBe('day');
  });

  it('keeps the sun and the moon on their way', () => {
    for (let hour = 0; hour < 24; hour++) {
      const { progress } = skyAt(at(3, 20, hour));
      expect(progress).toBeGreaterThanOrEqual(0);
      expect(progress).toBeLessThanOrEqual(1);
    }
    expect(skyAt(at(3, 20, 12, 20)).progress).toBeCloseTo(0.5, 1);
  });
});
