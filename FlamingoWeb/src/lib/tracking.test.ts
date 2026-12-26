import { describe, expect, it } from 'vitest';
import type { Timestamp } from 'firebase/firestore';
import { describeBrowser, formatLastSeen, formatMinutes, isOnline, lastDays, listPeople, minutesOn, type Device } from './tracking';

const NOW = new Date(2026, 11, 16, 14, 0).getTime();
const ago = (minutes: number) => ({ toMillis: () => NOW - minutes * 60_000 }) as Timestamp;
const device = (over: Partial<Device>): Device => ({
  id: 'u1_a', uid: 'u1', installId: 'a', platform: 'web', deviceName: 'Chrome sur Windows', name: 'Karim',
  email: 'karim@flamingo.test', role: 'serveur', online: true, lastSeenAt: ago(1), ...over,
});

describe('tracking', () => {
  it('is online only while reports keep coming', () => {
    expect(isOnline(device({}), NOW)).toBe(true);
    expect(isOnline(device({ lastSeenAt: ago(6) }), NOW)).toBe(false);
    expect(isOnline(device({ online: false }), NOW)).toBe(false);
  });

  it('groups devices by person and keeps staff never seen', () => {
    const people = listPeople(
      [device({ lastSeenAt: ago(60) }), device({ id: 'u1_b', installId: 'b', platform: 'android' })],
      [{ id: 'u1', uid: 'u1', fullName: 'Karim Jaziri', role: 'serveur' }, { id: 'u2', uid: 'u2', fullName: 'Nadia' }, { id: 'w', uid: null }],
      [], NOW,
    );
    expect(people.map((p) => [p.name, p.devices.length, p.online])).toEqual([['Karim Jaziri', 2, true], ['Nadia', 0, false]]);
    expect(people[0].devices[0].platform).toBe('android');
  });

  it('shows a blocked person as offline, even without staff record', () => {
    const [person] = listPeople([device({})], [], [{ id: 'u1' }], NOW);
    expect(person).toMatchObject({ blocked: true, online: false });
    expect(listPeople([], [], [{ id: 'x', email: 'a@b.c' }], NOW)[0]).toMatchObject({ name: 'a@b.c', blocked: true });
  });

  it('shows an administrator as such, whatever the staff record says', () => {
    const people = listPeople([], [{ id: 'u1', uid: 'u1', fullName: 'Karim', role: 'serveur' }], [], NOW, [{ id: 'u1' }, { id: 'u9', email: 'a@b.c' }]);
    expect(people.map((p) => p.role)).toEqual(['admin', 'admin']);
  });

  it('adds up usage over days, across a month change', () => {
    expect(lastDays(3, new Date(2026, 11, 1))).toEqual(['2026-11-29', '2026-11-30', '2026-12-01']);
    const d = device({ minutesByDay: { '2026-12-15': 30, '2026-12-16': 34, '2026-11-01': 500 } });
    expect(minutesOn([d], ['2026-12-15', '2026-12-16'])).toBe(64);
    expect(formatMinutes(64)).toBe('1 h 04');
  });

  it('writes times and browsers in plain French', () => {
    expect(formatLastSeen(0, NOW)).toBe('Jamais vu');
    expect(formatLastSeen(NOW - 180_000, NOW)).toBe('Il y a 3 min');
    expect(formatLastSeen(NOW - 3 * 3_600_000, NOW)).toBe("Aujourd'hui à 11:00");
    expect(describeBrowser('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0 Safari/537.36')).toBe('Chrome sur Windows');
    expect(describeBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605 Version/18.0 Mobile Safari/604.1')).toBe('Safari sur iPhone');
  });
});
