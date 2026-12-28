import { describe, expect, it } from 'vitest';
import { LOWEST, sharpness } from './sharpness';

const times = (n: number, run: () => void) => { for (let i = 0; i < n; i++) run(); };

describe('netteté de la mer', () => {
  it('baisse quand l\'appareil ralentit, puis remonte entièrement', () => {
    const sea = sharpness();
    times(6, () => sea.next(60));
    expect(sea.scale).toBe(LOWEST);
    times(40, () => sea.next(16));
    expect(sea.scale).toBe(1);
  });

  it('ne reste pas floue sur un téléphone limité à 30 images par seconde', () => {
    const sea = sharpness();
    times(10, () => sea.next(33));
    expect(sea.scale).toBe(1);
  });

  it('n\'hésite pas sans fin quand la pleine netteté est trop lourde', () => {
    const sea = sharpness();
    let changes = 0, before = sea.scale;
    times(400, () => { sea.next(sea.scale > 0.8 ? 32 : 16); if (sea.scale !== before) changes++; before = sea.scale; });
    expect(changes).toBeLessThan(24);
  });

  it('ne s\'arrête que si la lenteur dure', () => {
    const sea = sharpness();
    times(3, () => sea.next(120));
    expect(sea.scale).toBe(LOWEST);
    expect([sea.next(120), sea.next(16), sea.next(120), sea.next(120)]).not.toContain(true);
    expect(sea.next(120)).toBe(true);
  });
});
