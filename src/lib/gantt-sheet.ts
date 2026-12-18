/** Foglio di Sala Gantt: logica pura della stampa per sala → tavolo su linea del tempo. */
import { fmt, interval, type RotationCfg } from "./rotation";
import { chronologicalServiceRows, MIN_WRITABLE_GAP } from "./service-sheet";

export type GanttRes = {
  id: string; name: string; people: number; time: string; table_ids: string[];
  no_show?: boolean | null; notes?: string | null; duration_min?: number | null; buffer_min?: number | null; created_at?: string | null;
};
type GTable = { id: string; name: string; room_id: string; seats: number };
type GRoom = { id: string; name: string };
/** Un solo blocco per prenotazione: `span` = righe consecutive coperte dall'unione. */
export type GanttBlock<R> = { r: R; start: number; end: number; free: number; span: number };
/** Tavolo secondario di un'unione non adiacente al blocco: solo il rimando. */
export type GanttRef<R> = { r: R; start: number; end: number; to: string };
/** Finestra libera da compilare a penna; l'etichetta riporta solo orari o minuti. */
export type GanttGap = { from: number; to: number; label: string };
export type GanttRow<T, R> =
  | { kind: "table"; table: T; blocks: GanttBlock<R>[]; refs: GanttRef<R>[]; gaps: GanttGap[] }
  | { kind: "free"; tables: T[]; label: string };

/** "21, 22, 23, A, B" → "21–23, A–B": accorpa numeri e lettere singole consecutivi. */
export function compactNames(names: readonly string[]): string {
  const code = (n: string) => (/^\d+$/.test(n) ? Number(n) : /^[A-Za-z]$/.test(n) ? 1e6 + n.toUpperCase().charCodeAt(0) : NaN);
  const out: string[] = [];
  let first = "", last = "", prev = NaN;
  const flush = () => { if (first) out.push(first === last ? first : `${first}–${last}`); };
  for (const n of names) {
    const c = code(n);
    if (first && !isNaN(c) && c === prev + 1) last = n;
    else { flush(); first = last = n; }
    prev = c;
  }
  flush();
  return out.join(", ");
}

/**
 * Righe del Gantt raggruppate per sala (tavoli già ordinati dal chiamante).
 * I no-show non occupano; `compactFree` riunisce in una riga i tavoli della sala liberi tutto il turno (da due in su).
 */
export function ganttSheet<T extends GTable, R extends GanttRes>(
  tables: readonly T[], rooms: readonly GRoom[], rows: readonly R[],
  axis: { start: number; end: number; lastArrival: number }, cfg: RotationCfg, compactFree: boolean,
): { room: GRoom; rows: GanttRow<T, R>[] }[] {
  const live = rows.filter((r) => !r.no_show);
  const order = new Map(tables.map((t, n) => [t.id, n]));
  const nameOf = new Map(tables.map((t) => [t.id, t.name]));
  return rooms.map((room) => {
    const list = tables.filter((t) => t.room_id === room.id);
    const busy = (t: T) => live.some((r) => r.table_ids.includes(t.id));
    const freeOnes = list.filter((t) => !busy(t));
    const compact = compactFree && freeOnes.length >= 2;
    const shown = compact ? list.filter(busy) : list;
    const covered = new Set<string>();
    const out: GanttRow<T, R>[] = shown.map((table, k) => {
      const mine = live.filter((r) => r.table_ids.includes(table.id)).map((r) => ({ r, i: interval(r, cfg) }));
      const timed = mine.filter((x) => !isNaN(x.i.start)).sort((a, b) => a.i.start - b.i.start);
      const blocks: GanttBlock<R>[] = [], refs: GanttRef<R>[] = [], gaps: GanttGap[] = [];
      for (const { r, i } of timed) {
        if (i.start >= axis.end || i.end <= axis.start) continue;
        const start = Math.max(i.start, axis.start), end = Math.min(i.end, axis.end);
        if (covered.has(`${r.id}:${table.id}`)) continue;
        const known = r.table_ids.filter((id) => order.has(id)).sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
        if (known[0] === table.id) {
          let span = 1;
          for (let n = k + 1; n < shown.length && r.table_ids.includes(shown[n]?.id ?? ""); n++) { covered.add(`${r.id}:${shown[n]?.id}`); span++; }
          blocks.push({ r, start, end, free: Math.min(i.free, axis.end), span });
        } else refs.push({ r, start, end, to: nameOf.get(known[0] ?? "") ?? "?" });
      }
      // Senza orario non si può dire quando il tavolo è libero: nessuna etichetta.
      if (timed.length && timed.length === mine.length) {
        let cursor = axis.start;
        timed.forEach(({ i }, n) => {
          const until = i.start - cfg.buffer;
          if (until - cursor >= MIN_WRITABLE_GAP) gaps.push({ from: cursor, to: until, label: n === 0 ? `fino ${fmt(until)}` : `${until - cursor} min` });
          cursor = Math.max(cursor, i.free);
        });
        if (cursor <= axis.lastArrival && cursor < axis.end) gaps.push({ from: cursor, to: axis.end, label: `dalle ${fmt(cursor)}` });
      }
      return { kind: "table", table, blocks, refs, gaps };
    });
    if (compact) out.push({ kind: "free", tables: freeOnes, label: compactNames(freeOnes.map((t) => t.name)) });
    return { room, rows: out };
  }).filter((g) => g.rows.length > 0);
}

