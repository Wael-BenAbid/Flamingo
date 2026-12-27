import { describe, expect, it } from 'vitest';
import { describeAudit } from './audit-text';

const plain = (text: string) => text.replace(/\s/g, ' ');

describe('describeAudit', () => {
  it('says what was done to a reservation', () => {
    const { kind, label, section, details } = describeAudit({
      action: 'create-reservation', collection: 'reservations',
      details: { name: 'Leïla Gharbi', date: '2026-07-14', adults: 2, children: 0 },
    });
    expect([kind, label, section, details]).toEqual(['create', 'Réservation créée', 'Réservations', 'Leïla Gharbi · 14 juillet · 2 adultes']);
  });

  it('does not repeat the status of a reservation, but gives the presence of a worker', () => {
    expect(describeAudit({ action: 'status-cancelled', collection: 'reservations', details: { name: 'Anis', status: 'cancelled' } }))
      .toMatchObject({ kind: 'update', label: 'Réservation annulée', details: 'Anis' });
    expect(describeAudit({ action: 'presence', collection: 'attendance', details: { workerId: 'w1', date: '2026-07-14', status: 'half' } }, () => 'Karim').details)
      .toBe('Karim · 14 juillet · demi-journée');
  });

  it('gives amounts and the worker by name, never by id', () => {
    const record = { action: 'advance', collection: 'advances', details: { workerId: 'w1', month: '2026-07', amount: 1250.5, reason: 'Avance demandée' } };
    expect(plain(describeAudit(record, (id) => (id === 'w1' ? 'Karim Jaziri' : undefined)).details))
      .toBe('Karim Jaziri · juillet 2026 · 1 250,50 DT · Avance demandée');
    expect(plain(describeAudit(record).details)).toBe('juillet 2026 · 1 250,50 DT · Avance demandée');
  });

  it('keeps a code it does not know readable', () => {
    expect(describeAudit({ action: 'create', collection: 'daily_charges' }).label).toBe('Charge ajoutée');
    expect(describeAudit({ action: 'create', collection: 'positions' })).toMatchObject({ kind: 'create', label: 'Ajout', section: 'positions' });
    expect(describeAudit({ action: 'order.pay', collection: 'table_orders' })).toMatchObject({ kind: 'other', label: 'Order pay' });
    expect(describeAudit({})).toEqual({ kind: 'other', label: 'Action', section: '', details: '' });
  });
});
