import { expect, it } from 'vitest';
import { presenceToday } from './presence';

it('forgets the presence of the day before', () => {
  expect(presenceToday({ currentPresence: 'half', lastPresenceDate: '2026-07-14' }, '2026-07-14')?.label).toBe('Demi-journée');
  expect(presenceToday({ currentPresence: 'absent', lastPresenceDate: '2026-07-13' }, '2026-07-14')).toBeNull();
  expect(presenceToday({ currentPresence: 'present' }, '2026-07-14')).toBeNull();
  expect(presenceToday({ currentPresence: 'inconnu', lastPresenceDate: '2026-07-14' }, '2026-07-14')).toBeNull();
});
