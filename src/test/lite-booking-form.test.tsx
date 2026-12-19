import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { Customer, Reservation, RTable, Room } from '@/lib/data';
import { LiteBookingForm } from '@/components/gantt/LiteBookingForm';

const h = vi.hoisted(() => ({ insert: vi.fn(), update: vi.fn(), saved: vi.fn(), close: vi.fn(), customers: [] as Customer[], rows: [] as Reservation[], rooms: [{ id: 'room', name: 'Interno', open_days: [0,1,2,3,4,5,6] }] as Room[] }));
vi.mock('@/lib/data', async (original) => ({ ...await original<typeof import('@/lib/data')>(), useCustomers: () => ({ data: h.customers }), useReservations: () => ({ data: h.rows, isLoading: false, isError: false }), useRooms: () => ({ data: h.rooms }) }));
vi.mock('@/lib/membership', () => ({ useMembership: () => ({ data: { role: 'master' } }), useSettings: () => ({ duration: 90, buffer: 15, weekly: {}, holidays: [], shifts: { colazione: { enabled: false, from: '07:30', to: '10:30' }, pranzo: { enabled: true, from: '12:00', to: '14:30', days: [0,1,2,3,4,5,6] }, sera: { enabled: true, from: '19:00', to: '23:00', days: [0,1,2,3,4,5,6] } } }) }));
vi.mock('@/lib/extras', () => ({ useServiceClock: () => new Date('2026-12-19T12:00:00Z') }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: (name: string) => ({
  insert: (values: unknown) => { h.insert(name, values); return name === 'customers' ? { select: () => ({ single: async () => ({ data: { id: 'c-1' }, error: null }) }) } : Promise.resolve({ error: null }); },
  update: (values: unknown) => { h.update(name, values); const query = { eq: () => query, then: (resolve: (v: unknown) => void) => Promise.resolve({ error: null }).then(resolve) }; return query; },
}) } }));
afterEach(() => { cleanup(); vi.clearAllMocks(); h.customers = []; h.rows = []; h.rooms = [{ id: 'room', name: 'Interno', open_days: [0,1,2,3,4,5,6] }] as Room[]; });
const table = { id: 't-1', name: '1', room_id: 'room', seats: 4, coperti_comodi: 4, coperti_max: 4 } as RTable;
const setup = (rows: Reservation[] = []) => render(<LiteBookingForm date="2026-12-22" shift="pranzo" time="12:30" tableId="t-1" rows={rows} tables={[table, { ...table, id: 't-2', name: '2' }]} restaurantId="restaurant-1" onClose={h.close} onSaved={h.saved} />);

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

