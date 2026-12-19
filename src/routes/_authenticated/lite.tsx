import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, type CSSProperties } from "react";
import { addDays, format, parseISO } from 'date-fns';
import { RestaurantGate } from "@/components/RestaurantGate";
import { compareTables, shiftCounters, tableLabel, useReservations, useRooms, useTables, type Reservation, type Shift } from "@/lib/data";
import { useSettings, useWalkinBuffer } from "@/lib/membership";
import { useActiveRestaurantId } from "@/lib/tenant";
import { useServiceClock } from "@/lib/extras";
import { serviceClock } from "@/lib/no-show";
import { isRoomClosedFor } from "@/lib/rotation";
import { walkinClock, walkinValues } from "@/lib/service-actions";
import { limitedStay, liteTableState, liveTableState, nextArrivalOn, nextBookingOn, walkinFit } from "@/lib/live-floor";
import { toMin } from "@/lib/rotation";
import { supabase } from "@/integrations/supabase/client";
import { recordLiveEvent } from "@/lib/live-events";
import { clearAssist } from "@/lib/assist";
import { GanttLive } from "@/components/gantt/GanttLive";
import { LiteBookingForm } from '@/components/gantt/LiteBookingForm';
import { liveServiceContext, type SelectedService } from '@/lib/live-service-context';

