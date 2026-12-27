import { describe, expect, it } from 'vitest';
import { buildAlerts } from './alerts';

const TODAY = '2026-07-14';

describe('buildAlerts', () => {
  it('says nothing when everything is in order', () => {
    expect(buildAlerts({
      inventory: [{ id: 'a', name: 'Eau', stockQuantity: 50, minStock: 10 }],
      reservations: [{ date: TODAY, status: 'confirmed' }],
      workers: [{ id: 'w', fullName: 'Ali', currentPresence: 'present' }],
    }, TODAY)).toEqual([]);
  });

  it('lists every product at or under its minimum, old field names included', () => {
    const alerts = buildAlerts({
      inventory: [
        { id: 'a', name: 'Eau', stockQuantity: 10, minStock: 10 },
        { id: 'b', name: 'Citron', quantity: 1, minimumStock: 5 },
        { id: 'c', name: 'Café', stockQuantity: 11, minStock: 10 },
      ],
    }, TODAY);
    expect(alerts.map((a) => a.title)).toEqual(['Eau : 10 restants', 'Citron : 1 restant']);
  });

  it('counts the arrivals of today only', () => {
    const [alert] = buildAlerts({
      reservations: [
        { date: TODAY, status: 'pending' }, { date: TODAY, status: 'pending' },
        { date: TODAY, status: 'cancelled' }, { date: '2026-07-15', status: 'pending' },
      ],
    }, TODAY);
    expect(alert).toMatchObject({ to: '/arrivals', title: "2 réservations en attente d'arrivée" });
  });

  it('forgets the absence of the day before', () => {
    const yesterday = { id: 'w', fullName: 'Ali', currentPresence: 'absent', lastPresenceDate: '2026-07-13' };
    expect(buildAlerts({ workers: [yesterday] }, TODAY)).toEqual([]);
  });

  it('puts access requests first, then names a few absent people', () => {
    const alerts = buildAlerts({
      accessRequests: 1,
      workers: ['Ali', 'Sami', 'Nour', 'Hela'].map((fullName, i) => ({ id: String(i), fullName, currentPresence: 'absent', lastPresenceDate: TODAY })),
    }, TODAY);
    expect(alerts[0]).toMatchObject({ to: '/tracking', title: "1 demande d'accès" });
    expect(alerts[1]).toMatchObject({ title: "4 absents aujourd'hui", detail: 'Ali, Sami, Nour…' });
  });
});