it('seleziona più tavoli e li salva insieme', async () => {
  setup();
  fireEvent.change(screen.getByLabelText('Nome cliente'), { target: { value: 'Comitiva' } });
  fireEvent.click(screen.getByRole('button', { name: 'Scegli tavoli' }));
  fireEvent.click(screen.getByRole('button', { name: 'T. 2 (4-4p)' }));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salva prenotazione' })); });
  expect(h.insert).toHaveBeenCalledWith('reservations', expect.objectContaining({ table_ids: ['t-1', 't-2'] }));
});
it('consente di salvare senza tavoli assegnati', async () => {
  setup();
  fireEvent.change(screen.getByLabelText('Nome cliente'), { target: { value: 'Da sistemare' } });
  fireEvent.click(screen.getByRole('button', { name: 'Da assegnare' }));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salva prenotazione' })); });
  expect(h.insert).toHaveBeenCalledWith('reservations', expect.objectContaining({ table_ids: [] }));
});
it('sceglie il turno coerente quando cambia orario e salva il nuovo giorno', async () => {
  setup();
  fireEvent.change(screen.getByLabelText('Nome cliente'), { target: { value: 'Cena' } });
  fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-12-23' } });
  fireEvent.change(screen.getByLabelText('Orario'), { target: { value: '20:00' } });
  expect(screen.getByLabelText('Turno')).toHaveValue('sera');
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salva prenotazione' })); });
  expect(h.insert).toHaveBeenCalledWith('reservations', expect.objectContaining({ date: '2026-12-23', shift: 'sera', time: '20:00' }));
});
it('ricerca per nome, compila il telefono e riusa il cliente senza duplicarlo', async () => {
  h.customers = [{ id: 'existing', name: 'Mario Rossi', phone: '333 1234567' } as Customer];
  setup();
  fireEvent.change(screen.getByLabelText('Nome cliente'), { target: { value: 'Ros' } });
  fireEvent.click(screen.getByRole('button', { name: 'Mario Rossi · 333 1234567' }));
  expect(screen.getByLabelText('Nome cliente')).toHaveValue('Mario Rossi');
  expect(screen.getByLabelText('Telefono')).toHaveValue('333 1234567');
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salva prenotazione' })); });
  expect(h.insert).not.toHaveBeenCalledWith('customers', expect.anything());
  expect(h.insert).toHaveBeenCalledWith('reservations', expect.objectContaining({ customer_id: 'existing', phone: '3331234567' }));
});
it('ricerca anche per numero di telefono parziale', () => {
  h.customers = [{ id: 'existing', name: 'Mario Rossi', phone: '3331234567' } as Customer];
  setup();
  fireEvent.change(screen.getByLabelText('Telefono'), { target: { value: '33312' } });
  expect(screen.getByRole('button', { name: 'Mario Rossi · 3331234567' })).toBeVisible();
});
it('ricontrolla la sovrapposizione sul giorno cambiato', async () => {
  h.rows = [{ id: 'future', name: 'Occupante futuro', time: '12:30', shift: 'pranzo', table_ids: ['t-1'], no_show: false } as Reservation];
  setup();
  fireEvent.change(screen.getByLabelText('Nome cliente'), { target: { value: 'Comitiva' } });
  fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-12-23' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salva prenotazione' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('si sovrappone a Occupante futuro');
  expect(h.insert).not.toHaveBeenCalled();
});
it('blocca coperti oltre il massimo dei tavoli scelti', async () => {
  setup();
  fireEvent.change(screen.getByLabelText('Nome cliente'), { target: { value: 'Comitiva' } });
  fireEvent.change(screen.getByLabelText('Coperti'), { target: { value: '5' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salva prenotazione' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Troppi coperti');
  expect(h.insert).not.toHaveBeenCalled();
});

it('non sposta di nascosto i tavoli di una prenotazione bloccata', async () => {
  const booking = { id: 'locked', name: 'Comitiva bloccata', time: '12:30', people: 2, table_ids: ['t-1'], tavolo_bloccato: true } as Reservation;
  render(<LiteBookingForm date="2026-12-22" shift="pranzo" time="12:30" reservation={booking} rows={[booking]} tables={[table]} restaurantId="restaurant-1" onClose={h.close} onSaved={h.saved} />);
  fireEvent.click(screen.getByRole('button', { name: 'Da assegnare' }));
  fireEvent.click(screen.getByRole('button', { name: 'Salva prenotazione' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Prenotazione bloccata');
  expect(h.update).not.toHaveBeenCalled();
});

it('in modifica salva anche i nuovi tavoli e la nuova data', async () => {
  const booking = { id: 'edit', name: 'Comitiva', time: '12:30', people: 2, table_ids: ['t-1'] } as Reservation;
  render(<LiteBookingForm date="2026-12-22" shift="pranzo" time="12:30" reservation={booking} rows={[booking]} tables={[table]} restaurantId="restaurant-1" onClose={h.close} onSaved={h.saved} />);
  fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-12-23' } });
  fireEvent.click(screen.getByRole('button', { name: 'Da assegnare' }));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salva prenotazione' })); });
  expect(h.update).toHaveBeenCalledWith('reservations', expect.objectContaining({ date: '2026-12-23', table_ids: [] }));
});


it('esclude le sale chiuse e mostra una sola sala aperta alla volta', () => {
  h.rooms.push({ id: 'veranda', name: 'Veranda', open_days: [0,1,2,3,4,5,6] } as Room, { id: 'closed', name: 'Dehors', closed_shifts: ['pranzo'] } as Room);
  render(<LiteBookingForm date="2026-12-22" shift="pranzo" time="12:30" rows={[]} tables={[table, { ...table, id: 'v', name: 'V', room_id: 'veranda' }, { ...table, id: 'c', name: 'C', room_id: 'closed' }]} restaurantId="restaurant-1" onClose={h.close} onSaved={h.saved} />);
  expect(screen.queryByLabelText('Sala')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Scegli tavoli' }));
  expect(screen.getByRole('button', { name: 'T. 1 (4-4p)' })).toBeVisible();
  expect(screen.queryByRole('option', { name: 'Dehors' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /T\. C/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /T\. V/ })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Sala'), { target: { value: 'veranda' } });
  expect(screen.getByRole('button', { name: 'T. V (4-4p)' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'T. 1 (4-4p)' })).not.toBeInTheDocument();
});
it('gli occupati sono opzionali e restano non selezionabili', () => {
  render(<LiteBookingForm date="2026-12-22" shift="pranzo" time="12:30" rows={[{ id: 'busy', name: 'Occupante', time: '12:30', table_ids: ['t-1'] } as Reservation]} tables={[table]} restaurantId="restaurant-1" onClose={h.close} onSaved={h.saved} />);
  fireEvent.click(screen.getByRole('button', { name: 'Scegli tavoli' }));
  expect(screen.queryByRole('button', { name: /T\. 1/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('Mostra anche occupati'));
  expect(screen.getByRole('button', { name: 'T. 1 (4-4p) · Occupato 12:30' })).toBeDisabled();
});
it('mantiene un tavolo selezionato in sala chiusa finché viene rimosso e blocca il salvataggio', async () => {
  h.rooms[0]!.closed_shifts = ['pranzo'];
  setup();
  fireEvent.click(screen.getByRole('button', { name: 'Scegli tavoli' }));
  expect(screen.getByRole('button', { name: 'T. 1 (4-4p) · Sala chiusa' })).toBeEnabled();
  fireEvent.change(screen.getByLabelText('Nome cliente'), { target: { value: 'Cliente' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salva prenotazione' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('verifica le sale aperte');
  expect(h.insert).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'T. 1 (4-4p) · Sala chiusa' }));
  expect(screen.queryByRole('button', { name: /T\. 1/ })).not.toBeInTheDocument();
});
it('conserva la selezione multipla cambiando sala o richiudendo il selettore', () => {
  h.rooms.push({ id: 'veranda', name: 'Veranda', open_days: [0,1,2,3,4,5,6] } as Room);
  render(<LiteBookingForm date="2026-12-22" shift="pranzo" time="12:30" tableId="t-1" rows={[]} tables={[table, { ...table, id: 'v', name: 'V', room_id: 'veranda' }]} restaurantId="restaurant-1" onClose={h.close} onSaved={h.saved} />);
  fireEvent.click(screen.getByRole('button', { name: 'Scegli tavoli' }));
  fireEvent.change(screen.getByLabelText('Sala'), { target: { value: 'veranda' } });
  expect(screen.getByRole('button', { name: 'T. 1 (4-4p)' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'T. V (4-4p)' }));
  fireEvent.click(screen.getByRole('button', { name: 'Chiudi tavoli' }));
  expect(screen.getByText(/Selezionati: 1\+V/)).toBeVisible();
});
it('ricalcola le sale aperte quando cambia giorno', () => {
  h.rooms[0]!.closed_shifts = ['2026-12-23|pranzo'];
  setup();
  fireEvent.click(screen.getByRole('button', { name: 'Da assegnare' }));
  fireEvent.click(screen.getByRole('button', { name: 'Scegli tavoli' }));
  expect(screen.getByRole('button', { name: 'T. 1 (4-4p)' })).toBeVisible();
  fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-12-23' } });
  expect(screen.queryByRole('button', { name: /T\. 1/ })).not.toBeInTheDocument();
});