export const Route = createFileRoute("/_authenticated/lite")({
  head: () => ({
    meta: [
      { title: "Versione leggera — Segnatavolo" },
      { name: "description", content: "Prenotazioni rapide, ricerca clienti, arrivi e Sala Live per terminali e browser datati." },
      { property: "og:title", content: "Versione leggera — Segnatavolo" },
      { property: "og:description", content: "Prenotazioni rapide, ricerca clienti, arrivi e Sala Live per terminali e browser datati." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <RestaurantGate><LitePage /></RestaurantGate>,
});

// Solo stili in linea: i vecchi browser (Chrome 69) ignorano i fogli di stile moderni.
const S = {
  page: { fontFamily: "Arial, Helvetica, sans-serif", background: "#fff", color: "#111", minHeight: "100vh", padding: 10, boxSizing: "border-box", fontSize: 18 },
  bar: { display: "flex", flexWrap: "wrap", alignItems: "center", marginBottom: 10 },
  btn: { fontSize: 18, padding: "12px 16px", margin: "0 8px 8px 0", border: "2px solid #111", background: "#fff", color: "#111", borderRadius: 6 },
  on: { background: "#111", color: "#fff" },
  row: { display: "flex", alignItems: "center", borderBottom: "1px solid #bbb", padding: "10px 0" },
  arrive: { fontSize: 18, padding: "14px 10px", width: 150, border: "2px solid #111", borderRadius: 6, background: "#fff", color: "#111", marginLeft: 8 },
  grid: { display: "flex", flexWrap: "wrap" },
} satisfies Record<string, CSSProperties>;
const TILE = {
  free: { background: "#d9f2dd", border: "3px solid #1b7a2e" },
  incoming: { background: "#ffe9b8", border: "3px solid #b26a00" },
  seated: { background: "#f8d0d0", border: "3px solid #a11" },
  late: { background: "#ffc58a", border: "3px dashed #c2410c" },
  overdue: { background: "#fff", border: "4px dashed #7c3aed" },
} satisfies Record<string, CSSProperties>;

export function LitePage() {
  const now = useServiceClock();
  const settings = useSettings();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const restaurantId = useActiveRestaurantId();
  const realClock = serviceClock(now);
  const current = walkinClock(now, settings).shift as Shift;
  const [service, setService] = useState<SelectedService>(null);
  const context = liveServiceContext(realClock.date, current, realClock.minutes, service);
  const { shift, isNow } = context;
  const clock = { date: context.date, minutes: context.nowMin ?? 0 };
  const [booking, setBooking] = useState<{ time: string; tableId?: string; reservation?: Reservation } | null>(null);
  const [view, setView] = useState<"arrivi" | "sala">("arrivi");
  const [salaMode, setSalaMode] = useState<"gantt" | "grid">("gantt");
  const [busy, setBusy] = useState<string | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [people, setPeople] = useState(2);
  const walkinBuffer = useWalkinBuffer();
  const { data: all = [], isLoading, isError } = useReservations(clock.date);
  const { data: rooms = [] } = useRooms();
  const { data: tables = [] } = useTables();
  const rows = useMemo(() => all.filter((r) => r.shift === shift).sort((a, b) => a.time.localeCompare(b.time)), [all, shift]);
  const counters = shiftCounters(rows);
  const shiftEnd = toMin(settings.shifts?.[shift]?.to ?? "23:59");
  const releaseMin = (isNaN(shiftEnd) ? 24 * 60 : shiftEnd) + (settings.liveReleaseMinutes ?? 150);
  const openRooms = useMemo(() => rooms.filter((r) => !isRoomClosedFor(r, clock.date, shift)), [rooms, clock.date, shift]);
  const gridTables = useMemo(() => { const open = new Set(openRooms.map((r) => r.id)); return tables.filter((t) => open.has(t.room_id)).sort(compareTables(openRooms)); }, [tables, openRooms]);

  const toggle = async (id: string, v: boolean) => {
    if (!isNow) return;
    setBusy(id);
    const { error } = await supabase.from("reservations").update({ arrived: v, no_show: false }).eq("id", id).eq("restaurant_id", restaurantId ?? "");
    setBusy(null);
    if (error) { window.alert("Salvataggio non riuscito, riprova."); return; }
    void qc.invalidateQueries({ queryKey: ["reservations"] });
  };
  /** Tocco su tavolo: in arrivo → arrivato con timer da adesso; seduto → liberato subito. */
  const tapTable = async (st: ReturnType<typeof liveTableState>) => {
    if (st.kind === "free") return;
    setBusy("tap");
    try { await recordLiveEvent(restaurantId, st.res, st.kind === "incoming" ? "arrival" : "departure"); }
    catch (e) { window.alert(e instanceof Error ? e.message : "Salvataggio non riuscito, riprova."); }
    finally { setBusy(null); refresh(); }
  };
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["reservations"] }); };
  /** Uscita dall'account su questo terminale: svuota la cache, chiude la sessione e riporta alla pagina di accesso. */
  const logout = async () => {
    if (!window.confirm("Uscire dall'account su questo terminale?")) return;
    setBusy("logout");
    await qc.cancelQueries();
    qc.clear();
    clearAssist();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  };
  const seat = async () => {
    if (!isNow) return;
    const t = tables.find((x) => x.id === pick);
    if (!t) return;
    const fit = walkinFit(t, people);
    if (fit === "too_small") { window.alert("Il tavolo " + t.name + " non può ospitare " + people + " persone."); return; }
    if (fit === "scomodo" && !window.confirm("Al tavolo " + t.name + " " + people + " persone staranno strette. Accomodare comunque?")) return;
    const next = nextBookingOn([t.id], rows, clock.minutes);
    const lim = next ? limitedStay(toMin(next.time), clock.minutes, { ...settings, buffer: walkinBuffer }) : null;
    if (next && lim && !lim.allowed) { window.alert("Tavolo " + t.name + " prenotato alle " + next.time.slice(0, 5) + ": tempo insufficiente."); return; }
    if (next && lim && !window.confirm("Tavolo " + t.name + " prenotato alle " + next.time.slice(0, 5) + " (" + next.name + "). Il tavolo deve liberarsi entro le " + lim.until + ". Accomodare?")) return;
    setBusy("walkin");
    const { error } = await supabase.rpc("live_walkin", { ...walkinValues("", people, t.id), _limited: !!(next && lim) });
    setBusy(null);
    if (error) { window.alert("Accomodo non riuscito: " + error.message); refresh(); return; }
    setPick(null); refresh();
  };
  const shifts: [Shift, string][] = [["pranzo", "Pranzo"], ["sera", "Cena"]];
  if (settings.shifts?.colazione?.enabled) shifts.unshift(['colazione', 'Colazione']);
  const choose = (value: SelectedService) => { setPick(null); setBooking(null); setService(value); };
  const [y, m, d] = clock.date.split("-");

  return (
    <div style={S.page}>
      <div style={S.bar}>
        <strong style={{ fontSize: 22, marginRight: 14 }}>{d}/{m}/{y}</strong>
        <button type="button" disabled={!!busy} style={{ ...S.btn, ...(service === null ? S.on : {}) }} onClick={() => choose(null)}>Adesso</button>
        <button type="button" disabled={!!busy} style={S.btn} aria-label="Giorno precedente Sala Live" onClick={() => choose({ date: format(addDays(parseISO(clock.date), -1), 'yyyy-MM-dd'), shift })}>‹</button>
        <input type="date" aria-label="Giorno Sala Live" value={clock.date} disabled={!!busy} style={{ ...S.btn, maxWidth: 210 }} onChange={(e) => { if (e.target.value) choose({ date: e.target.value, shift }); }} />
        <button type="button" disabled={!!busy} style={S.btn} aria-label="Giorno successivo Sala Live" onClick={() => choose({ date: format(addDays(parseISO(clock.date), 1), 'yyyy-MM-dd'), shift })}>›</button>
        {shifts.map(([k, l]) => <button key={k} type="button" disabled={!!busy} style={{ ...S.btn, ...(shift === k ? S.on : {}) }} onClick={() => choose({ date: clock.date, shift: k })}>{l}</button>)}
        <span style={{ width: 12 }} />
        <button type="button" style={{ ...S.btn, ...(view === "arrivi" ? S.on : {}) }} onClick={() => setView("arrivi")}>Arrivi</button>
        <button type="button" style={{ ...S.btn, ...(view === "sala" ? S.on : {}) }} onClick={() => setView("sala")}>Sala Live</button>
        <button type="button" style={S.btn} disabled={isLoading || isError || !!busy} onClick={() => setBooking({ time: settings.shifts[shift].from })}>Nuova prenotazione</button>
        <button type="button" style={S.btn} onClick={() => void qc.invalidateQueries({ queryKey: ["reservations"] })}>Aggiorna</button>
        <Link to="/agenda" style={{ ...S.btn, textDecoration: "none" }}>Versione completa</Link>
        <button type="button" disabled={busy === "logout"} style={{ ...S.btn, marginLeft: "auto", borderColor: "#a11", color: "#a11" }} onClick={() => void logout()}>Esci</button>
      </div>
      <div style={{ marginBottom: 8 }}>Coperti {counters.total} · da arrivare {counters.pending} · interni {counters.inside} · fuori {counters.outside}</div>
      {!isNow && <p>Pianificazione: scegli il giorno e il turno. Arrivi, uscite e passanti sono disponibili solo nel servizio in corso.</p>}
      {booking && <LiteBookingForm key={`${clock.date}|${shift}|${booking.reservation?.id ?? booking.tableId ?? 'new'}`} date={clock.date} shift={shift} {...booking} rows={rows} tables={tables} restaurantId={restaurantId}
        onClose={() => setBooking(null)} onSaved={async () => { await qc.invalidateQueries({ queryKey: ['reservations'] }); await qc.invalidateQueries({ queryKey: ['customers'] }); await qc.invalidateQueries({ queryKey: ['customer-history'] }); }} />}

      {isError ? <p role="alert">Prenotazioni non disponibili. Premi Aggiorna per riprovare.</p> : isLoading ? <p>Caricamento…</p> : view === "arrivi" ? (
        rows.length === 0 ? <p>Nessuna prenotazione per questo turno.</p> : rows.map((r) => (
          <div key={r.id} style={{ ...S.row, opacity: r.arrived ? 0.55 : 1 }}>
            <div style={{ width: 70, fontWeight: "bold" }}>{r.time.slice(0, 5)}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: "bold" }}>{r.name} · {r.people} pax</div>
              {r.no_show && !r.arrived && <div style={{ color: "#a11", fontWeight: "bold" }}>Non arrivato · No-Show{r.phone ? " · " + r.phone : ""}</div>}
              <div style={{ fontSize: 15 }}>Tavolo {tableLabel(r.table_ids, tables, rooms) || "—"}{r.notes ? " · " + r.notes : ""}</div>
            </div>
            <button type="button" disabled={!isNow || busy === r.id} style={{ ...S.arrive, ...(r.arrived ? S.on : {}) }} onClick={() => void toggle(r.id, !r.arrived)}>
              {r.arrived ? "✓ Arrivato" : "Segna arrivo"}
            </button>
          </div>
        ))
      ) : (
        <>
          {rows.some((r) => r.no_show && !r.arrived) && <div style={{ border: "2px solid #a11", padding: 8, marginBottom: 10 }}>
            <strong>Non arrivati · No-Show (tavoli disponibili)</strong>
            {rows.filter((r) => r.no_show && !r.arrived).map((r) => <div key={r.id} style={S.row}>
              <span style={{ flex: 1 }}>{r.time} · {r.name} · {r.people} pax · Tavolo {tableLabel(r.table_ids, tables, rooms) || "—"}{r.phone ? " · " + r.phone : ""}</span>
              <button type="button" style={S.arrive} disabled={!isNow || busy === r.id} onClick={() => void toggle(r.id, true)}>Segna arrivo</button>
            </div>)}
          </div>}
          <div style={{ marginBottom: 4 }}>
            <button type="button" aria-pressed={salaMode === "gantt"} style={{ ...S.btn, ...(salaMode === "gantt" ? S.on : {}) }} onClick={() => setSalaMode("gantt")}>Gantt Live</button>
            <button type="button" aria-pressed={salaMode === "grid"} style={{ ...S.btn, ...(salaMode === "grid" ? S.on : {}) }} onClick={() => setSalaMode("grid")}>Griglia classica</button>
          </div>
          {salaMode === "grid" && <div style={{ marginBottom: 8, fontSize: 15 }}>Verde libero · Arancio in arrivo (1 ora prima) · Arancio tratteggiato ritardo fino a 15 min · Viola NON ARRIVATO 15-30 min · Rosso occupato finché non lo liberi{isNow ? " · Verde: accomoda passante · Arancio: segna arrivo · Rosso: libera" : ""}</div>}
          {pick && (
            <div style={{ border: "3px solid #111", borderRadius: 6, padding: 8, marginBottom: 10, background: "#fff" }}>
              <strong>Passante al tavolo {tables.find((x) => x.id === pick)?.name}: persone</strong>
              <div style={{ marginTop: 6 }}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <button key={n} type="button" style={{ ...S.btn, minWidth: 52, ...(people === n ? S.on : {}) }} onClick={() => setPeople(n)}>{n}</button>)}
                <button type="button" disabled={busy === "walkin"} style={{ ...S.btn, ...S.on }} onClick={() => void seat()}>{busy === "walkin" ? "Salvo…" : "Accomoda"}</button>
                <button type="button" style={S.btn} onClick={() => setPick(null)}>Annulla</button>
              </div>
            </div>
          )}
          {salaMode === "gantt" && (
            <GanttLive key={`${clock.date}|${shift}`} date={clock.date} shift={shift} rows={rows} tables={gridTables} rooms={openRooms} cfg={{ duration: settings.duration, buffer: settings.buffer }}
              range={settings.shifts[shift]} nowMin={context.nowMin} canDrag={false} lockPolicy={settings.ganttLockPolicy} restaurantId={restaurantId}
              onChanged={() => qc.invalidateQueries({ queryKey: ["reservations"] })}
              onNew={(time, tableId) => setBooking({ time, tableId })} onEdit={(r) => setBooking({ time: r.time, reservation: r })}
              onWalkin={(id) => { const t = tables.find((x) => x.id === id); setPick(id); setPeople(Math.min(Math.max(t?.coperti_comodi ?? t?.seats ?? 2, 1), 8)); window.scrollTo(0, 0); }} />
          )}
          {salaMode === "grid" && <div style={S.grid}>
            {gridTables.map((t) => {
              const lt = isNow ? liteTableState(t.id, rows, clock.minutes, settings, releaseMin) : { state: liveTableState(t.id, rows, 0, settings), next: nextArrivalOn(t.id, rows, 0) };
              const st = lt.state;
              const can = !busy;
              const onTap = () => {
                if (!isNow) { const r = rows.find((r) => !r.no_show && r.table_ids.includes(t.id)); setBooking(r ? { time: r.time, reservation: r } : { time: settings.shifts[shift].from, tableId: t.id }); return; }
                if (st.kind === "free") { setPick(t.id); setPeople(Math.min(Math.max(t.coperti_comodi ?? t.seats, 1), 8)); } else void tapTable(st);
              };
              return (
                <div key={t.id} role={can ? "button" : undefined} onClick={can ? onTap : undefined} style={{ ...TILE[st.kind === "incoming" && st.phase !== "soon" ? st.phase : st.kind], outline: pick === t.id ? "4px solid #111" : undefined, width: 120, minHeight: 82, margin: "0 8px 8px 0", padding: 6, borderRadius: 6, boxSizing: "border-box" }}>
                  <div style={{ fontWeight: "bold", fontSize: 20 }}>{t.name} <span style={{ fontSize: 14, fontWeight: "normal" }}>({t.seats})</span></div>
                  <div style={{ fontSize: 14 }}>{st.kind === "free" ? "Libero" : st.kind === "seated" ? st.res.name + " · " + st.res.people + " pax" : st.res.name + " " + st.at.slice(0, 5)}</div>
                  {st.kind === "incoming" && st.phase !== "soon" && <div style={{ fontSize: 14, fontWeight: "bold", color: st.phase === "overdue" ? "#5b21b6" : "#9a3412" }}>{st.phase === "overdue" ? "NON ARRIVATO" : "Ritardo"} {st.lateMin} min{st.phase === "overdue" && st.res.phone ? " · " + st.res.phone : ""}</div>}
                  {lt.next && st.kind !== "incoming" && <div style={{ borderTop: "2px dashed #a11", marginTop: 4, paddingTop: 3, fontSize: 14, background: "#ffe9b8" }}>Prossimo: {lt.next.time.slice(0, 5)} {lt.next.name}</div>}
                </div>
              );
            })}
          </div>}
        </>
      )}
    </div>
  );
}