/** Coperti seduti e tavoli occupati a ogni mezz'ora; una comitiva su più tavoli conta i coperti una volta sola. */
export function slotLoad(rows: readonly GanttRes[], tableIds: ReadonlySet<string>, cfg: RotationCfg, start: number, end: number, step = 30) {
  const its = rows.filter((r) => !r.no_show).map((r) => ({ r, i: interval(r, cfg), ids: r.table_ids.filter((id) => tableIds.has(id)) })).filter((x) => x.ids.length && !isNaN(x.i.start));
  const out: { t: number; covers: number; tables: number }[] = [];
  for (let t = start; t < end; t += step) {
    const on = its.filter((x) => x.i.start <= t && t < x.i.end);
    out.push({ t, covers: on.reduce((s, x) => s + x.r.people, 0), tables: new Set(on.flatMap((x) => x.ids)).size });
  }
  return out;
}

/** Indicazione per una prenotazione da assegnare: tavoli singoli liberi in quella finestra, oppure solo unendo. */
export function fitHint(r: GanttRes, tables: readonly GTable[], rows: readonly GanttRes[], cfg: RotationCfg): string {
  const me = interval(r, cfg);
  if (isNaN(me.start)) return "";
  const free = tables.filter((t) => rows.every((o) => o.no_show || o.id === r.id || !o.table_ids.includes(t.id) || (() => {
    const i = interval(o, cfg);
    return !isNaN(i.start) && Math.max(me.start, i.start) >= Math.min(me.free, i.free);
  })()));
  const fit = free.filter((t) => t.seats >= r.people).sort((a, b) => a.seats - b.seats);
  if (fit.length) return `liberi: ${fit.slice(0, 3).map((t) => t.name).join(", ")}`;
  return free.reduce((s, t) => s + t.seats, 0) >= r.people ? "solo unendo tavoli" : "nessun tavolo libero";
}

/** Numerazione delle note per la legenda a piè di pagina, in ordine di orario. */
export function noteNumbers<R extends GanttRes>(rows: readonly R[]): { n: number; r: R }[] {
  return chronologicalServiceRows(rows.filter((r) => !r.no_show && !!r.notes?.trim())).map((r, n) => ({ n: n + 1, r }));
}

/** Altezza riga (mm) che fa stare il foglio su un A4 orizzontale; `fits` falso se nemmeno al minimo basta. */
export function ganttRowHeight(p: { tableRows: number; freeRows: number; rooms: number; hasPending: boolean; legendChars: number }) {
  const PAGE = 198, MIN = 4.5, MAX = 9;
  const fixed = 12 + 10 + p.rooms * 5 + (p.hasPending ? 6 : 0) + (p.legendChars ? Math.ceil(p.legendChars / 170) * 3.8 + 2 : 0) + 4;
  const units = p.tableRows + p.freeRows * 1.6;
  const raw = units ? (PAGE - fixed) / units : MAX;
  return { height: Math.round(Math.min(MAX, Math.max(MIN, raw)) * 10) / 10, fits: raw >= MIN };
}
