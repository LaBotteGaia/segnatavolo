import { createPortal } from "react-dom";
import { useSettings } from "@/lib/membership";
import { maskPhone } from "@/lib/privacy";
import { createFileRoute, Link } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import { it } from "date-fns/locale";
import { ArrowLeft, Printer, Receipt } from "lucide-react";
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { RestaurantGate } from "@/components/RestaurantGate";
import { extrasText, shiftCounters, shiftName, tableLabel, useReservations, useRooms, useTables, type Shift } from "@/lib/data";
import { useServiceNote, APP_NAME } from "@/lib/extras";
import { chronologicalServiceRows, thermalTextLines, type ThermalRow } from "@/lib/service-sheet";

export const Route = createFileRoute("/_authenticated/foglio")({
  validateSearch: (s: Record<string, unknown>): { d: string; s: Shift } => ({
    d: typeof s["d"] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s["d"]) ? s["d"] : format(new Date(), "yyyy-MM-dd"),
    s: s["s"] === "colazione" || s["s"] === "sera" ? s["s"] : "pranzo",
  }),
  head: () => ({
    meta: [
      { title: `Foglio di Sala — ${APP_NAME}` },
      { name: "description", content: "Foglio di sala stampabile per servizio e cucina." },
      { property: "og:title", content: `Foglio di Sala — ${APP_NAME}` },
      { property: "og:description", content: "Foglio di sala stampabile per servizio e cucina." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <RestaurantGate><Foglio /></RestaurantGate>,
});

function Foglio() {
  const { d, s } = Route.useSearch();
  const { data: res = [] } = useReservations(d);
  const { data: rooms } = useRooms();
  const settings = useSettings();
  const { data: tables } = useTables();
  const { data: note } = useServiceNote(d, s);
  const rows = chronologicalServiceRows(res.filter((r) => r.shift === s));
  const c = shiftCounters(rows);
  const [askThermal, setAskThermal] = useState(false);
  const [roll, setRoll] = useState<80 | 58>(80);
  const [thermal, setThermal] = useState<null | "grafica" | "testo">(null);
  useEffect(() => {
    if (!thermal) return;
    const root = document.documentElement;
    root.classList.add("printing-thermal");
    const done = () => setThermal(null);
    window.addEventListener("afterprint", done);
    // Attende la chiusura animata della finestra di scelta prima di stampare.
    const t = window.setTimeout(() => window.print(), 400);
    return () => { window.clearTimeout(t); window.removeEventListener("afterprint", done); root.classList.remove("printing-thermal"); };
  }, [thermal]);
  const tRows: ThermalRow[] = rows.map((r) => ({
    time: r.time, name: r.name + (r.outside ? " (F)" : ""), people: r.people,
    table: r.table_ids.length ? tableLabel(r.table_ids, tables, rooms) + extrasText(r) : "--",
    notes: r.notes, phone: r.phone ? (settings.printPhones ? r.phone : maskPhone(r.phone)) : null,
  }));
  const tHead = {
    title: `${shiftName(s).toUpperCase()} - ${format(parseISO(d), "dd/MM/yyyy")}`,
    subtitle: format(parseISO(d), "EEEE d MMMM yyyy", { locale: it }),
    totals: `Coperti ${c.total} (Int ${c.inside} / Fuori ${c.outside}) - ${rows.length} pren.`,
    note: note || null,
  };
  return (
    <div className="service-sheet min-h-screen bg-background p-3 text-foreground sm:p-4 print:p-0">
      <div className="mb-4 flex flex-wrap gap-2 print:hidden">
        <Button asChild variant="secondary"><Link to="/agenda" search={{ d }}><ArrowLeft /> Torna all'agenda</Link></Button>
        <Button onClick={() => window.print()}><Printer /> Stampa / PDF</Button>
        <Button variant="outline" onClick={() => setAskThermal(true)}><Receipt /> Stampa termica</Button>
      </div>
      <Dialog open={askThermal} onOpenChange={setAskThermal}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Stampa su stampante termica</DialogTitle>
            <DialogDescription>Scegli la larghezza del rotolo e il tipo di stampa.</DialogDescription>
          </DialogHeader>
          <div role="group" aria-label="Larghezza rotolo" className="grid grid-cols-2 gap-2">
            {([80, 58] as const).map((w) => <Button key={w} variant={roll === w ? "default" : "outline"} aria-pressed={roll === w} onClick={() => setRoll(w)}>Rotolo {w} mm</Button>)}
          </div>
          <div className="grid gap-2">
            <Button size="lg" onClick={() => { setAskThermal(false); setThermal("grafica"); }}>Versione grafica</Button>
            <Button size="lg" variant="secondary" onClick={() => { setAskThermal(false); setThermal("testo"); }}>Versione testuale</Button>
          </div>
          <p className="text-xs text-muted-foreground">Grafica: titoli grandi, tavoli in evidenza e riquadri. Testuale: solo caratteri a larghezza fissa, più rapida e leggibile su ogni stampante.</p>
        </DialogContent>
      </Dialog>
      {thermal && createPortal(<div className="thermal-print-root"><ThermalTicket mode={thermal} roll={roll} head={tHead} rows={tRows} /></div>, document.body)}
      <div className={`service-sheet-paper ${thermal ? "print:hidden" : ""} mx-auto max-w-4xl bg-card p-3 sm:p-6 print:max-w-none print:p-0`}>
        <table aria-label="Prenotazioni del servizio" className="service-sheet-table w-full table-fixed border-collapse text-sm">
          <colgroup><col className="w-[49%]" /><col className="w-[13%]" /><col className="w-[20%]" /><col className="w-[11%]" /><col className="w-[7%]" /></colgroup>
          <thead>
            <tr><td colSpan={5} className="pb-4 text-left">
              <h1 className="font-display text-2xl sm:text-3xl">{shiftName(s).toUpperCase()} — {format(parseISO(d), "d MMMM", { locale: it })}</h1>
              <p className="mb-1 text-base capitalize sm:text-lg">{format(parseISO(d), "EEEE d MMMM yyyy", { locale: it })}</p>
              <p className="font-semibold">Totale coperti: {c.total} (Interni {c.inside} · Fuori {c.outside})</p>
              {note && <p className="mt-2 whitespace-pre-line break-words text-sm"><b>Note di servizio:</b> {note}</p>}
            </td></tr>
            <tr className="border-b-2 text-left text-xs sm:text-sm print:text-sm">
              <th scope="col" className="py-2 pr-2">Cliente e contatto</th><th scope="col" className="px-1 py-2 text-center">Orario</th><th scope="col" className="px-1 py-2 text-center">Tavolo</th><th scope="col" className="px-1 py-2 text-center">Coperti</th><th scope="col" className="py-2 text-center"><span className="sr-only">Arrivo</span>✓</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b align-top">
                <td className="py-3 pr-2">
                  <div className="break-words text-base font-bold">{r.name}{r.outside ? " (Fuori)" : ""}</div>
                  {r.phone && <div className="service-sheet-contact break-words text-sm tabular-nums text-muted-foreground">{settings.printPhones ? r.phone : maskPhone(r.phone)}</div>}
                  {r.notes && <div className="service-sheet-notes mt-1 whitespace-pre-line break-words border-l-2 border-warning pl-2 text-sm font-semibold">{r.notes}</div>}
                </td>
                <td className="px-1 py-3 text-center text-base tabular-nums">{r.time || "—"}</td>
                <td className="break-words px-1 py-3 text-center text-base font-bold">{r.table_ids.length ? tableLabel(r.table_ids, tables, rooms) + extrasText(r) : "Da assegnare"}</td>
                <td className="px-1 py-3 text-center text-base font-bold tabular-nums">{r.people}</td>
                <td className="py-3 text-center"><span aria-label="Spunta arrivo a penna" className="service-sheet-arrival mx-auto block size-4 border border-foreground" /></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5} className="p-3 text-center text-muted-foreground">Nessuna prenotazione</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

type TicketHead = { title: string; subtitle: string; totals: string; note: string | null };
function ThermalTicket({ mode, roll, head, rows }: { mode: "grafica" | "testo"; roll: 80 | 58; head: TicketHead; rows: ThermalRow[] }) {
  const cls = `thermal-ticket thermal-${roll} hidden print:block`;
  if (mode === "testo") return <pre className={`${cls} font-mono text-[12px] leading-tight`}>{thermalTextLines(head, rows, roll === 80 ? 42 : 32).join("\n")}</pre>;
  return (
    <div className={`${cls} font-sans`}>
      <div className="bg-black px-1 py-1 text-center text-[18px] font-black text-white">{head.title}</div>
      <div className="text-center text-[12px] capitalize">{head.subtitle}</div>
      <div className="my-1 border-y-2 border-black py-1 text-center text-[13px] font-bold">{head.totals}</div>
      {head.note && <div className="mb-1 border border-black p-1 text-[11px]"><b>Note:</b> {head.note}</div>}
      {rows.map((r, i) => (
        <div key={i} className="thermal-row border-b border-dashed border-black py-1">
          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1">
            <span className="text-[15px] font-black tabular-nums">{r.time || "--:--"}</span>
            <span className="truncate text-[14px] font-bold">{r.name}</span>
            <span className="rounded-sm border-2 border-black px-1 text-[14px] font-black">{r.people} p</span>
          </div>
          <div className="flex items-center gap-1 text-[12px]"><span className="bg-black px-1 font-bold text-white">{r.table}</span>{r.phone && <span className="tabular-nums">{r.phone}</span>}</div>
          {r.notes && <div className="mt-0.5 border-l-4 border-black pl-1 text-[12px] font-semibold">{r.notes}</div>}
        </div>
      ))}
      {!rows.length && <div className="py-2 text-center text-[13px]">Nessuna prenotazione</div>}
    </div>
  );
}
