import { compareTables, rangesOf, useRooms, useTables, type Reservation, type Shift } from "./data";
import { useSettings } from "./membership";
import { isRoomClosedFor, shiftAvailability } from "./rotation";

/** Dati condivisi tra pannello e stampa: tavoli delle sale aperte nel turno, disponibilità e scala della timeline. */
export function useShiftAvailability(date: string, shift: Shift, rows: Reservation[]) {
  const settings = useSettings();
  const { data: rooms = [] } = useRooms();
  const { data: allTables = [] } = useTables();
  const ranges = rangesOf(settings);
  const cfg = { duration: settings.duration, buffer: settings.buffer };
  const openRooms = rooms.filter((r) => !isRoomClosedFor(r, date, shift));
  const tables = allTables.filter((t) => openRooms.some((r) => r.id === t.room_id))
    .sort(compareTables(rooms));
  const av = shiftAvailability(tables, rows, shift, ranges, cfg);
  const busyIds = new Set(rows.filter((r) => !r.no_show).flatMap((r) => r.table_ids));
  const seats = tables.reduce((a, t) => a + t.seats, 0);
  const booked = rows.filter((r) => !r.no_show || r.arrived).reduce((a, r) => a + r.people, 0);
  return { rooms, openRooms, tables, av, ranges, cfg, busyIds, seats, booked };
}

