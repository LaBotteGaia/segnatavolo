import { compareTables, type Reservation } from "./data";
import { fmt, interval, type RotationCfg } from "./rotation";

/** Elenco unico del servizio; a parità di ora conserva la sequenza di inserimento. */
export function chronologicalServiceRows<T extends { time: string | null; created_at?: string | null }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99")
    || (a.created_at ?? "").localeCompare(b.created_at ?? ""));
}
export type ThermalRow = { time: string | null; name: string; people: number; table: string; notes?: string | null; phone?: string | null };

const pad = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s + " ".repeat(n - s.length));
const wrap = (text: string, width: number, indent = ""): string[] => {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    let line = indent;
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const w = word.length > width - indent.length ? word.slice(0, width - indent.length) : word;
      if (line.length > indent.length && line.length + 1 + w.length > width) { out.push(line); line = indent; }
      line += (line.length > indent.length ? " " : "") + w;
    }
    if (line.length > indent.length) out.push(line);
  }
  return out;
};

/** Scontrino testuale a larghezza fissa (42 colonne = rotolo 80 mm, 32 = 58 mm). */
export function thermalTextLines(head: { title: string; subtitle: string; totals: string; note?: string | null }, rows: readonly ThermalRow[], width = 42): string[] {
  const rule = "=".repeat(width), thin = "-".repeat(width);
  const tw = Math.max(6, Math.min(10, Math.floor(width / 5)));
  const nameW = width - 6 - tw - 1 - 4;
  const lines = [rule, ...wrap(head.title, width), ...wrap(head.subtitle, width), ...wrap(head.totals, width)];
  if (head.note) lines.push(thin, ...wrap(`Note: ${head.note}`, width));
  lines.push(rule, pad("ORA", 6) + pad("TAV", tw) + " " + pad("CLIENTE", nameW) + "PAX".padStart(4), thin);
  for (const r of rows) {
    lines.push(pad(r.time || "--:--", 6) + pad(r.table, tw) + " " + pad(r.name, nameW) + String(r.people).padStart(4));
    if (r.phone) lines.push(...wrap(`Tel: ${r.phone}`, width, "      "));
    if (r.notes) lines.push(...wrap(`! ${r.notes}`, width, "      "));
    lines.push("");
  }
  if (!rows.length) lines.push("Nessuna prenotazione", "");
  lines.push(rule);
  return lines;
}

// --- Situazione Tavoli: stampa per sala → tavolo con fasce libere da compilare a penna ---

/** Fascia libera minima (minuti) che merita una riga bianca per scrivere a penna. */
export const MIN_WRITABLE_GAP = 30;
type SituationRow = Pick<Reservation, "id" | "name" | "people" | "time" | "table_ids"> & { no_show?: boolean; duration_min?: number | null; buffer_min?: number | null };
/** `blank` = riga bianca (solo l'orario limite, mai la scritta "Libero"); `booking` = prenotazione stampata. */
export type SituationLine<R> = { kind: "blank"; label: string } | { kind: "booking"; r: R; from: string; to: string };

/**
 * Righe di ogni tavolo, raggruppate per sala e ordinate per numero di tavolo.
 * `open` = inizio turno, `lastArrival` = ultimo arrivo accettato (minuti dalla mezzanotte).
 * I no-show non occupano il tavolo; un tavolo senza prenotazioni ha una sola riga bianca senza testo.
 */
export function tableSituation<T extends { id: string; name: string; room_id: string }, R extends SituationRow>(
  tables: readonly T[], rooms: readonly { id: string; name: string }[], rows: readonly R[], open: number, lastArrival: number, cfg: RotationCfg,
): { room: { id: string; name: string }; tables: { table: T; lines: SituationLine<R>[] }[] }[] {
  const sorted = [...tables].sort(compareTables([...rooms]));
  return rooms.map((room) => ({
    room,
    tables: sorted.filter((t) => t.room_id === room.id).map((table) => {
      const its = rows.filter((r) => !r.no_show && r.table_ids.includes(table.id)).map((r) => ({ r, i: interval(r, cfg) }));
      const timed = its.filter((x) => !isNaN(x.i.start)).sort((a, b) => a.i.start - b.i.start);
      const untimed = its.filter((x) => isNaN(x.i.start));
      const lines: SituationLine<R>[] = untimed.map(({ r }) => ({ kind: "booking" as const, r, from: "—", to: "" }));
      if (!its.length) return { table, lines: [{ kind: "blank" as const, label: "" }] };
      // Senza orario non si può dire quando il tavolo è libero: nessuna riga bianca.
      let cursor = untimed.length ? Infinity : open;
      timed.forEach(({ r, i }, n) => {
        const until = i.start - cfg.buffer;
        if (until - cursor >= MIN_WRITABLE_GAP) lines.push({ kind: "blank", label: n === 0 ? `fino ${fmt(until)}` : `${fmt(cursor)}–${fmt(until)}` });
        lines.push({ kind: "booking", r, from: fmt(i.start), to: i.end >= 24 * 60 ? "fine" : fmt(i.end) });
        cursor = Math.max(cursor, i.free);
      });
      if (cursor <= lastArrival) lines.push({ kind: "blank", label: `dalle ${fmt(cursor)}` });
      return { table, lines };
    }),
  })).filter((g) => g.tables.length > 0);
}
