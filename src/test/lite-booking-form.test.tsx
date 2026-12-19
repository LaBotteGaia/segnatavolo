import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { Reservation, RTable } from '@/lib/data';
import { LiteBookingForm } from '@/components/gantt/LiteBookingForm';

const h = vi.hoisted(() => ({ insert: vi.fn(), update: vi.fn(), saved: vi.fn(), close: vi.fn() }));
vi.mock('@/lib/data', async (original) => ({ ...await original<typeof import('@/lib/data')>(), useCustomers: () => ({ data: [] }), useRooms: () => ({ data: [] }) }));
vi.mock('@/lib/membership', () => ({ useMembership: () => ({ data: { role: 'master' } }), useSettings: () => ({ duration: 90, buffer: 15, weekly: {}, holidays: [], shifts: { colazione: { enabled: false, from: '07:30', to: '10:30' }, pranzo: { enabled: true, from: '12:00', to: '14:30', days: [0,1,2,3,4,5,6] }, sera: { enabled: true, from: '19:00', to: '23:00', days: [0,1,2,3,4,5,6] } } }) }));
vi.mock('@/lib/extras', () => ({ useServiceClock: () => new Date('2026-12-19T12:00:00Z') }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: (name: string) => ({
  insert: (values: unknown) => { h.insert(name, values); return name === 'customers' ? { select: () => ({ single: async () => ({ data: { id: 'c-1' }, error: null }) }) } : Promise.resolve({ error: null }); },
  update: (values: unknown) => { h.update(name, values); const query = { eq: () => query, then: (resolve: (v: unknown) => void) => Promise.resolve({ error: null }).then(resolve) }; return query; },
}) } }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const table = { id: 't-1', name: '1', room_id: 'room', seats: 4, coperti_comodi: 4, coperti_max: 4 } as RTable;
const setup = (rows: Reservation[] = []) => render(<LiteBookingForm date="2026-12-22" shift="pranzo" time="12:30" tableId="t-1" rows={rows} tables={[table]} restaurantId="restaurant-1" onClose={h.close} onSaved={h.saved} />);

it('salva il giorno scelto e il tavolo, senza registrare un arrivo reale', async () => {
  setup();
  fireEvent.change(screen.getByLabelText('Nome cliente'), { target: { value: 'Cliente di prova' } });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salva prenotazione' })); });
  await vi.waitFor(() => expect(h.saved).toHaveBeenCalled());
  expect(h.insert).toHaveBeenCalledWith('reservations', expect.objectContaining({ date: '2026-12-22', shift: 'pranzo', time: '12:30', table_ids: ['t-1'], arrived: false, restaurant_id: 'restaurant-1' }));
});
it('i coperti vuoti non diventano una prenotazione valida', async () => {
  setup();
  fireEvent.change(screen.getByLabelText('Nome cliente'), { target: { value: 'Cliente di prova' } });
  fireEvent.change(screen.getByLabelText('Coperti'), { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salva prenotazione' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Inserisci almeno 1 persona');
  expect(h.insert).not.toHaveBeenCalled();
});
it('non salva se il tavolo è occupato nella stessa fascia', async () => {
  setup([{ id: 'old', name: 'Occupante', people: 2, time: '12:00', table_ids: ['t-1'], no_show: false } as Reservation]);
  fireEvent.change(screen.getByLabelText('Nome cliente'), { target: { value: 'Cliente di prova' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salva prenotazione' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('si sovrappone a Occupante');
  expect(h.insert).not.toHaveBeenCalled();
});