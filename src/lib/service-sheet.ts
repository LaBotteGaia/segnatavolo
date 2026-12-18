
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

/** Fascia libera minima (minuti) che merita uno spazio etichettato per scrivere a penna. */
export const MIN_WRITABLE_GAP = 30;
