type ResPatch = { arrived?: boolean; no_show?: boolean; duration_min?: number | null; buffer_min?: number | null };
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { addDays, format, parseISO } from "date-fns";
import { it } from "date-fns/locale";
import { ArrowLeftRight, Minus, Plus, Printer, X, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { activeShifts, compareTables, useActiveCustomRules, wallsOf, shiftName, useReservations, useRooms, useTables, type Reservation, type RTable } from "@/lib/data";
import { useSettings, useWalkinBuffer } from "@/lib/membership";
import { useActiveRestaurantId } from "@/lib/tenant";
import { useServiceClock } from "@/lib/extras";
import { serviceClock } from "@/lib/no-show";
import { isRoomClosedFor } from "@/lib/rotation";
import { walkinClock, walkinValues, WALKIN_DEFAULT_PEOPLE } from "@/lib/service-actions";
import { refreshService } from "@/lib/recycle-bin";
import { arrivalCountdown, arrivalsLists, hoursMinutes, limitedStay, liveCounters, liveTableState, maxStayBadge, walkinFit, nextArrivalOn, nextBookingOn, seatedSinceLabel, type LiveRes, type LiveTableState } from "@/lib/live-floor";
import { calculateBestTableAssignment } from '@/lib/allocation';
import { tableState } from '@/lib/rotation';
import { supabase } from "@/integrations/supabase/client";
import { LiveTableButton } from './LiveTableButton';
import { liveDestinations, outdoorZone } from '@/lib/live-destinations';
import { recordLiveEvent, transferLive } from '@/lib/live-events';
import { UnconfirmedAlerts } from './UnconfirmedAlerts';
import { Link } from '@tanstack/react-router';
import { GanttLive } from '@/components/gantt/GanttLive';
import type { Shift } from '@/lib/data';
import { liveServiceContext, type SelectedService } from '@/lib/live-service-context';
import { NewReservationDialog, type NewReservationInput } from './NewReservationDialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type Target = { res: LiveRes; tableId: string };
type WalkinDraft = { people: number; name: string; targetId?: string };
const ZOOM_MIN = 0.6, ZOOM_MAX = 1.6, ZOOM_STEP = 0.2;

function useIsLandscape() {
  const [landscape, setLandscape] = useState(true);
  useEffect(() => {
    const mql = window.matchMedia("(orientation: landscape)");
    const fn = () => setLandscape(mql.matches);
    fn();
    mql.addEventListener("change", fn);
    return () => mql.removeEventListener("change", fn);
  }, []);
  return landscape;
}

/** Modalità Servizio Live: HUD a tutto schermo, solo orizzontale, con colonna arrivi e griglia tavoli ordinata. */
export function LiveFloorMode({ open, onOpenChange, onCreate, renderEditor }: {
  open: boolean; onOpenChange: (v: boolean) => void;
  onCreate: (v: NewReservationInput) => Promise<boolean>;
  renderEditor: (r: Reservation, rows: Reservation[], isNow: boolean) => ReactNode;
}) {
  const landscape = useIsLandscape();
  const [guests, setGuests] = useState(false);
  const now = useServiceClock();
  const settings = useSettings();
  const customRules = useActiveCustomRules();
  const qc = useQueryClient();
  const restaurantId = useActiveRestaurantId();
  const realClock = serviceClock(now);
  const walk = walkinClock(now, settings);
  const [service, setService] = useState<SelectedService>(null);
  const context = liveServiceContext(realClock.date, walk.shift, realClock.minutes, service);
  const { shift, isNow } = context;
  const clock = { date: context.date, minutes: context.nowMin ?? 0 };
  const [newBooking, setNewBooking] = useState<{ time: string; tables: string[] } | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const { data: allRows = [], isLoading, isError } = useReservations(clock.date);
  const { data: rooms = [] } = useRooms();
  const { data: tables = [] } = useTables();
  const rows = useMemo(() => allRows.filter((r) => r.shift === shift), [allRows, shift]);
  const openRooms = useMemo(() => rooms.filter((r) => !isRoomClosedFor(r, clock.date, shift)), [rooms, clock.date, shift]);
  const gridTables = useMemo(() => {
    const open = new Set(openRooms.map((r) => r.id));
    return tables.filter((t) => open.has(t.room_id)).sort(compareTables(openRooms));
  }, [tables, openRooms]);
  const lists = useMemo(() => arrivalsLists(rows), [rows]);
  const [selected, setSelected] = useState<Target | null>(null);
  const [moving, setMoving] = useState<Target | null>(null);
  const [walkin, setWalkin] = useState<WalkinDraft | null>(null);
  const [seating, setSeating] = useState<{ people: number; name: string } | null>(null);
  const [confirmFreed, setConfirmFreed] = useState<{ table: RTable; occName: string; until: string } | null>(null);
  const walkinBuffer = useWalkinBuffer();
  const [limited, setLimited] = useState<{ table: RTable; w: { people: number; name: string }; nextName: string; nextAt: string; until: string; minutes: number } | null>(null);
  const [swap, setSwap] = useState<{ from: Target; to: Target } | null>(null);
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [mode, setMode] = useState<'gantt' | 'grid'>('gantt');
  const [focus, setFocus] = useState<string | null>(null);
  const [scomodo, setScomodo] = useState<{ table: RTable; people: number; then: () => void } | null>(null);

  const showGrid = mode === 'grid' || !!moving || !!seating;
  const stateOf = (id: string): LiveTableState => liveTableState(id, rows, clock.minutes, settings);
  const counters = liveCounters(gridTables, rows, clock.minutes, settings);
  const tableName = (id: string) => tables.find((t) => t.id === id)?.name ?? "?";
  const recommended = (people: number) => calculateBestTableAssignment({ people,date:clock.date,shift,time:walk.time,tables:gridTables.filter(t=>tableState(t.id,{id:'walkin',time:walk.time,duration_min:15,buffer_min:0},rows,settings).kind!=='busy' && (limitedStay(toMinLocal(nextBookingOn([t.id],rows,clock.minutes)?.time ?? ''),clock.minutes,{...settings,buffer:walkinBuffer})?.allowed ?? true)),rooms:openRooms,others:[],cfg:{...settings,buffer:walkinBuffer},wallsFor:id=>wallsOf(rooms.find(r=>r.id===id)),customRules,rules:settings.assignmentRules,singleOnly:true,allowSingleMax:true });
  const recommendedId = (walkin || seating) ? recommended((walkin ?? seating)?.people ?? 2)?.ids[0] : undefined;
  const roomName = (id: string) => rooms.find((r) => r.id === id)?.name ?? "Sala";

  const zoneOf = (t: RTable) => outdoorZone(t, rooms);
  const destinationTables = (from: Target) => liveDestinations(gridTables, rooms, tables.find((t) => t.id === from.tableId), from.res, rows, clock.minutes, settings);

  const reset = () => { setSelected(null); setMoving(null); setWalkin(null); setSeating(null); setConfirmFreed(null); setLimited(null); setSwap(null); setBusy(false); setFocus(null); setEditId(null); setNewBooking(null); };
  const chooseService = (value: SelectedService) => { reset(); setService(value); };
  const done = () => {};
  const close = () => { reset(); setScomodo(null); onOpenChange(false); };

  useEffect(() => {
    if (!open) return;
    reset();
    setService(null);
    setGuests(false);
    const el = document.documentElement;
    void el.requestFullscreen?.().then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> })?.lock?.("landscape")?.catch(() => {})).catch(() => {});
    return () => {
      try { (screen.orientation as unknown as { unlock?: () => void })?.unlock?.(); } catch { /* non supportato */ }
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!focus) return;
    document.getElementById(`live-t-${focus}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    const t = setTimeout(() => setFocus(null), 2600);
    return () => clearTimeout(t);
  }, [focus]);

  if (!open) return null;

  /** Spunta arrivo identica all'agenda: arrived + reset no_show, sincronizzata via Realtime. */
  const setArrived = async (r: LiveRes, v: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      if (v) await recordLiveEvent(restaurantId, r, "arrival");
      else {
        const { error } = await supabase.from("reservations").update({ arrived: false, no_show: false }).eq("id", r.id).eq("restaurant_id", restaurantId ?? "");
        if (error) throw new Error(error.message);
      }
    } catch (e) { toast.error(e instanceof Error ? e.message : "Salvataggio non riuscito"); }
    finally { await refreshService(qc); setBusy(false); }
  };

  const doMove = async (from: Target, to: RTable) => {
    setBusy(true);
    try {
      await transferLive(restaurantId, from.res, from.tableId, to.id, null);
      toast.success(`Comitiva ${from.res.name} spostata dal T.${tableName(from.tableId)} al T.${to.name}`);
      await refreshService(qc);
      setMoving(null);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Spostamento non riuscito"); }
    finally { setBusy(false); }
  };

  const doSwap = async () => {
    if (!swap) return;
    setBusy(true);
    try {
      await transferLive(restaurantId, swap.from.res, swap.from.tableId, swap.to.tableId, swap.to.res);
      toast.success(`Tavoli scambiati: ${swap.from.res.name} ⇄ ${swap.to.res.name}`);
      await refreshService(qc);
      setSwap(null); setMoving(null);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Scambio non riuscito"); }
    finally { setBusy(false); }
  };

  const doWalkin = async (table: RTable, w: { people: number; name: string }) => {
    setBusy(true);
    try {
      const { error } = await supabase.rpc("live_walkin", { ...walkinValues(w.name, w.people, table.id), _limited: false });
      if (error) { toast.error(error.message); await refreshService(qc); return; }
      toast.success(`${w.name.trim() || "Passante"} accomodato al T.${table.name}`);
      await refreshService(qc);
      setSeating(null); done();
    } finally { setBusy(false); }
  };

  /** Tavolo libero ora: se una prenotazione successiva taglia la seduta standard chiede la permanenza vincolata. */
  const tryWalkin = (table: RTable, w: { people: number; name: string }) => {
    const next = nextBookingOn([table.id], rows, clock.minutes);
    const lim = next ? limitedStay(toMinLocal(next.time), clock.minutes, { ...settings, buffer: walkinBuffer }) : null;
    if (!next || !lim) return void doWalkin(table, w);
    if (!lim.allowed) return toast.warning(`Tavolo ${table.name} prenotato alle ${next.time}: tempo insufficiente`);
    return setLimited({ table, w, nextName: next.name, nextAt: next.time, until: lim.until, minutes: lim.minutes });
  };

  const doWalkinLimited = async () => {
    if (!limited) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc("live_walkin", { ...walkinValues(limited.w.name, limited.w.people, limited.table.id), _limited: true });
      if (error) { toast.error(error.message); await refreshService(qc); return; }
      toast.success(`${limited.w.name.trim() || "Passante"} accomodato al T.${limited.table.name}: uscita entro le ${limited.until}`);
      await refreshService(qc);
      setLimited(null); setSeating(null); done();
    } finally { setBusy(false); }
  };

  const doWalkinFreed = async () => {
    if (!confirmFreed || !seating) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc("seat_walkin_freed", walkinValues(seating.name, seating.people, confirmFreed.table.id));
      if (error) { toast.error(error.message); await refreshService(qc); return; }
      toast.success(`T.${confirmFreed.table.name} liberato (${confirmFreed.occName} uscito): nuova comitiva accomodata`);
      await refreshService(qc);
      setConfirmFreed(null); setSeating(null); done();
    } finally { setBusy(false); }
  };

  /** Stessa regola di capienza di "Accomoda al volo": tavoli più grandi ammessi, posti scomodi con conferma, oltre il massimo bloccato. */
  const checkFit = (t: RTable, people: number, then: () => void) => {
    const fit = walkinFit(t, people);
    if (fit === "too_small") return void toast.warning(`Tavolo ${t.name} troppo piccolo: massimo ${Math.max(t.coperti_max ?? t.seats, t.seats)} coperti`);
    if (fit === "scomodo") return setScomodo({ table: t, people, then });
    then();
  };

  /** Conferma della modale walk-in: con tavolo già scelto accomoda subito (o chiede la liberazione), altrimenti si tocca la griglia. */
  const confirmWalkin = () => {
    if (!walkin) return;
    const w = { people: walkin.people, name: walkin.name };
    if (walkin.targetId) {
      const t = tables.find((x) => x.id === walkin.targetId);
      setWalkin(null);
      if (!t) return;
      const st = stateOf(t.id);
      if (st.kind === "seated") { const occ = st.res.name, until = st.until; return checkFit(t, w.people, () => { setSeating(w); setConfirmFreed({ table: t, occName: occ, until }); }); }
      return checkFit(t, w.people, () => tryWalkin(t, w));
    }
    setSeating(w);
    setWalkin(null);
  };

  const onTableTap = (t: RTable) => {
    if (busy) return;
    if (!isNow) {
      const next = rows.find((r) => !r.no_show && r.table_ids.includes(t.id));
      if (next) setEditId(next.id);
      else setNewBooking({ time: settings.shifts[shift].from, tables: [t.id] });
      return;
    }
    const st = stateOf(t.id);
    if (moving) {
      if (t.id === moving.tableId) return setMoving(null);
      if (st.kind === "free") { const m = moving; return checkFit(t, m.res.people, () => void doMove(m, t)); }
      return setSwap({ from: moving, to: { res: st.res, tableId: t.id } });
    }
    if (seating) {
      const w = seating;
      if (st.kind === "seated") { const occ = st.res.name, until = st.until; return checkFit(t, w.people, () => setConfirmFreed({ table: t, occName: occ, until })); }
      return checkFit(t, w.people, () => tryWalkin(t, w));
    }
    if (st.kind === "incoming") return void quickUpdate(st.res, "arrival", `${st.res.name} arrivato al T.${t.name}: timer avviati`);
    if (st.kind === "seated") return void quickUpdate(st.res, "departure", `T.${t.name} liberato (${st.res.name} uscito)`, { arrived: st.res.arrived, duration_min: st.res.duration_min ?? null, buffer_min: st.res.buffer_min ?? null });
    if (st.kind === "free") return setWalkin({ people: WALKIN_DEFAULT_PEOPLE, name: "Passante", targetId: t.id });
  };

  /** Aggiornamento rapido da tocco tavolo (arrivo o liberazione), con Annulla quando c'è uno stato da ripristinare. */
  const quickUpdate = async (r: LiveRes, action: "arrival" | "departure", msg: string, undo?: ResPatch) => {
    setBusy(true);
    try {
      await recordLiveEvent(restaurantId, r, action);
      toast.success(msg, undo ? { action: { label: "Annulla", onClick: () => void supabase.from("reservations").update(undo).eq("id", r.id).eq("restaurant_id", restaurantId ?? "").then(() => refreshService(qc)) } } : undefined);
      await refreshService(qc);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Salvataggio non riuscito"); await refreshService(qc); }
    finally { setBusy(false); }
  };

  const dateLabel = format(parseISO(clock.date), "EEEE d MMMM", { locale: it }).replace(/^\w/, (c) => c.toUpperCase());

  const resCard = (r: LiveRes) => (
    <div key={r.id} className={cn("flex items-start gap-2 rounded-md border border-desk-foreground/15 bg-desk-foreground/5 p-2", focus && r.table_ids.includes(focus) && "ring-2 ring-free")}
      onClick={() => r.table_ids[0] && setFocus(r.table_ids[0])} role="button" tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter" && r.table_ids[0]) setFocus(r.table_ids[0]); }}>
      <Checkbox className="mt-0.5 size-6 shrink-0" aria-label={`Arrivato: ${r.name}`} checked={r.arrived} disabled={!isNow || busy}
        onClick={(e) => e.stopPropagation()} onCheckedChange={(v) => void setArrived(r, v === true)} />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="font-semibold">{r.name}</p>
        {r.no_show && !r.arrived && <p className="text-xs font-bold text-destructive">Non arrivato · No-Show · tavolo disponibile{r.phone ? ` · ${r.phone}` : ""}</p>}
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <span className="rounded bg-secondary px-1.5 py-0.5 font-bold text-secondary-foreground">T. {r.table_ids.map(tableName).join("+") || "—"}</span>
          <span>👥 {r.people} pax</span>
          <span>🕐 {r.time}</span>
        </p>
        <MaxStay until={r.max_stay_until} now={clock.minutes} />
        {r.notes && <p className="mt-1 inline-block rounded-full bg-warning/25 px-2 py-0.5 text-[11px]">{r.notes}</p>}
      </div>
    </div>
  );

  return (
    <div className={cn("fixed inset-0 flex flex-col bg-desk text-desk-foreground", newBooking || editId ? "z-40" : "z-[60]")} data-no-swipe role="dialog" aria-label="Modalità Sala Live">
      {isNow && <div className="shrink-0"><UnconfirmedAlerts rows={rows} /></div>}
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-desk-foreground/10 px-3 py-2">
        <h2 className="font-display text-lg leading-none">{shiftName(shift).toUpperCase()} — {dateLabel}</h2>
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Giorno e turno Sala Live">
          <Button size="sm" variant={service === null ? "default" : "secondary"} disabled={busy} onClick={() => chooseService(null)}>Adesso</Button>
          <Button size="sm" variant="secondary" aria-label="Giorno precedente Sala Live" disabled={busy} onClick={() => chooseService({ date: format(addDays(parseISO(clock.date), -1), 'yyyy-MM-dd'), shift })}>‹</Button>
          <Input type="date" aria-label="Giorno Sala Live" className="w-40 bg-paper text-foreground" value={clock.date} disabled={busy} onChange={(e) => { if (e.target.value) chooseService({ date: e.target.value, shift }); }} />
          <Button size="sm" variant="secondary" aria-label="Giorno successivo Sala Live" disabled={busy} onClick={() => chooseService({ date: format(addDays(parseISO(clock.date), 1), 'yyyy-MM-dd'), shift })}>›</Button>
          <Select value={shift} disabled={busy} onValueChange={(v) => { if (v === 'pranzo' || v === 'sera' || v === 'colazione') chooseService({ date: clock.date, shift: v }); }}>
            <SelectTrigger aria-label="Turno Sala Live" className="w-32 bg-paper text-foreground"><SelectValue /></SelectTrigger>
            <SelectContent>{activeShifts(settings).map((s) => <SelectItem key={s} value={s}>{shiftName(s)}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <Button size="sm" variant="secondary" disabled={busy || isLoading || isError} onClick={() => setNewBooking({ time: '', tables: [] })}><Plus /> Nuova prenotazione</Button>
        <Button size="sm" variant="secondary" disabled={!isNow || busy} onClick={() => { setSelected(null); setMoving(null); setWalkin({ people: WALKIN_DEFAULT_PEOPLE, name: "Passante" }); }}>
          <Zap /> Accomoda al Volo
        </Button>
        {!landscape && <Button size="sm" variant={guests ? "default" : "secondary"} onClick={() => setGuests((g) => !g)}>{guests ? "Tavoli" : `Ospiti (${lists.incoming.length + lists.seated.length + lists.noShows.length})`}</Button>}
        <div className={cn("items-center gap-3 text-xs font-semibold uppercase tracking-wide", isNow ? "flex" : "hidden")}>
          <span>🪑 Seduti <b className="text-base">{counters.seatedCovers}</b></span>
          <span className="text-free">Liberi <b className="text-base">{counters.freeTables}</b></span>
          <span className="text-warning">In arrivo <b className="text-base">{counters.incomingTables}</b></span>
        </div>
        <div className="flex items-center gap-1" role="group" aria-label="Vista Sala Live">
          <Button size="sm" variant={showGrid ? "secondary" : "default"} aria-pressed={!showGrid} onClick={() => { setMoving(null); setSeating(null); setMode('gantt'); }}>Gantt Live</Button>
          <Button size="sm" variant={showGrid ? "default" : "secondary"} aria-pressed={showGrid} onClick={() => setMode('grid')}>Griglia classica</Button>
          <Button asChild size="sm" variant="secondary"><Link to="/situazione" search={{ d: clock.date, s: shift as Shift }} onClick={close}><Printer /> Stampa A4</Link></Button>
        </div>
        <div className={cn("ml-auto items-center gap-1", !showGrid ? "hidden" : landscape ? "flex" : "hidden sm:flex")} aria-label="Zoom griglia tavoli">
          <Button size="icon" variant="secondary" aria-label="Riduci zoom" disabled={zoom <= ZOOM_MIN} onClick={() => setZoom((z) => Math.max(ZOOM_MIN, +(z - ZOOM_STEP).toFixed(1)))}><Minus /></Button>
          <Button variant="secondary" className="min-w-16" aria-label="Reimposta zoom" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</Button>
          <Button size="icon" variant="secondary" aria-label="Aumenta zoom" disabled={zoom >= ZOOM_MAX} onClick={() => setZoom((z) => Math.min(ZOOM_MAX, +(z + ZOOM_STEP).toFixed(1)))}><Plus /></Button>
        </div>
        <Button size="icon" variant="secondary" aria-label="Esci dalla Modalità Sala Live" title="Esci dalla Modalità Sala Live" onClick={close} className="ml-1"><X /></Button>
      </header>
      {!isNow && <p className="shrink-0 border-b border-desk-foreground/10 px-3 py-2 text-sm">Pianificazione: tocca una prenotazione per modificarla o uno spazio libero per inserirne una. Arrivi, uscite e passanti sono disponibili solo nel servizio in corso.</p>}

      {(moving || seating) && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-desk-foreground/10 bg-desk-foreground/10 px-3 py-1.5 text-sm font-semibold">
          <span>{moving ? `Spostamento di ${moving.res.name}: tocca il tavolo di destinazione` : `Accomoda ${seating!.people} ${seating!.people === 1 ? "persona" : "persone"}: tocca il tavolo sulla griglia`}</span>
          <Button size="sm" variant="ghost" className="text-desk-foreground hover:bg-desk-foreground/10 hover:text-desk-foreground" onClick={() => { setMoving(null); setSeating(null); }}>Annulla</Button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        {(landscape || guests) && <aside className={cn("flex flex-col overflow-y-auto p-3", landscape ? "w-[340px] shrink-0 border-r border-desk-foreground/10" : "w-full")} aria-label="Gestione arrivi">
          <h3 className="font-display text-base">Ospiti Turno — {shiftName(shift)}</h3>
          {lists.noShows.length > 0 && <>
            <p className="mb-2 mt-1 text-xs font-semibold uppercase tracking-wide text-destructive">Non arrivati · No-Show ({lists.noShows.length})</p>
            <div className="space-y-2">{lists.noShows.map(resCard)}</div>
          </>}
          <p className="mb-2 mt-1 text-xs font-semibold uppercase tracking-wide text-warning">In Arrivo ({lists.incoming.length})</p>
          <div className="space-y-2">
            {lists.incoming.map(resCard)}
            {!lists.incoming.length && <p className="text-xs opacity-70">Nessun ospite in arrivo.</p>}
          </div>
          <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-free">Arrivati / Seduti ({lists.seated.length})</p>
          <div className="space-y-2">
            {lists.seated.map(resCard)}
            {!lists.seated.length && <p className="text-xs opacity-70">Nessun ospite ancora seduto.</p>}
          </div>
        </aside>}

        <div className={cn("min-w-0 flex-1 overflow-auto p-3", !landscape && guests && "hidden")}>
          {isLoading && <p role="status">Caricamento prenotazioni…</p>}
          {isError && <p role="alert">Prenotazioni non disponibili. Riprova aggiornando.</p>}
          {!gridTables.length && <p className="p-6 text-center">Nessuna sala aperta in questo turno.</p>}
          {!showGrid && gridTables.length > 0 && !isLoading && !isError && (
            <GanttLive key={`${clock.date}|${shift}`} date={clock.date} shift={shift as Shift} rows={rows} tables={gridTables} rooms={openRooms} cfg={{ duration: settings.duration, buffer: settings.buffer }}
              range={settings.shifts[shift as Shift]} nowMin={context.nowMin} canDrag lockPolicy={settings.ganttLockPolicy} restaurantId={restaurantId}
              rules={settings.assignmentRules} customRules={customRules} onChanged={() => refreshService(qc)} onError={(m) => toast.error(m)}
              onNew={(time, id) => setNewBooking({ time, tables: [id] })} onEdit={(r) => setEditId(r.id)}
              onWalkin={(id) => setWalkin({ people: WALKIN_DEFAULT_PEOPLE, name: "Passante", targetId: id })} />
          )}
          <div className={showGrid ? undefined : "hidden"} style={{ transform: `scale(${zoom})`, transformOrigin: "top left", width: `${100 / zoom}%` }}>
            <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${landscape ? 150 : 120}px, 1fr))` }}>
              {gridTables.map((t) => {
                const st = stateOf(t.id);
                const flashing = (moving || seating) && st.kind === "free";
                return (
                  <LiveTableButton key={t.id} id={`live-t-${t.id}`} type="button" disabled={busy || isLoading || isError} onClick={() => onTableTap(t)} onHold={() => { if (isNow && !busy && !moving && !seating && st.kind !== "free") setSelected({ res: st.res, tableId: t.id }); }} aria-label={`Tavolo ${t.name}`}
                    className={cn("flex min-h-28 flex-col items-center justify-center gap-0.5 rounded-md border-2 p-2 select-none text-center leading-tight transition-colors",
                      st.kind === "seated" ? "border-busy bg-busy text-busy-foreground" : st.kind === "incoming" ? (st.phase === "overdue" ? "border-dashed border-4 border-violet-600 bg-violet-100 text-violet-950" : st.phase === "late" ? "border-dashed border-orange-600 bg-orange-200 text-orange-950" : "border-warning bg-warning/25 text-desk-foreground") : "border-free bg-free/15 text-desk-foreground",
                      flashing && "live-flash", focus === t.id && "ring-4 ring-free", recommendedId === t.id && "ring-4 ring-recommendation")}>
                    <span className="text-2xl font-bold">T.{t.name}</span>
                    <span className="text-[10px] uppercase tracking-wide opacity-80">{roomName(t.room_id)}</span>
                    <span className="text-[10px]">{(t.coperti_comodi ?? t.seats)}-{(t.coperti_max ?? t.seats)} pax</span>
                    {st.kind === "seated" ? (
                      <>
                        <span className="max-w-full break-words text-xs font-semibold">{st.res.name} · {st.res.people}p</span>
                        <span className="text-[10px]">{seatedSinceLabel(st.sinceMin)}</span>
                        <MaxStay until={st.res.max_stay_until} now={clock.minutes} />
                      </>
                    ) : st.kind === "incoming" ? (
                      <>
                        <span className="max-w-full break-words text-xs font-semibold">{st.res.name}</span>
                        <span className="text-[10px]">Arriva {st.at}</span>
                        {st.phase !== "soon" && <span className="text-[11px] font-bold uppercase">{st.phase === "overdue" ? "Non arrivato" : "Ritardo"} {st.lateMin} min</span>}
                        {st.phase === "overdue" && st.res.phone && <a href={`tel:${st.res.phone}`} onClick={(e) => e.stopPropagation()} className="text-[11px] font-semibold underline">{st.res.phone}</a>}
                        <Countdown time={st.at} now={clock.minutes} />
                      </>
                    ) : (
                      <>
                        <span className="text-[10px] font-semibold text-free">Libero</span>
                        {(() => { const nx = nextArrivalOn(t.id, rows, clock.minutes); return nx ? <><span className="max-w-full break-words text-xs font-semibold">Prossimo: {nx.time.slice(0, 5)} {nx.name}</span><Countdown time={nx.time} now={clock.minutes} /></> : null; })()}
                      </>
                    )}
                  </LiveTableButton>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {selected && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-black/50 p-4" onClick={() => setSelected(null)}>
          <div className="w-full max-w-sm space-y-3 rounded-lg bg-card p-4 text-card-foreground shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-display text-xl">T.{tableName(selected.tableId)} · {selected.res.name}</h3>
            <p className="text-sm text-muted-foreground">Sposta su altro tavolo · {selected.res.people} coperti. I tempi della comitiva restano invariati.</p>
            <p className="text-xs text-muted-foreground">In evidenza i tavoli liberi nella stessa zona. Su un tavolo assegnato puoi scambiare le comitive.</p>
            <div className="max-h-[55vh] space-y-2 overflow-y-auto" aria-label="Tavoli di destinazione">
              {destinationTables(selected).map(({ table, sameZone, occupant, free }) => (
                <Button key={table.id} variant="outline" className={cn("h-auto w-full flex-col items-start whitespace-normal py-3 text-left", sameZone && free && "border-free bg-free/15 ring-2 ring-free")}
                  disabled={busy} onClick={() => { const from = selected; setSelected(null); if (occupant) { setMoving(from); setSwap({ from, to: { res: occupant, tableId: table.id } }); } else { checkFit(table, from.res.people, () => void doMove(from, table)); } }}>
                  <span>T.{table.name} · {roomName(table.room_id)} · {zoneOf(table) ? "Dehors" : "Interno"}</span>
                  <span className="text-xs">{occupant ? `Scambia con ${occupant.name} · ${occupant.time}` : sameZone ? "Libero · stessa zona" : "Libero · altra zona"}</span>
                </Button>
              ))}
            </div>
            <Button variant="outline" className="w-full" onClick={() => setSelected(null)}>Chiudi</Button>
          </div>
        </div>
      )}

      {swap && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-black/50 p-4" onClick={() => setSwap(null)}>
          <div className="w-full max-w-sm space-y-3 rounded-lg bg-card p-4 text-card-foreground shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-display text-xl">Tavolo {tableName(swap.to.tableId)} assegnato</h3>
            <p className="text-sm">Il T.{tableName(swap.to.tableId)} è assegnato a <b>{swap.to.res.name}</b>. Vuoi invertire i due tavoli con un solo tocco?</p>
            <Button className="h-14 w-full text-base" disabled={busy} onClick={doSwap}><ArrowLeftRight /> 🔀 Scambia Tavoli</Button>
            <Button variant="outline" className="w-full" onClick={() => setSwap(null)}>Annulla</Button>
          </div>
        </div>
      )}

      {walkin && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-black/50 p-4" onClick={() => setWalkin(null)}>
          <div className="w-full max-w-md space-y-3 rounded-lg bg-card p-4 text-card-foreground shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="flex items-center gap-2 font-display text-xl"><Zap /> Accomoda al volo{walkin.targetId ? ` — T.${tableName(walkin.targetId)}` : ""}</h3>
            <div className="grid grid-cols-4 gap-2">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <Button key={n} type="button" className="h-12 text-lg" variant={walkin.people === n ? "default" : "outline"} aria-pressed={walkin.people === n} onClick={() => setWalkin({ ...walkin, people: n })}>{n}</Button>
              ))}
            </div>
            <div>
              <Label htmlFor="live-walkin-name">Nome / Riferimento (facoltativo)</Label>
              <Input id="live-walkin-name" value={walkin.name} onChange={(e) => setWalkin({ ...walkin, name: e.target.value })} />
            </div>
            {!walkin.targetId && recommendedId && <Button variant="secondary" className="w-full border border-recommendation" onClick={()=>setWalkin({...walkin,targetId:recommendedId})}>💡 Tavolo suggerito: {tableName(recommendedId)}</Button>}
            <Button className="h-12 w-full" onClick={confirmWalkin}>{walkin.targetId ? "Accomoda su questo tavolo" : "Scegli il tavolo sulla griglia"}</Button>
            <Button variant="outline" className="w-full" onClick={() => setWalkin(null)}>Annulla</Button>
          </div>
        </div>
      )}

      {limited && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-black/50 p-4" onClick={() => setLimited(null)}>
          <div className="w-full max-w-md space-y-3 rounded-lg bg-card p-4 text-card-foreground shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-display text-xl">⚠️ Tavolo {limited.table.name} prenotato alle {limited.nextAt} da {limited.nextName}</h3>
            <p className="text-sm">Tempo massimo di permanenza disponibile: <b>{hoursMinutes(limited.minutes)}</b> (fino alle {limited.until}).<br />Considerando {walkinBuffer} minuti di riassetto, la permanenza massima è fino alle {limited.until}.<br />Vuoi procedere con la permanenza vincolata?</p>
            <Button className="h-14 w-full text-base" disabled={busy} onClick={doWalkinLimited}>✅ Conferma con uscita entro le {limited.until}</Button>
            <Button variant="outline" className="h-12 w-full" onClick={() => setLimited(null)}>Annulla / Scegli altro tavolo</Button>
          </div>
        </div>
      )}

      {scomodo && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-black/50 p-4" onClick={() => setScomodo(null)}>
          <div className="w-full max-w-md space-y-3 rounded-lg bg-card p-4 text-card-foreground shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-display text-xl">⚠️ Assegnazione con Posti Scomodi</h3>
            <p className="text-sm">Il Tavolo {scomodo.table.name} offre {scomodo.table.coperti_comodi ?? scomodo.table.seats} posti comodi (max {Math.max(scomodo.table.coperti_max ?? scomodo.table.seats, scomodo.table.seats)}). Per {scomodo.people} persone la seduta sarà stretta. Vuoi procedere?</p>
            <Button className="h-14 w-full text-base" onClick={() => { const go = scomodo.then; setScomodo(null); go(); }}>Procedi con posti scomodi</Button>
            <Button variant="outline" className="h-12 w-full" onClick={() => setScomodo(null)}>Annulla</Button>
          </div>
        </div>
      )}

      {confirmFreed && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-black/50 p-4" onClick={() => setConfirmFreed(null)}>
          <div className="w-full max-w-md space-y-3 rounded-lg bg-card p-4 text-card-foreground shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-display text-xl">⚠️ Tavolo {confirmFreed.table.name} occupato</h3>
            <p className="text-sm">Il Tavolo {confirmFreed.table.name} risulta occupato da <b>{confirmFreed.occName}</b> (fine prevista {confirmFreed.until}).<br />Il tavolo è già stato liberato e sparecchiato?</p>
            <Button className="h-14 w-full text-base" disabled={busy} onClick={doWalkinFreed}>✅ Sì, Tavolo Liberato — Accomoda Qui</Button>
            <Button variant="outline" className="h-12 w-full" onClick={() => setConfirmFreed(null)}>Annulla</Button>
          </div>
        </div>
      )}
      <NewReservationDialog open={!!newBooking} onOpenChange={(o) => { if (!o) setNewBooking(null); }} initialDate={clock.date} initialShift={shift}
        initialTime={newBooking?.time ?? ''} initialTables={newBooking?.tables ?? []}
        onCreate={async (v) => { const saved = await onCreate(v); if (saved) await refreshService(qc); return saved; }} />
      {editId && <div className="absolute inset-0 z-10 overflow-y-auto bg-desk p-3" role="dialog" aria-label="Modifica prenotazione Sala Live">
        <Button variant="secondary" onClick={() => setEditId(null)}>Torna al Gantt</Button>
        <div className="mx-auto mt-3 max-w-3xl rounded-lg bg-paper p-4 text-foreground">
          {rows.find((r) => r.id === editId) ? renderEditor(rows.find((r) => r.id === editId)!, rows, isNow) : <p>La prenotazione non è più in questo turno.</p>}
        </div>
      </div>}
    </div>
  );
}

const toMinLocal = (t: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim()); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };

/** Badge ⏳ della permanenza massima; lampeggia in rosso negli ultimi 15 minuti. */
export function MaxStay({ until, now }: { until?: string | null | undefined; now: number }) {
  const b = maxStayBadge(until, now);
  if (!b) return null;
  return <span className={cn("mt-1 inline-block rounded px-1.5 py-0.5 text-[11px] font-bold", b.urgent ? "animate-pulse bg-destructive text-destructive-foreground" : "bg-warning text-foreground")}>{b.label}</span>;
}

/** Badge del tempo rimanente all'arrivo: ambra sotto 30 min, rosso lampeggiante sotto 15 o in ritardo. */
function Countdown({ time, now }: { time: string; now: number }) {
  const c = arrivalCountdown(toMinLocal(time), now);
  if (!c) return null;
  return <span className={cn("mt-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
    c.tone === "later" ? "bg-card text-foreground" : c.tone === "soon" ? "bg-warning text-foreground" : "bg-destructive text-destructive-foreground motion-safe:animate-pulse")}>⏱️ {c.label}</span>;
}
