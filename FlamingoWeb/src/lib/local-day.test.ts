import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { localDay, serviceDay, startOf } from './local-day';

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

  it('keeps the evening together after midnight', () => {
    expect(serviceDay(new Date('2026-07-14T22:50:00Z'))).toBe('2026-07-14');
    expect(serviceDay(new Date('2026-07-15T00:30:00Z'))).toBe('2026-07-14');
    expect(serviceDay(new Date('2026-07-15T04:00:00Z'))).toBe('2026-07-15');
  });

  it('starts a day at local midnight', () => {
    expect(startOf('2026-07-15').toISOString()).toBe('2026-07-14T23:00:00.000Z');
  });
});
