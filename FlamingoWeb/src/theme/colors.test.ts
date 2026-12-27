import { describe, expect, it } from 'vitest';
import colors from './colors.json';

const channel = (hex: string, i: number) => {
  const v = parseInt(hex.slice(i, i + 2), 16) / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
const contrast = (a: string, b: string) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

const WHITE = '#FFFFFF';
const SCALES = ['neutral', 'green', 'red', 'rose', 'amber', 'blue'];

/** Text colour, then the surfaces it is written on. */
const PAIRS: [string, string[]][] = [
  ['foreground', ['background', 'card', 'popover', 'muted']],
  ['muted-foreground', ['background', 'card', 'popover', 'muted']],
  ['success-ink', ['card', 'success-soft']],
  ['warning-ink', ['card', 'warning-soft']],
  ['error-ink', ['card', 'error-soft']],
  ['info-ink', ['card', 'info-soft']],
  ['primary-ink', ['background', 'card', 'primary-soft']],
  ['sidebar-foreground', ['sidebar', 'sidebar-end']],
  ...SCALES.flatMap((scale): [string, string[]][] => [
    [`${scale}-500`, ['card']],
    [`${scale}-600`, ['card', `${scale}-50`]],
    [`${scale}-700`, ['card', `${scale}-50`, `${scale}-100`]],
    [`${scale}-800`, ['card', `${scale}-50`, `${scale}-100`]],
  ]),
  ['neutral-400', ['card', 'neutral-50']],
];

describe('every text stays readable (WCAG AA, 4.5:1)', () => {
  for (const mode of ['light', 'dark'] as const) {
    for (const [name, accent] of Object.entries(colors.accents)) {
      const tokens: Record<string, string> = { ...colors[mode], ...accent[mode] };
      it(`${mode}, ${name}`, () => {
        const failures = PAIRS.flatMap(([text, surfaces]) => surfaces
          .map((surface) => ({ text, surface, ratio: contrast(tokens[text], tokens[surface]) }))
          .filter(({ ratio }) => ratio < 4.5));
        for (const fill of ['primary', 'primary-end', 'destructive']) {
          const ratio = contrast(WHITE, tokens[fill]);
          if (ratio < 4.5) failures.push({ text: 'white', surface: fill, ratio });
        }
        expect(failures).toEqual([]);
      });
    }
  }

  it('the two modes define the same colours', () => {
    expect(Object.keys(colors.dark)).toEqual(Object.keys(colors.light));
  });
});
