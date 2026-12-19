import { useState, type CSSProperties } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { findCustomerByPhone, normPhone, NO_EXTRAS, rangesOf, validateReservation, isShiftClosed, useCustomers, useRooms, type Reservation, type RTable, type Shift } from '@/lib/data';
import { useMembership, useSettings } from '@/lib/membership';
import { useServiceClock } from '@/lib/extras';
import { reservationDateWarning } from '@/lib/date-warning';
import { clash } from '@/lib/gantt-scheduler';
import { walkinFit } from '@/lib/live-floor';

const input: CSSProperties = { display: 'block', width: '100%', boxSizing: 'border-box', padding: 10, margin: '4px 0 10px', border: '2px solid #111', borderRadius: 4, background: '#fff', color: '#111', fontSize: 18 };
const button: CSSProperties = { padding: '12px 16px', margin: '8px 8px 0 0', fontSize: 18, border: '2px solid #111', background: '#fff', color: '#111', borderRadius: 6 };

/** Modulo leggero: non usa finestre o CSS moderni sul terminale. */
export function LiteBookingForm({ date, shift, time: initialTime, tableId, reservation, rows, tables, restaurantId, onClose, onSaved }: {
  date: string; shift: Shift; time: string; tableId?: string; reservation?: Reservation;
  rows: Reservation[]; tables: RTable[]; restaurantId: string | null;
  onClose: () => void; onSaved: () => void | Promise<unknown>;
}) {
  const settings = useSettings();
  const now = useServiceClock();
  const { data: customers = [] } = useCustomers();
  const { data: rooms = [] } = useRooms();
  const master = useMembership().data?.role === 'master';
  const [name, setName] = useState(reservation?.name ?? '');
  const [phone, setPhone] = useState(reservation?.phone ?? '');
  const [people, setPeople] = useState(String(reservation?.people ?? 2));
  const [time, setTime] = useState((reservation?.time ?? initialTime).slice(0, 5));
  const [notes, setNotes] = useState(reservation?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ack, setAck] = useState<string | null>(null);
  const [force, setForce] = useState(false);
  const warning = reservationDateWarning(date, shift, time, rangesOf(settings), now);
  const closed = isShiftClosed(date, shift, settings);
  const ids = reservation?.table_ids ?? (tableId ? [tableId] : []);
  const save = async () => {
    if (!restaurantId || busy) return;
    const errors = validateReservation({ name, people, date, time, shift }, rangesOf(settings));
    if (Object.keys(errors).length) { setError(Object.values(errors).join(' · ')); return; }
    if (warning && ack !== warning.key) { setError('Conferma di aver verificato la data.'); return; }
    if (closed && !(master && force)) { setError('Turno chiuso: serve la conferma del Master.'); return; }
    const selected = tables.filter((t) => ids.includes(t.id));
    const pax = Number(people);
    if (selected.length === 1 && walkinFit(selected[0]!, pax) === 'too_small' || selected.length > 1 && pax > selected.reduce((n, t) => n + Math.max(t.coperti_max ?? t.seats, t.seats), 0)) { setError('Troppi coperti per i tavoli assegnati.'); return; }
    const comfort = selected.reduce((n, t) => n + (t.coperti_comodi ?? t.seats), 0);
    if (selected.length && pax > comfort && !window.confirm('La comitiva starà stretta. Confermare i posti scomodi?')) return;
    const candidate = { ...reservation, id: reservation?.id ?? 'new', name: name.trim(), people: pax, time, table_ids: ids };
    const overlap = rows.find((r) => r.id !== candidate.id && !r.no_show && r.table_ids.some((id) => ids.includes(id)) && clash(candidate, r, settings));
    if (overlap) { setError('Il tavolo si sovrappone a ' + overlap.name + ' delle ' + overlap.time); return; }
    setBusy(true); setError('');
    try {
      const normalized = normPhone(phone);
      const match = normalized ? findCustomerByPhone(customers, normalized) : undefined;
      let customerId = reservation?.customer_id ?? match?.id ?? null;
      if (!reservation && !customerId) {
        const result = await supabase.from('customers').insert({ restaurant_id: restaurantId, name: name.trim(), phone: normalized || null }).select('id').single();
        if (result.error) throw result.error;
        customerId = result.data.id;
      }
      const values = { name: name.trim(), phone: normalized || null, people: pax, time, notes: notes.trim(), ha_posti_scomodi: ids.length > 0 && pax > comfort };
      const result = reservation
        ? await supabase.from('reservations').update(values).eq('id', reservation.id).eq('restaurant_id', restaurantId)
        : await supabase.from('reservations').insert({ ...values, restaurant_id: restaurantId, date, shift, customer_id: customerId, table_ids: ids, ...NO_EXTRAS, is_new: !match, outside: selected.some((t) => rooms.find((room) => room.id === t.room_id)?.environment === 'esterno'), arrived: false });
      if (result.error) throw result.error;
      await onSaved(); onClose();
    } catch { setError('Salvataggio non riuscito. La prenotazione non è stata salvata: riprova.'); }
    finally { setBusy(false); }
  };
  return <form aria-label={reservation ? 'Modifica prenotazione leggera' : 'Nuova prenotazione leggera'} style={{ border: '3px solid #111', padding: 12, marginBottom: 12, background: '#fff' }} onSubmit={(e) => { e.preventDefault(); void save(); }}>
    <strong style={{ display: 'block', marginBottom: 10 }}>{reservation ? 'Modifica prenotazione' : 'Nuova prenotazione'} · {date.split('-').reverse().join('/')} · Tavolo {selectedTableNames(ids, tables)}</strong>
    <label>Nome cliente<input style={input} value={name} disabled={busy} onChange={(e) => setName(e.target.value)} /></label>
    <label>Telefono<input type="tel" style={input} value={phone} disabled={busy} onChange={(e) => setPhone(e.target.value)} /></label>
    <label>Coperti<input type="number" min="1" step="1" style={input} value={people} disabled={busy} onChange={(e) => setPeople(e.target.value)} /></label>
    <label>Orario<input type="time" style={input} value={time} disabled={busy} onChange={(e) => setTime(e.target.value)} /></label>
    <label>Note<textarea style={input} value={notes} disabled={busy} onChange={(e) => setNotes(e.target.value)} /></label>
    {warning && <label style={{ display: 'block' }}><input type="checkbox" checked={ack === warning.key} onChange={(e) => setAck(e.target.checked ? warning.key : null)} /> {warning.text} Ho verificato la data.</label>}
    {closed && <label style={{ display: 'block' }}><input type="checkbox" disabled={!master} checked={force} onChange={(e) => setForce(e.target.checked)} /> Turno chiuso: confermo l'inserimento per un evento privato (solo Master).</label>}
    {error && <p role="alert" style={{ color: '#a11' }}>{error}</p>}
    <button type="submit" style={{ ...button, background: '#111', color: '#fff' }} disabled={busy}>{busy ? 'Salvo…' : 'Salva prenotazione'}</button>
    <button type="button" style={button} disabled={busy} onClick={onClose}>Annulla</button>
  </form>;
}
const selectedTableNames = (ids: string[], tables: RTable[]) => ids.map((id) => tables.find((t) => t.id === id)?.name ?? '?').join('+') || 'da assegnare';