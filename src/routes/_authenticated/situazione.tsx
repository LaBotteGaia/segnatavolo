import { createFileRoute, Link } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import { it } from "date-fns/locale";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RestaurantGate } from "@/components/RestaurantGate";
import { shiftName, useReservations, type Shift } from "@/lib/data";
import { chronologicalServiceRows, tableSituation } from "@/lib/service-sheet";
import { useMembership } from "@/lib/membership";
import { APP_NAME } from "@/lib/extras";
import { toMin } from "@/lib/rotation";
import { useShiftAvailability } from "@/components/agenda/AvailabilityPanel";

export const Route = createFileRoute("/_authenticated/situazione")({
  validateSearch: (s: Record<string, unknown>): { d: string; s: Shift } => ({
    d: typeof s["d"] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s["d"]) ? s["d"] : format(new Date(), "yyyy-MM-dd"),
    s: s["s"] === "colazione" || s["s"] === "sera" ? s["s"] : "pranzo",
  }),
  head: () => ({
    meta: [
      { title: `Situazione Tavoli — ${APP_NAME}` },
      { name: "description", content: "Foglio stampabile per sala e tavolo, con le fasce libere da compilare a penna." },
      { property: "og:title", content: `Situazione Tavoli — ${APP_NAME}` },
      { property: "og:description", content: "Foglio stampabile per sala e tavolo, con le fasce libere da compilare a penna." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <RestaurantGate><Situazione /></RestaurantGate>,
});

function Situazione() {
  const { d, s } = Route.useSearch();
  const { data: m } = useMembership();
  const { data: res = [] } = useReservations(d);
  const rows = res.filter((r) => r.shift === s);
  const { rooms, openRooms, tables, ranges, cfg, seats, booked } = useShiftAvailability(d, s, rows);
  const groups = tableSituation(tables, openRooms, rows, toMin(ranges[s].from), toMin(ranges[s].to), cfg);
  const nameOf = (id: string) => tables.find((t) => t.id === id)?.name ?? "?";
  const unassigned = chronologicalServiceRows(rows.filter((r) => !r.no_show && !r.table_ids.length));
  const closed = rooms.filter((r) => !openRooms.includes(r));
  const free = Math.max(0, seats - booked);

  return (
    <div className="min-h-screen bg-background p-4 text-foreground print:bg-transparent print:p-0">
      <style>{"@page { size: A4 portrait; margin: 7mm; } @media print { body { background: white !important; print-color-adjust: exact; } }"}</style>
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <Button asChild variant="outline"><Link to="/agenda" search={{ d }}><ArrowLeft /> Agenda</Link></Button>
        <Button onClick={() => window.print()}><Printer /> Stampa / PDF</Button>
        <p className="basis-full text-sm text-muted-foreground">Le righe bianche sono le fasce libere: servono per scrivere a penna prenotazioni successive e passanti.</p>
      </div>
      <div className="mx-auto max-w-5xl bg-card p-4 text-foreground sm:p-6 print:max-w-none print:bg-transparent print:p-0">
        <header className="mb-[2mm] border-b-2 border-foreground pb-[1.5mm]">
          <h1 className="text-[15pt] font-bold leading-tight"><span className="capitalize">{shiftName(s).toUpperCase()} — {format(parseISO(d), "EEEE d MMMM yyyy", { locale: it })}</span></h1>
          <p className="text-[11pt]">{m?.restaurants?.name ?? APP_NAME} · Situazione Tavoli · Coperti prenotati <b>{booked}</b> · liberi <b>{free}</b> su {seats}{closed.length > 0 && <> · Sale chiuse: {closed.map((r) => r.name).join(", ")}</>}</p>
        </header>

        {unassigned.length > 0 && (
          <p className="mb-[2mm] text-[11pt]"><b>Da assegnare:</b> {unassigned.map((r) => `${r.time || "—"} ${r.name} ${r.people}p`).join(" · ")}</p>
        )}
        <div className="gap-x-[6mm] md:columns-2 print:columns-2">
          {groups.map(({ room, tables: list }) => (
            <section key={room.id} aria-label={room.name} className="mb-[2mm]">
              <h2 className="break-after-avoid border-b-2 border-foreground text-[12pt] font-bold uppercase tracking-wide">{room.name}</h2>
              {list.map(({ table, lines }) => (
                <div key={table.id} data-testid="situation-table" className="grid break-inside-avoid grid-cols-[17mm_minmax(0,1fr)] border-b border-foreground">
                  <div className="flex flex-wrap items-baseline gap-x-[1mm] border-r border-foreground py-[0.8mm] pr-[1mm] leading-none">
                    <span className="break-words text-[16pt] font-bold">{table.name}</span>
                    <span aria-label={`${table.seats} posti`} className="text-[10pt]">{table.seats}p</span>
                  </div>
                  <div className="min-w-0 pl-[2mm]">
                    {lines.map((l, n) => l.kind === "blank" ? (
                      <div key={n} data-testid="situation-blank" className={`flex h-[7mm] items-end pb-[0.5mm] ${n < lines.length - 1 ? "border-b border-dotted border-foreground" : ""}`}>
                        {l.label && <span className="whitespace-nowrap text-[10pt] tabular-nums">{l.label}</span>}
                      </div>
                    ) : (
                      <div key={n} className={`py-[0.6mm] ${n < lines.length - 1 ? "border-b border-dotted border-foreground" : ""}`}>
                        <div className="flex items-baseline gap-[1.5mm] text-[12pt] leading-tight">
                          <span aria-hidden className="inline-block size-[3.5mm] shrink-0 translate-y-[0.5mm] border border-foreground" />
                          <span className="shrink-0 whitespace-nowrap font-bold tabular-nums">{l.from}{l.to && `–${l.to}`}</span>
                          <span className="min-w-0 flex-1 break-words font-bold">{l.r.name}{l.r.outside ? " (F)" : ""}</span>
                          <span className="shrink-0 whitespace-nowrap font-bold tabular-nums">{l.r.people}p</span>
                        </div>
                        {(l.r.table_ids.length > 1 || l.r.notes) && (
                          <div className="break-words pl-[5mm] text-[10pt] leading-tight">
                            {l.r.table_ids.length > 1 && <span>con tav. {l.r.table_ids.filter((id) => id !== table.id).map(nameOf).join("+")}{l.r.notes ? " · " : ""}</span>}
                            {l.r.notes}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </section>
          ))}
        </div>
        {!groups.length && <p className="text-[12pt]">Nessun tavolo disponibile in questo turno.</p>}

      </div>
    </div>
  );
}
