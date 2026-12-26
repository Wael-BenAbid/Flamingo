import { describe, expect, it } from 'vitest';
import { normalizeRole } from './roles';

describe('normalizeRole', () => {
  it('knows the current roles and the old names', () => {
    expect(normalizeRole('serveur')).toBe('serveur');
    expect(normalizeRole(' Sécurité ')).toBe('serveur');
    expect(normalizeRole('Chef de cuisine')).toBe('cuisinier');
    expect(normalizeRole('Gérant')).toBe('responsable');
  });

  it('gives no role to anything else', () => {
    expect(['', 'vip', 'constructor', null, undefined, 3].map(normalizeRole)).toEqual([null, null, null, null, null, null]);
  });
});
