import { describe, expect, it } from 'vitest';
import { arrivalsLists, liveTableState, nextBookingOn, type LiveRes } from '@/lib/live-floor';
import { customerStats } from '@/lib/customers';
import { reconfirmationBadge, DEFAULT_BOOKING_POLICY } from '@/lib/booking-policy';
import { SHIFT_RANGES, shiftCounters } from '@/lib/data';
import { tableState } from '@/lib/rotation';

const booking = {
  id: 'booking', name: 'Cliente', phone: '333-111', date: '2026-12-10', shift: 'sera',
  time: '20:30', arrived: false, no_show: true, people: 4, outside: false,
  table_ids: ['table'], notes: '', status: 'confirmed', channel: 'online',
};
const cfg = { duration: 90, buffer: 15 };
const now = new Date('2026-12-10T19:46:00Z');

describe('No-Show visibile senza occupazione', () => {
  it('resta nella lista dei mancati arrivi', () => {
    const lists = arrivalsLists([booking]);
    expect(lists.noShows.map(r => r.id)).toEqual(['booking']);
    expect(lists.incoming).toEqual([]);
    expect(lists.seated).toEqual([]);
  });
  it('non blocca un passante sullo stesso tavolo e non conta coperti attesi', () => {
    expect(liveTableState('table', [booking], 1246, cfg)).toEqual({ kind: 'free' });
    expect(tableState('table', { id: 'walkin', time: '20:46' }, [booking], cfg).kind).toBe('free');
    expect(nextBookingOn(['table'], [booking], 1200)).toBeNull();
    expect(shiftCounters([booking])).toEqual({ total: 0, pending: 0, inside: 0, outside: 0 });
  });
  it('conta il No-Show in rubrica prima della fine del turno solo sul telefono corretto', () => {
    expect(customerStats({ phone: '333 111', extra_phones: [] }, [booking], SHIFT_RANGES, now).noShows).toBe(1);
    expect(customerStats({ phone: '999', extra_phones: [] }, [booking], SHIFT_RANGES, now).noShows).toBe(0);
  });
  it('segnare l’arrivo elimina il mancato arrivo e occupa il tavolo', () => {
    const arrived: LiveRes = { ...booking, arrived: true, no_show: false };
    expect(arrivalsLists([arrived]).noShows).toEqual([]);
    expect(liveTableState('table', [arrived], 1246, cfg).kind).toBe('seated');
    expect(customerStats({ phone: '333111', extra_phones: [] }, [{ ...booking, arrived: true, no_show: false }], SHIFT_RANGES, now).noShows).toBe(0);
  });
  it('mostra lo stato persistito invece di Da riconfermare', () => {
    expect(reconfirmationBadge(booking, now, DEFAULT_BOOKING_POLICY)).toEqual({ urgent: true, label: 'Non arrivato · No-Show' });
  });
});