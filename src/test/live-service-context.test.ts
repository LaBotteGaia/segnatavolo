import { describe, expect, it } from 'vitest';
import { liveServiceContext } from '@/lib/live-service-context';

describe('Sala Live: Adesso e pianificazione', () => {
  it('Adesso segue data, turno e minuto reali', () => {
    expect(liveServiceContext('2026-12-19', 'pranzo', 803, null)).toEqual({ date: '2026-12-19', shift: 'pranzo', isNow: true, nowMin: 803 });
    expect(liveServiceContext('2026-12-20', 'sera', 1200, null)).toEqual({ date: '2026-12-20', shift: 'sera', isNow: true, nowMin: 1200 });
  });
  it('un giorno futuro resta selezionato senza eventi o timer del presente', () => {
    expect(liveServiceContext('2026-12-19', 'pranzo', 803, { date: '2026-12-22', shift: 'sera' })).toEqual({ date: '2026-12-22', shift: 'sera', isNow: false, nowMin: null });
  });
  it('un giorno passato è consultabile senza arrivi e partenze reali', () => {
    expect(liveServiceContext('2026-12-19', 'pranzo', 803, { date: '2026-12-18', shift: 'pranzo' }).nowMin).toBeNull();
  });
  it('un altro turno di oggi è pianificazione', () => {
    expect(liveServiceContext('2026-12-19', 'pranzo', 803, { date: '2026-12-19', shift: 'sera' }).isNow).toBe(false);
  });
  it('tornare al servizio reale riattiva i timer', () => {
    expect(liveServiceContext('2026-12-19', 'pranzo', 803, { date: '2026-12-19', shift: 'pranzo' }).nowMin).toBe(803);
  });
});