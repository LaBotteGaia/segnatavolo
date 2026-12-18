import { useState, type CSSProperties } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import { it } from "date-fns/locale";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RestaurantGate } from "@/components/RestaurantGate";
import { shiftName, useReservations, type Shift } from "@/lib/data";
import { chronologicalServiceRows } from "@/lib/service-sheet";
import { fitHint, ganttRowHeight, ganttSheet, noteNumbers, slotLoad } from "@/lib/gantt-sheet";
import { useMembership } from "@/lib/membership";
import { APP_NAME } from "@/lib/extras";
import { fmt, toMin } from "@/lib/rotation";
import { useShiftAvailability } from "@/components/agenda/AvailabilityPanel";

const DESCRIPTION = "Foglio di Sala Gantt stampabile su un A4 orizzontale, per sala e tavolo, con gli spazi liberi da compilare a penna.";
export const Route = createFileRoute("/_authenticated/situazione")({
  validateSearch: (s: Record<string, unknown>): { d: string; s: Shift } => ({
    d: typeof s["d"] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s["d"]) ? s["d"] : format(new Date(), "yyyy-MM-dd"),
    s: s["s"] === "colazione" || s["s"] === "sera" ? s["s"] : "pranzo",
  }),
  head: () => ({
    meta: [
      { title: `Foglio di Sala Gantt — ${APP_NAME}` },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: `Foglio di Sala Gantt — ${APP_NAME}` },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <RestaurantGate><Situazione /></RestaurantGate>,
});

/** Stili del foglio: bianco e nero ad alto contrasto, misure in mm per corrispondere alla carta. */
const SHEET_CSS = `
@page { size: A4 landscape; margin: 6mm; }
@media print { html, body { background: #fff !important; } .gs-sheet { width: auto !important; padding: 0 !important; box-shadow: none !important; } }
.gs-sheet { width: 285mm; padding: 4mm; background: #fff; color: #000; font-family: Arial, Helvetica, sans-serif; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
.gs-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 4mm; border-bottom: 0.6mm solid #000; padding-bottom: 1mm; font-size: 10pt; line-height: 1.2; }
.gs-head h1 { font-size: 14pt; font-weight: 700; }
.gs-pending { margin-top: 1mm; border: 0.5mm solid #000; padding: 0.6mm 1.5mm; font-size: 10pt; line-height: 1.25; }
.gs-pending small { font-size: 8pt; border: 0.2mm solid #9ca3af; padding: 0 1mm; white-space: nowrap; }
.gs-grid { display: grid; grid-template-columns: 19mm minmax(0, 1fr); }
.gs-axis { height: 9mm; margin-top: 1mm; border-bottom: 0.5mm solid #000; }
.gs-track { position: relative; }
.gs-tick { position: absolute; top: 0; padding-left: 0.6mm; white-space: nowrap; line-height: 1.15; color: #111827; }
.gs-tick b { display: block; font-size: 10pt; } .gs-tick span { display: block; font-size: 7.5pt; }
.gs-room { margin-top: 1mm; }
.gs-room h2 { break-after: avoid; height: 4mm; font-size: 9.5pt; font-weight: 700; line-height: 4mm; letter-spacing: 0.05em; text-transform: uppercase; border-bottom: 0.5mm solid #000; }
.gs-rows { position: relative; }
.gs-lines { position: absolute; top: 0; bottom: 0; left: 19mm; right: 0; pointer-events: none; }
.gs-line { position: absolute; top: 0; bottom: 0; border-left: 0.15mm solid #d1d5db; }
.gs-line.hour { border-left: 0.35mm solid #6b7280; }
.gs-row { height: var(--gs-h); break-inside: avoid; border-bottom: 0.2mm solid #9ca3af; }
.gs-row.free { height: calc(var(--gs-h) * 1.6); }
.gs-name { display: flex; align-items: center; gap: 1mm; overflow: hidden; border-right: 0.5mm solid #000; padding-right: 1mm; line-height: 1; white-space: nowrap; }
.gs-name b { font-size: var(--gs-name); } .gs-name span { font-size: 8pt; }
.gs-name.multi { white-space: normal; font-size: 8pt; font-weight: 700; line-height: 1.05; overflow-wrap: anywhere; }
.gs-block { position: absolute; top: 0; z-index: 2; display: flex; align-items: center; gap: 1mm; overflow: hidden; box-sizing: border-box; border: 0.5mm solid #000; background: #f3f4f6; padding: 0 1mm; font-size: var(--gs-fs); line-height: 1.1; white-space: nowrap; }
.gs-block i { flex: none; width: 3mm; height: 3mm; border: 0.3mm solid #000; background: #fff; }
.gs-block b { overflow: hidden; text-overflow: ellipsis; }
.gs-block.tall { flex-wrap: wrap; align-content: center; white-space: normal; }
.gs-ref { position: absolute; top: 15%; height: 70%; z-index: 1; overflow: hidden; box-sizing: border-box; border: 0.2mm dashed #000; background: #fff; padding: 0 1mm; font-size: 7.5pt; line-height: 1; white-space: nowrap; display: flex; align-items: center; }
.gs-buffer { position: absolute; top: 0; bottom: 0; z-index: 1; border-right: 0.2mm solid #e5e7eb; background: repeating-linear-gradient(135deg, #e5e7eb 0, #e5e7eb 0.3mm, transparent 0.3mm, transparent 1.4mm); }
.gs-gap { position: absolute; top: 0.3mm; z-index: 1; padding-left: 0.8mm; font-size: 7pt; line-height: 1; color: #374151; white-space: nowrap; }
.gs-legend { margin-top: 1.5mm; border-top: 0.3mm solid #000; padding-top: 0.8mm; font-size: 8.5pt; line-height: 1.25; }
`;

const HALF_HOURS = Array.from({ length: 37 }, (_, n) => 6 * 60 + n * 30);
const clock = (m: number) => (m === 24 * 60 ? "24:00" : fmt(m));

function Situazione() {
  const { d, s } = Route.useSearch();
  const { data: m } = useMembership();
  const { data: res = [] } = useReservations(d);
  const rows = res.filter((r) => r.shift === s);
  const { rooms, openRooms, tables, ranges, cfg } = useShiftAvailability(d, s, rows);
  const [hidden, setHidden] = useState<string[]>([]);
  const [compact, setCompact] = useState(true);
  const [showBuffer, setShowBuffer] = useState(true);
  const [step, setStep] = useState<15 | 30>(30);
  const [fromPick, setFromPick] = useState<number | null>(null);
  const [toPick, setToPick] = useState<number | null>(null);

  const open = toMin(ranges[s].from), lastArrival = toMin(ranges[s].to);
  const defStart = Math.floor(open / 30) * 30, defEnd = Math.min(24 * 60, Math.ceil((lastArrival + cfg.duration) / 30) * 30);
  const start = fromPick ?? defStart;
  const end = toPick !== null && toPick >= start + 60 ? toPick : Math.max(defEnd, start + 60);
  const span = end - start;
  const pct = (min: number) => `${((Math.min(Math.max(min, start), end) - start) / span) * 100}%`;
  const width = (a: number, b: number) => `${(Math.max(0, Math.min(b, end) - Math.max(a, start)) / span) * 100}%`;

  const picked = openRooms.filter((r) => !hidden.includes(r.id));
  const shownTables = tables.filter((t) => picked.some((r) => r.id === t.room_id));
  const ids = new Set(shownTables.map((t) => t.id));
  const groups = ganttSheet(shownTables, picked, rows, { start, end, lastArrival }, cfg, compact);
  const load = slotLoad(rows, ids, cfg, start, end);
  const seats = shownTables.reduce((a, t) => a + t.seats, 0);
  const booked = rows.filter((r) => !r.no_show && r.table_ids.some((id) => ids.has(id))).reduce((a, r) => a + r.people, 0);
  const free = Math.max(0, seats - booked);
  const pending = chronologicalServiceRows(rows.filter((r) => !r.no_show && !r.table_ids.length));
  const untimed = rows.filter((r) => !r.no_show && !r.time && r.table_ids.some((id) => ids.has(id)));
  const notes = noteNumbers(rows.filter((r) => !r.table_ids.length || r.table_ids.some((id) => ids.has(id))));
  const noteNo = (id: string) => notes.find((x) => x.r.id === id)?.n;
  const nameOf = (id: string) => tables.find((t) => t.id === id)?.name ?? "?";
  const closed = rooms.filter((r) => !openRooms.includes(r));
  const allRows = groups.flatMap((g) => g.rows);
  const fit = ganttRowHeight({
    tableRows: allRows.filter((r) => r.kind === "table").length, freeRows: allRows.filter((r) => r.kind === "free").length,
    rooms: groups.length, hasPending: pending.length + untimed.length > 0,
    legendChars: notes.reduce((a, x) => a + x.r.name.length + (x.r.notes?.length ?? 0) + 8, 0),
  });
  const fs = Math.min(11, Math.max(7.5, fit.height * 1.65));
  const sheetVars = { "--gs-h": `${fit.height}mm`, "--gs-fs": `${fs}pt`, "--gs-name": `${Math.min(14, Math.max(9.5, fit.height * 2))}pt` } as CSSProperties;
  const lines: number[] = [];
  for (let t = start; t <= end; t += step) lines.push(t);

  return (
    <div className="min-h-screen bg-background p-4 text-foreground print:bg-transparent print:p-0">
      <style>{SHEET_CSS}</style>
      <div className="mb-4 space-y-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline"><Link to="/agenda" search={{ d }}><ArrowLeft /> Agenda</Link></Button>
          <Button onClick={() => window.print()}><Printer /> Stampa A4</Button>
          <p aria-live="polite" data-testid="gantt-summary" className="text-sm font-semibold">{picked.length} {picked.length === 1 ? "sala" : "sale"} · {booked} coperti prenotati · {free} liberi su {seats}</p>
        </div>
        <fieldset className="rounded-md border bg-card p-3">
          <legend className="px-1 text-sm font-semibold">Sale da stampare</legend>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {openRooms.map((r) => (
              <label key={r.id} className="flex items-center gap-2 text-sm">
                <Checkbox checked={!hidden.includes(r.id)} onCheckedChange={(v) => setHidden((h) => (v === true ? h.filter((x) => x !== r.id) : [...h.filter((x) => x !== r.id), r.id]))} />
                {r.name}
              </label>
            ))}
            <Button size="sm" variant="outline" onClick={() => setHidden([])}>Tutte</Button>
            <Button size="sm" variant="outline" onClick={() => setHidden(openRooms.map((r) => r.id))}>Nessuna</Button>
          </div>
        </fieldset>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <label className="flex items-center gap-2"><Switch checked={compact} onCheckedChange={setCompact} /> Compatta i tavoli liberi tutto il turno</label>
          <label className="flex items-center gap-2"><Switch checked={showBuffer} onCheckedChange={setShowBuffer} /> Mostra riallestimento ({cfg.buffer} min)</label>
          <div className="flex items-center gap-2">
            <span>Scala oraria</span>
            <Select value={String(start)} onValueChange={(v) => setFromPick(Number(v))}>
              <SelectTrigger aria-label="Inizio scala oraria" className="w-24"><SelectValue /></SelectTrigger>
              <SelectContent>{HALF_HOURS.filter((t) => t <= 23 * 60).map((t) => <SelectItem key={t} value={String(t)}>{clock(t)}</SelectItem>)}</SelectContent>
            </Select>
            <span>–</span>
            <Select value={String(end)} onValueChange={(v) => setToPick(Number(v))}>
              <SelectTrigger aria-label="Fine scala oraria" className="w-24"><SelectValue /></SelectTrigger>
              <SelectContent>{HALF_HOURS.filter((t) => t >= start + 60).map((t) => <SelectItem key={t} value={String(t)}>{clock(t)}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={String(step)} onValueChange={(v) => setStep(v === "15" ? 15 : 30)}>
              <SelectTrigger aria-label="Passo della griglia" className="w-28"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="15">ogni 15 min</SelectItem><SelectItem value="30">ogni 30 min</SelectItem></SelectContent>
            </Select>
          </div>
        </div>
        {!fit.fits && <p role="status" className="text-sm font-semibold text-destructive">Con queste scelte il foglio supera una pagina A4: compatta i tavoli liberi o stampa meno sale per volta.</p>}
        <p className="text-sm text-muted-foreground">Gli spazi bianchi servono per scrivere a penna prenotazioni successive e passanti.</p>
      </div>

      <div className="overflow-x-auto print:overflow-visible">
        <div className="gs-sheet mx-auto shadow-md" style={sheetVars}>
          <header className="gs-head">
            <h1>{shiftName(s).toUpperCase()} — <span className="capitalize">{format(parseISO(d), "EEEE d MMMM yyyy", { locale: it })}</span></h1>
            <span>{m?.restaurants?.name ?? APP_NAME}</span>
            <span>Coperti prenotati <b>{booked}</b> · liberi <b>{free}</b> su {seats}</span>
            <span>Sale: {picked.map((r) => r.name).join(", ") || "nessuna"}</span>
            {closed.length > 0 && <span>Sale chiuse: {closed.map((r) => r.name).join(", ")}</span>}
          </header>
          {pending.length + untimed.length > 0 && (
            <p className="gs-pending">
              {pending.length > 0 && <><b>Da assegnare:</b> {pending.map((r, k) => {
                const hint = fitHint(r, shownTables, rows, cfg), n = noteNo(r.id);
                return <span key={r.id}>{k > 0 && " · "} {r.time || "—"} {r.name} {r.people}p{n ? ` [${n}]` : ""} {hint && <small>{hint}</small>}</span>;
              })}</>}
              {untimed.length > 0 && <> <b>Senza orario:</b> {untimed.map((r) => `${r.name} ${r.people}p tav. ${r.table_ids.map(nameOf).join("+")}`).join(" · ")}</>}
            </p>
          )}
          {groups.length > 0 && (
            <div className="gs-grid gs-axis">
              <div />
              <div className="gs-track">
                {load.map((x) => (
                  <div key={x.t} className="gs-tick" style={{ left: pct(x.t) }}>
                    <b>{fmt(x.t)}</b>
                    <span title="Coperti seduti e tavoli occupati">{x.covers ? `${x.covers}p · ${x.tables}t` : ""}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {groups.map(({ room, rows: list }) => (
            <section key={room.id} aria-label={room.name} className="gs-room">
              <h2>{room.name}</h2>
              <div className="gs-rows">
                <div className="gs-lines" aria-hidden>{lines.map((t) => <div key={t} className={`gs-line${t % 60 === 0 ? " hour" : ""}`} style={{ left: pct(t) }} />)}</div>
                {list.map((row) => row.kind === "free" ? (
                  <div key="free" data-testid="gantt-free-row" className="gs-grid gs-row free">
                    <div className="gs-name multi">{row.label}</div>
                    <div className="gs-track"><span className="gs-gap">liberi tutto il turno</span></div>
                  </div>
                ) : (
                  <div key={row.table.id} data-testid="gantt-row" className="gs-grid gs-row">
                    <div className="gs-name"><b>{row.table.name}</b><span aria-label={`${row.table.seats} posti`}>{row.table.seats}p</span></div>
                    <div className="gs-track">
                      {row.gaps.map((g) => <span key={g.from} className="gs-gap" style={{ left: pct(g.from) }}>{g.label}</span>)}
                      {row.blocks.map((b) => {
                        const n = noteNo(b.r.id);
                        return [
                          showBuffer && b.free > b.end && <div key={`${b.r.id}-b`} className="gs-buffer" style={{ left: pct(b.end), width: width(b.end, b.free), height: `calc(${b.span} * 100%)` }} />,
                          <div key={b.r.id} data-testid="gantt-block" className={`gs-block${b.span > 1 ? " tall" : ""}`} style={{ left: pct(b.start), width: width(b.start, b.end), height: `calc(${b.span} * 100% + ${(b.span - 1) * 0.2}mm)` }}>
                            <i aria-hidden />
                            <span>{b.r.time}</span>
                            <b>{b.r.name}{b.r.outside ? " (F)" : ""}</b>
                            <span>{b.r.people}p{n ? ` [${n}]` : ""}</span>
                            {b.r.table_ids.length > 1 && <span>tav. {b.r.table_ids.map(nameOf).join("+")}</span>}
                          </div>,
                        ];
                      })}
                      {row.refs.map((x) => <div key={x.r.id} className="gs-ref" style={{ left: pct(x.start), width: width(x.start, x.end) }}>↳ unito a {x.to} · {x.r.name}</div>)}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
          {!groups.length && <p style={{ marginTop: "3mm", fontSize: "11pt" }}>{picked.length ? "Nessun tavolo disponibile in questo turno." : "Seleziona almeno una sala da stampare."}</p>}
          {notes.length > 0 && <p className="gs-legend"><b>Note:</b> {notes.map((x) => `[${x.n}] ${x.r.name}: ${x.r.notes?.trim()}`).join(" · ")}</p>}
        </div>
      </div>
    </div>
  );
}
