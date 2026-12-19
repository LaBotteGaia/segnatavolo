import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ClipboardList, ChartGantt, Printer, Radio } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmergencyButton } from "@/components/EmergencyButton";
import { shiftName, type Shift } from "@/lib/data";

export function ServiceHub({ date, shifts, selectedShift, onLive, requestedOpen, onRequestedClose }: { onLive?: () => void; requestedOpen?: boolean | undefined; onRequestedClose?: () => void; date: string; shifts: Shift[]; selectedShift: Shift }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (requestedOpen) setOpen(true); }, [requestedOpen]);
  const [picked, setPicked] = useState<Shift>(selectedShift);
  const shift = shifts.includes(picked) ? picked : selectedShift;
  return <Dialog open={open} onOpenChange={(v) => { if (v) setPicked(selectedShift); setOpen(v); if (!v) onRequestedClose?.(); }}>
    <DialogTrigger asChild><Button size="sm" variant="secondary" disabled={!shifts.length}><ClipboardList /> <span className="agenda-wide:hidden">Strumenti</span><span className="hidden agenda-wide:inline">Strumenti di Servizio</span></Button></DialogTrigger>
    <DialogContent className="max-w-md bg-paper">
      <DialogHeader><DialogTitle>Strumenti di Servizio</DialogTitle></DialogHeader>
      <p className="text-xs text-muted-foreground">Sala Live si apre su Adesso e permette di scegliere qualsiasi giorno e turno. Le stampe e il piano offline usano il turno selezionato qui.</p>
      <div className="text-sm font-semibold">{date.split("-").reverse().join("/")}</div>
      <Select value={shift} onValueChange={(v) => { if (v === "pranzo" || v === "sera" || v === "colazione") setPicked(v); }}>
        <SelectTrigger aria-label="Turno Sala e Servizio"><SelectValue /></SelectTrigger>
        <SelectContent>{shifts.map((s) => <SelectItem key={s} value={s}>{shiftName(s)}</SelectItem>)}</SelectContent>
      </Select>
      <div className="flex flex-col gap-2">
        {onLive && <Button className="h-auto min-h-12 justify-start whitespace-normal text-left" title="Mappa live: arrivi, sposta/scambia tavoli, accomoda al volo" onClick={() => { setOpen(false); onRequestedClose?.(); onLive(); }}><Radio /> Modalità Sala Live</Button>}
        <div role="group" aria-labelledby="service-prints" className="flex flex-col gap-2 border-l-2 border-border pl-3">
          <div id="service-prints" className="flex items-center gap-2 text-sm font-semibold"><Printer className="size-4" /> Stampe</div>
          <Button asChild variant="outline" className="h-auto min-h-12 justify-start"><Link to="/foglio" search={{ d: date, s: shift }}><ClipboardList /> Foglio di Sala</Link></Button>
          <Button asChild variant="outline" className="h-auto min-h-12 justify-start"><Link to="/situazione" search={{ d: date, s: shift }}><ChartGantt /> Foglio di Sala (Gantt)</Link></Button>
        </div>
        <EmergencyButton date={date} shifts={[shift]} className="h-auto min-h-12 justify-start" />
      </div>
    </DialogContent>
  </Dialog>;
}