import { useMemo, useState, type CSSProperties } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { findCustomerByPhone, normPhone, NO_EXTRAS, rangesOf, validateReservation, isShiftClosed, useCustomers, useRooms, useReservations, compareTables, canJoin, wallsOf, type Reservation, type RTable, type Shift } from '@/lib/data';
import { matchesSearch, phonesOf } from '@/lib/customers';
import { useMembership, useSettings } from '@/lib/membership';
import { useServiceClock } from '@/lib/extras';
import { reservationDateWarning } from '@/lib/date-warning';
import { clash } from '@/lib/gantt-scheduler';
import { isRoomClosedFor } from '@/lib/rotation';
import { walkinFit } from '@/lib/live-floor';

const input: CSSProperties = { display: 'block', width: '100%', boxSizing: 'border-box', padding: 10, margin: '4px 0 10px', border: '2px solid #111', borderRadius: 4, background: '#fff', color: '#111', fontSize: 18 };
const button: CSSProperties = { padding: '12px 16px', margin: '8px 8px 0 0', fontSize: 18, border: '2px solid #111', background: '#fff', color: '#111', borderRadius: 6 };

/** Pannello in linea con controlli nativi e nessuna animazione, anche sui terminali datati. */
export function LiteBookingForm({ date: initialDate, shift: initialShift, time: initialTime, tableId, reservation, rows: initialRows, tables, restaurantId, onClose, onSaved }: {
  date: string; shift: Shift; time: string; tableId?: string; reservation?: Reservation;
  rows: Reservation[]; tables: RTable[]; restaurantId: string | null;
  onClose: () => void; onSaved: () => void | Promise<unknown>;
}) {
  const settings = useSettings();
  const now = useServiceClock();
  const { data: customers = [], isLoading: customersLoading, isError: customersError } = useCustomers();
  const { data: rooms = [] } = useRooms();
  const master = useMembership().data?.role === 'master';
  const [date, setDate] = useState(initialDate);
  const [shift, setShift] = useState(initialShift);
  const serviceRows = useReservations(date);
  const sameService = date === initialDate && shift === initialShift;
  const rows = sameService ? initialRows : (serviceRows.data ?? []).filter((r) => r.shift === shift);
  const [name, setName] = useState(reservation?.name ?? '');
  const [phone, setPhone] = useState(reservation?.phone ?? '');
  const [search, setSearch] = useState('');
  const suggestions = useMemo(() => search.trim().length < 2 ? [] : customers.filter((c) => matchesSearch(c, search)).slice(0, 5), [customers, search]);
  const [people, setPeople] = useState(String(reservation?.people ?? 2));
  const [time, setTime] = useState((reservation?.time ?? initialTime).slice(0, 5));
  const [notes, setNotes] = useState(reservation?.notes ?? '');
  const [ids, setIds] = useState(reservation?.table_ids ?? (tableId ? [tableId] : []));
  const [tablesOpen, setTablesOpen] = useState(false);
  const [roomFilter, setRoomFilter] = useState<string | null>(null);
  const [showOccupied, setShowOccupied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ack, setAck] = useState<string | null>(null);
  const [force, setForce] = useState(false);
  const warning = reservationDateWarning(date, shift, time, rangesOf(settings), now);
  const closed = isShiftClosed(date, shift, settings);
  const selected = tables.filter((t) => ids.includes(t.id));
  const candidate = { ...reservation, id: reservation?.id ?? 'new', name: name.trim(), people: Number(people), time, table_ids: ids };
  const conflictOn = (id: string) => rows.find((r) => r.id !== candidate.id && !r.no_show && r.table_ids.includes(id) && clash(candidate, r, settings));
  const overlap = rows.find((r) => r.id !== candidate.id && !r.no_show && r.table_ids.some((id) => ids.includes(id)) && clash(candidate, r, settings));
  const comfort = selected.reduce((n, t) => n + (t.coperti_comodi ?? t.seats), 0);
  const max = selected.reduce((n, t) => n + Math.max(t.coperti_max ?? t.seats, t.seats), 0);
  const tooSmall = selected.length === 1 ? walkinFit(selected[0]!, Number(people)) === 'too_small' : selected.length > 1 && Number(people) > max;
  const availableShifts = (['colazione', 'pranzo', 'sera'] as Shift[]).filter((s) => settings.shifts[s].enabled || s === shift);
  const changeTime = (value: string) => {
    setTime(value); setError(''); setAck(null); setForce(false);
    // Se un solo servizio include l'orario, lo selezioniamo; in caso ambiguo decide l'operatore.
    const matches = availableShifts.filter((s) => value >= settings.shifts[s].from && value <= settings.shifts[s].to);
    if (matches.length === 1) setShift(matches[0]!);
  };
  const save = async () => {
    if (!restaurantId || busy) return;
    const errors = validateReservation({ name, people, date, time, shift }, rangesOf(settings));
    if (Object.keys(errors).length) { setError(Object.values(errors).join(' · ')); return; }
    if (!sameService && (serviceRows.isLoading || serviceRows.isError)) { setError('Disponibilità non verificata. Riprova il caricamento prima di salvare.'); return; }
    if (warning && ack !== warning.key) { setError('Conferma di aver verificato la data.'); return; }
    if (closed && !(master && force)) { setError('Turno chiuso: serve la conferma del Master.'); return; }
    if (selected.length !== ids.length || selected.some((t) => isRoomClosedFor(rooms.find((r) => r.id === t.room_id), date, shift))) { setError('Uno dei tavoli scelti non è disponibile: verifica le sale aperte.'); return; }
    if (tooSmall) { setError('Troppi coperti per i tavoli assegnati.'); return; }
    if (overlap) { setError('Il tavolo si sovrappone a ' + overlap.name + ' delle ' + overlap.time); return; }
    const changesTables = reservation && (ids.length !== reservation.table_ids.length || ids.some((id) => !reservation.table_ids.includes(id)));
    if (reservation?.tavolo_bloccato && changesTables) {
      if (settings.ganttLockPolicy !== 'confirm_override') { setError('Prenotazione bloccata: sblocca il lucchetto prima di cambiare tavoli.'); return; }
      if (!window.confirm('Questa prenotazione ha il lucchetto. Vuoi cambiare comunque i tavoli?') || !window.confirm('Confermi di ignorare il lucchetto per questo spostamento?')) return;
    }
    if (selected.some((a, i) => selected.slice(i + 1).some((b) => !canJoin(a, b, (rid) => wallsOf(rooms.find((r) => r.id === rid))))) && !window.confirm('I tavoli scelti non sono normalmente abbinabili. Confermi di forzare questa unione manuale?')) return;
    if (selected.length && Number(people) > comfort && !window.confirm('La comitiva starà stretta. Confermare i posti scomodi?')) return;
    if (customersLoading || customersError) { setError('Anagrafica non disponibile: riprova prima di salvare.'); return; }
    setBusy(true); setError('');
    try {
      const normalized = normPhone(phone);
      const match = normalized ? findCustomerByPhone(customers, normalized) ?? customers.find((c) => phonesOf(c).includes(normalized)) : undefined;
      let customerId = match?.id ?? (reservation && normPhone(reservation.phone) === normalized ? reservation.customer_id : null);
      if (!customerId) {
        const result = await supabase.from('customers').insert({ restaurant_id: restaurantId, name: name.trim(), phone: normalized || null }).select('id').single();
        if (result.error) throw result.error;
        customerId = result.data.id;
      }
      const values = { name: name.trim(), phone: normalized || null, people: Number(people), date, shift, table_ids: ids, customer_id: customerId, notes: notes.trim(), time, outside: selected.some((t) => rooms.find((room) => room.id === t.room_id)?.environment === 'esterno'), ha_posti_scomodi: ids.length > 0 && Number(people) > comfort };
      const result = reservation
        ? await supabase.from('reservations').update(values).eq('id', reservation.id).eq('restaurant_id', restaurantId)
        : await supabase.from('reservations').insert({ ...values, restaurant_id: restaurantId, ...NO_EXTRAS, is_new: !match, arrived: false });
      if (result.error) throw result.error;
      await onSaved(); onClose();
    } catch { setError('Salvataggio non riuscito. La prenotazione non è stata salvata: riprova.'); }
    finally { setBusy(false); }
  };
  const grouped = [...rooms.map((r) => ({ id: r.id, name: r.name })), ...Array.from(new Set(tables.filter((t) => !rooms.some((r) => r.id === t.room_id)).map((t) => t.room_id))).map((id) => ({ id, name: 'Sala' }))];
  const openGroups = grouped.filter((room) => tables.some((t) => t.room_id === room.id) && !isRoomClosedFor(rooms.find((r) => r.id === room.id), date, shift));
  const activeRoom = openGroups.some((r) => r.id === roomFilter) ? roomFilter : openGroups[0]?.id;
  const visibleTables = tables.filter((t) => ids.includes(t.id) || (t.room_id === activeRoom && !isRoomClosedFor(rooms.find((r) => r.id === t.room_id), date, shift) && (showOccupied || !conflictOn(t.id)))).sort(compareTables(rooms));
  const half: CSSProperties = { display: 'inline-block', verticalAlign: 'top', width: '50%', boxSizing: 'border-box', paddingRight: 6 };
  return <form aria-label={reservation ? 'Modifica prenotazione leggera' : 'Nuova prenotazione leggera'} style={{ border: '3px solid #111', padding: 12, marginBottom: 12, background: '#fff' }} onSubmit={(e) => { e.preventDefault(); void save(); }}>
    <strong style={{ display: 'block', marginBottom: 10 }}>{reservation ? 'Modifica prenotazione' : 'Nuova prenotazione'} · {date.split('-').reverse().join('/')} · Tavolo {selectedTableNames(ids, tables)}</strong>
    <div><label style={half}>Data<input type="date" style={input} value={date} disabled={busy} onChange={(e) => { setDate(e.target.value); setAck(null); setForce(false); setError(''); }} /></label>
    <label style={half}>Turno<select style={input} value={shift} disabled={busy} onChange={(e) => { setShift(e.target.value as Shift); setAck(null); setForce(false); setError(''); }}>{availableShifts.map((s) => <option key={s} value={s}>{s === 'sera' ? 'Cena' : s === 'pranzo' ? 'Pranzo' : 'Colazione'}</option>)}</select></label></div>
    <div><label style={half}>Orario<input type="time" style={input} value={time} disabled={busy} onChange={(e) => changeTime(e.target.value)} /></label>
    <label style={half}>Coperti<input type="number" min="1" step="1" style={input} value={people} disabled={busy} onChange={(e) => setPeople(e.target.value)} /></label></div>
    <label>Nome cliente<input autoComplete="off" style={input} value={name} disabled={busy} onChange={(e) => { setName(e.target.value); setSearch(e.target.value); }} /></label>
    <label>Telefono<input type="tel" autoComplete="off" style={input} value={phone} disabled={busy} onChange={(e) => { setPhone(e.target.value); setSearch(e.target.value); }} /></label>
    {suggestions.length > 0 && <div aria-label="Clienti in anagrafica"><strong>Clienti in anagrafica</strong>{suggestions.map((c) => <button type="button" key={c.id} style={{ ...button, display: 'block', width: '100%', textAlign: 'left' }} disabled={busy} onClick={() => { setName(c.name); setPhone(c.phone ?? c.extra_phones?.[0] ?? ''); setSearch(''); }}>{c.name} · {c.phone ?? c.extra_phones?.[0] ?? 'Senza telefono'}</button>)}</div>}
    <label>Note<textarea rows={1} style={input} value={notes} disabled={busy} onChange={(e) => setNotes(e.target.value)} /></label>
    <fieldset style={{ margin: '10px 0', border: '2px solid #111' }} disabled={busy}>
      <legend>Tavoli — scegli uno o più</legend>
      <button type="button" style={button} aria-pressed={ids.length === 0} onClick={() => setIds([])}>Da assegnare</button>
      <button type="button" style={button} aria-expanded={tablesOpen} aria-controls="lite-table-picker" onClick={() => setTablesOpen((open) => !open)}>{tablesOpen ? 'Chiudi tavoli' : 'Scegli tavoli'}</button>
      {!sameService && serviceRows.isLoading && <p>Caricamento disponibilità…</p>}
      {!sameService && serviceRows.isError && <p role="alert">Disponibilità non disponibile. <button type="button" style={button} onClick={() => void serviceRows.refetch()}>Riprova disponibilità</button></p>}
      {tablesOpen && <div id="lite-table-picker">
        <label>Sala<select style={input} value={activeRoom ?? ''} onChange={(e) => setRoomFilter(e.target.value)}>{openGroups.length === 0 && <option value="">Nessuna sala aperta</option>}{openGroups.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
        <label style={{ display: 'block', marginBottom: 8 }}><input type="checkbox" checked={showOccupied} onChange={(e) => setShowOccupied(e.target.checked)} /> Mostra anche occupati</label>
        {visibleTables.length === 0 && <p>Nessun tavolo libero in questa sala all’orario scelto.</p>}
        {visibleTables.map((t) => {
        const selected = ids.includes(t.id), conflict = conflictOn(t.id), closedRoom = isRoomClosedFor(rooms.find((r) => r.id === t.room_id), date, shift);
        return <button type="button" key={t.id} aria-pressed={selected} disabled={!selected && (closedRoom || !!conflict || (!sameService && (serviceRows.isLoading || serviceRows.isError)))} style={{ ...button, padding: '8px 10px', margin: '0 6px 6px 0', fontSize: 16, minHeight: 44, background: selected ? '#111' : '#fff', color: selected ? '#fff' : '#111', borderColor: conflict || closedRoom ? '#a11' : '#111' }} onClick={() => setIds((prev) => prev.includes(t.id) ? prev.filter((id) => id !== t.id) : [...prev, t.id])}>T. {t.name} ({t.coperti_comodi ?? t.seats}-{Math.max(t.coperti_max ?? t.seats, t.seats)}p){closedRoom ? ' · Sala chiusa' : conflict ? ' · Occupato ' + conflict.time.slice(0, 5) : ''}</button>;
      })}</div>}
      {ids.length > 0 && <p>Selezionati: {selectedTableNames(ids, tables)} · {comfort} posti comodi / {max} massimi</p>}
      {tooSmall && <p style={{ color: '#a11' }}>Troppi coperti per i tavoli assegnati.</p>}
      {overlap && <p style={{ color: '#a11' }}>Sovrapposizione con {overlap.name} delle {overlap.time.slice(0, 5)}.</p>}
    </fieldset>
    {warning && <label style={{ display: 'block' }}><input type="checkbox" checked={ack === warning.key} onChange={(e) => setAck(e.target.checked ? warning.key : null)} /> {warning.text} Ho verificato la data.</label>}
    {closed && <label style={{ display: 'block' }}><input type="checkbox" disabled={!master} checked={force} onChange={(e) => setForce(e.target.checked)} /> Turno chiuso: confermo l'inserimento per un evento privato (solo Master).</label>}
    {error && <p role="alert" style={{ color: '#a11' }}>{error}</p>}
    <button type="submit" style={{ ...button, background: '#111', color: '#fff' }} disabled={busy || (!sameService && serviceRows.isLoading)}>{busy ? 'Salvo…' : 'Salva prenotazione'}</button>
    <button type="button" style={button} disabled={busy} onClick={onClose}>Annulla</button>
  </form>;
}
const selectedTableNames = (ids: string[], tables: RTable[]) => ids.map((id) => tables.find((t) => t.id === id)?.name ?? '?').join('+') || 'da assegnare';
