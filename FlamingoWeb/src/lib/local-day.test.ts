import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { localDay } from './local-day';

describe('localDay', () => {
  beforeAll(() => { vi.stubEnv('TZ', 'Africa/Tunis'); });
  afterAll(() => { vi.unstubAllEnvs(); });

  it('is already the new day just after midnight in Tunisia', () => {
    const justAfterMidnight = new Date('2026-01-04T23:30:00Z');
    expect(justAfterMidnight.toISOString().slice(0, 10)).toBe('2026-01-04');
    expect(localDay(justAfterMidnight)).toBe('2026-01-05');
  });

  it('changes year at local midnight', () => {
    expect(localDay(new Date('2026-12-31T22:59:00Z'))).toBe('2026-12-31');
    expect(localDay(new Date('2026-12-31T23:00:00Z'))).toBe('2027-01-01');
  });
});
