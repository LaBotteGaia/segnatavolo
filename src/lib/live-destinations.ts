import type { Room, RTable } from './data';
import { liveTableState, nextBookingOn, type LiveRes } from './live-floor';
import type { RotationCfg } from './rotation';
export function outdoorZone(table: RTable, rooms: Room[]) {
  const room = rooms.find((r) => r.id === table.room_id);
  return !!room?.is_outdoor || room?.environment === 'esterno';
}
/** Ordine preferenziale, non un filtro: le altre zone e i tavoli assegnati restano selezionabili. */
export function liveDestinations(tables: RTable[], rooms: Room[], source: RTable | undefined, from: LiveRes, rows: LiveRes[], minutes: number, cfg: RotationCfg) {
  return tables.filter((t) => !from.table_ids.includes(t.id)).map((table) => {
    const state = liveTableState(table.id, rows, minutes, cfg);
    const occupant = state.kind !== 'free' ? state.res : nextBookingOn([table.id], rows.filter((r) => r.id !== from.id), minutes);
    return { table, occupant, free: state.kind === 'free', sameZone: !!source && outdoorZone(source, rooms) === outdoorZone(table, rooms) };
  }).sort((a,b) => Number(b.sameZone && b.free) - Number(a.sameZone && a.free) || Number(b.sameZone) - Number(a.sameZone));
}
