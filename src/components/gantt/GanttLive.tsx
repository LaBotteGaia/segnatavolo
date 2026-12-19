import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { wallsOf, type Reservation, type Room, type RTable, type Shift } from "@/lib/data";
import { DURATION_PRESETS, fmt, interval, toMin, type RotationCfg } from "@/lib/rotation";
import { ganttSheet } from "@/lib/gantt-sheet";
import { recordLiveEvent } from "@/lib/live-events";
import { LATE_GRACE_MINUTES, LATE_UNANNOUNCED_MINUTES, SOON_MINUTES, liveFreed } from "@/lib/live-floor";
import { applyChanges, editConflict, freeSegments, invertChanges, pendingFits, planChanges, planMove, type LockPolicy, type MovePlan, type SchedChange } from "@/lib/gantt-scheduler";
import type { AssignmentRules } from "@/lib/assignment-rules";
import type { ActiveRule } from "@/lib/custom-rules";

export type GanttLiveProps = {
  date: string; shift: Shift; rows: Reservation[];
  /** Tavoli e sale aperte nel turno, già ordinati sala → numero. */
  tables: RTable[]; rooms: Room[]; cfg: RotationCfg;
  range: { from: string; to: string };
  /** Minuti da mezzanotte se il turno è quello in corso, altrimenti null (niente arrivi/partenze). */
  nowMin: number | null;
  /** Solo versione completa: pressione prolungata e trascinamento. */
  canDrag: boolean; lockPolicy: LockPolicy; restaurantId: string | null;
  onChanged: () => void | Promise<unknown>;
  rules?: AssignmentRules | undefined; customRules?: ActiveRule[] | undefined;
  onWalkin?: ((tableId: string) => void) | undefined; onError?: ((message: string) => void) | undefined;
  onNew?: ((time: string, tableId: string) => void) | undefined;
  onEdit?: ((r: Reservation) => void) | undefined;
};

// Solo stili in linea e CSS semplice: deve funzionare anche sui terminali datati della versione leggera.
const LABEL_W = 74, ROW_H = 46, PPM = 2.6, HOLD_MS = 400;
const BUFFERS = [0, 15, 30];
const KEYFRAMES = "@keyframes glpress{from{width:0}to{width:100%}}@keyframes glshake{0%,100%{transform:translateX(0)}25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}";
const S = {
  wrap: { background: "#fff", color: "#111", fontFamily: "Arial, Helvetica, sans-serif", fontSize: 15, border: "2px solid #111", borderRadius: 6, textAlign: "left" },
  bar: { display: "flex", flexWrap: "wrap", alignItems: "center", padding: "6px 8px", borderBottom: "1px solid #bbb" },
  btn: { fontSize: 15, padding: "9px 12px", margin: "0 6px 6px 0", border: "2px solid #111", background: "#fff", color: "#111", borderRadius: 6 },
  on: { background: "#111", color: "#fff" },
  panel: { position: "sticky", top: 0, zIndex: 8, background: "#fff", borderBottom: "3px solid #111", padding: 8 },
  label: { position: "sticky", left: 0, zIndex: 6, width: LABEL_W, flex: "none", boxSizing: "border-box", background: "#fff", borderRight: "2px solid #111", padding: "0 6px", display: "flex", alignItems: "center", fontWeight: "bold", fontSize: 18, whiteSpace: "nowrap", overflow: "hidden" },
  badge: { fontSize: 13, padding: "3px 8px", margin: "0 6px 6px 0", border: "1px dashed #666", borderRadius: 12, color: "#333" },
} satisfies Record<string, CSSProperties>;

type Sel = { kind: "block"; id: string } | { kind: "gap"; tableId: string; from: number; to: number };
type Ready = Extract<MovePlan, { status: "ready" }>;
type DragUi = { id: string; x: number; y: number; targetId: string | null; plan: MovePlan | null };

/** Gantt interattivo della Sala Live: tempi prima/dopo, modifica rapida, assegnazione e (solo completa) trascinamento. */
export function GanttLive(p: GanttLiveProps) {
  const { cfg, nowMin, restaurantId } = p;
  const [overlay, setOverlay] = useState<SchedChange[] | null>(null);
  const [edits, setEdits] = useState<Record<string, Partial<Reservation>>>({});
  const [sel, setSel] = useState<Sel | null>(null);
  const [banner, setBanner] = useState<Ready | null>(null);
  const [confirmLocks, setConfirmLocks] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [history, setHistory] = useState<SchedChange[][]>([]);
  const [busy, setBusy] = useState(false);
  const [pressing, setPressing] = useState<string | null>(null);
  const [rejected, setRejected] = useState<string | null>(null);
  const [dragUi, setDragUi] = useState<DragUi | null>(null);
  const rowEls = useRef(new Map<string, HTMLDivElement>());
  const drag = useRef<{ id: string; pointerId: number; x: number; y: number; active: boolean; timer: ReturnType<typeof setTimeout> | null; el: HTMLElement } | null>(null);
  const dragLatest = useRef<DragUi | null>(null);
  const suppressClick = useRef(false);

  const edited = p.rows.map((r) => (edits[r.id] ? { ...r, ...edits[r.id] } : r));
  const view = overlay ? applyChanges(edited, overlay) : edited;
  const open = toMin(p.range.from), last = toMin(p.range.to);
  const timed = view.filter((r) => !r.no_show).map((r) => interval(r, cfg)).filter((i) => !isNaN(i.start));
  const start = Math.floor(Math.min(isNaN(open) ? 19 * 60 : open, ...timed.map((i) => i.start)) / 30) * 30;
  const defEnd = Math.ceil(((isNaN(last) ? start + 180 : last) + cfg.duration) / 30) * 30;
  const end = Math.min(24 * 60, Math.max(defEnd, start + 120, ...timed.filter((i) => i.end < 24 * 60).map((i) => Math.ceil(i.free / 30) * 30)));
  const x = (min: number) => (Math.min(Math.max(min, start), end) - start) * PPM;
  const trackW = (end - start) * PPM;
  const groups = ganttSheet(p.tables, p.rooms, view, { start, end, lastArrival: isNaN(last) ? end : last }, cfg, false);
  const pending = view.filter((r) => !r.no_show && !r.table_ids.length).sort((a, b) => a.time.localeCompare(b.time));
  const nameOf = (id: string) => p.tables.find((t) => t.id === id)?.name ?? "?";
  const label = (ids: string[]) => (ids.length ? "T." + ids.map(nameOf).join("+") : "da assegnare");
  const booked = view.filter((r) => !r.no_show).reduce((s, r) => s + r.people, 0);
  const ticks: number[] = [];
  for (let t = start; t < end; t += 30) ticks.push(t);

  const fail = (text: string) => { setMsg({ kind: "error", text }); p.onError?.(text); };
  const planFor = (id: string, targetId: string): MovePlan | null => {
    const res = view.find((r) => r.id === id);
    if (!res) return null;
    return planMove({ res, targetId, tables: p.tables, rooms: p.rooms, reservations: view, cfg, date: p.date, shift: p.shift, lockPolicy: p.lockPolicy, wallsFor: (rid) => wallsOf(p.rooms.find((r) => r.id === rid)), rules: p.rules, customRules: p.customRules });
  };

  /** Salvataggio atomico con anteprima immediata: se il server rifiuta, la vista torna com'era. */
  const commit = async (changes: SchedChange[], okText: string, undo = false) => {
    if (!restaurantId) return fail("Ristorante non disponibile");
    setBusy(true); setOverlay(changes); setBanner(null); setSel(null); setMsg(null);
    const { error } = await supabase.rpc("gantt_apply_changes", {
      _rid: restaurantId, _changes: changes.map((c) => ({ id: c.id, expected: c.from, to: c.to, scomodi: c.scomodi })), _override_locks: changes.some((c) => c.locked),
    });
    if (error) { setOverlay(null); setBusy(false); fail("Modifica annullata: " + error.message); void p.onChanged(); return; }
    try { await p.onChanged(); } finally { setOverlay(null); setBusy(false); }
    setHistory((h) => (undo ? h.slice(0, -1) : [...h, changes]));
    setMsg({ kind: "ok", text: okText });
  };
  const undoLast = () => { const lastChange = history[history.length - 1]; if (lastChange && !busy) void commit(invertChanges(lastChange), "Ultima modifica annullata", true); };

  /** Durata, riallestimento e lucchetto: anteprima immediata e ripristino se il salvataggio fallisce. */
  const patchRes = async (r: Reservation, patch: { duration_min?: number | null; buffer_min?: number | null; tavolo_bloccato?: boolean }, okText: string) => {
    if ("duration_min" in patch || "buffer_min" in patch) {
      const c = editConflict(r, patch, view, cfg);
      if (c) return fail("Non salvato: " + r.name + " si sovrapporrebbe a " + c.name + " delle " + c.time);
    }
    setBusy(true); setMsg(null);
    setEdits((e) => ({ ...e, [r.id]: patch }));
    const { error } = await supabase.from("reservations").update(patch).eq("id", r.id).eq("restaurant_id", restaurantId ?? "");
    if (error) fail("Modifica annullata: " + error.message);
    try { await p.onChanged(); } finally { setEdits((e) => { const next = { ...e }; delete next[r.id]; return next; }); setBusy(false); }
    if (!error) setMsg({ kind: "ok", text: okText });
  };
  const liveEvent = async (r: Reservation, action: "arrival" | "departure") => {
    setBusy(true); setMsg(null);
    try { await recordLiveEvent(restaurantId, r, action); setMsg({ kind: "ok", text: action === "arrival" ? r.name + " segnato arrivato" : label(r.table_ids) + " liberato" }); setSel(null); }
    catch (e) { fail(e instanceof Error ? e.message : "Salvataggio non riuscito"); }
    finally { await p.onChanged(); setBusy(false); }
  };

  const tone = (r: Reservation): CSSProperties => {
    if (r.arrived) return liveFreed(r, nowMin ?? 24 * 60) ? { background: "#e5e7eb", border: "2px solid #6b7280", color: "#374151" } : { background: "#f8d0d0", border: "2px solid #a11" };
    const s = toMin(r.time);
    if (nowMin !== null && !isNaN(s)) {
      const late = nowMin - s;
      if (late > LATE_GRACE_MINUTES) return { background: "#fff", border: "3px dashed #7c3aed" };
      if (late > 0) return { background: "#ffc58a", border: "2px dashed #c2410c" };
      if (-late <= SOON_MINUTES) return { background: "#ffe9b8", border: "2px solid #b26a00" };
    }
    return { background: "#f3f4f6", border: "2px solid #111" };
  };

  // --- Pressione prolungata + trascinamento (solo versione completa) ---
  const stopTouch = useRef((e: TouchEvent) => { e.preventDefault(); });
  const endDrag = () => {
    const d = drag.current;
    if (d?.timer) clearTimeout(d.timer);
    if (d?.active) { try { d.el.releasePointerCapture(d.pointerId); } catch { /* già rilasciato */ } }
    document.removeEventListener("touchmove", stopTouch.current);
    drag.current = null; dragLatest.current = null; setPressing(null); setDragUi(null);
  };
  useEffect(() => endDrag, []); // eslint-disable-line react-hooks/exhaustive-deps
  const rowAt = (y: number): string | null => {
    let found: string | null = null;
    rowEls.current.forEach((el, id) => { const b = el.getBoundingClientRect(); if (y >= b.top && y < b.bottom) found = id; });
    return found;
  };
  const moveDrag = (id: string, cx: number, cy: number) => {
    const targetId = rowAt(cy), prev = dragLatest.current;
    const next: DragUi = { id, x: cx, y: cy, targetId, plan: targetId ? (prev && prev.targetId === targetId ? prev.plan : planFor(id, targetId)) : null };
    dragLatest.current = next; setDragUi(next);
  };
  const onDown = (e: ReactPointerEvent<HTMLElement>, r: Reservation) => {
    if (!p.canDrag || busy || banner || e.button !== 0) return;
    endDrag(); suppressClick.current = false;
    const el = e.currentTarget, pointerId = e.pointerId, cx = e.clientX, cy = e.clientY;
    setPressing(r.id);
    drag.current = { id: r.id, pointerId, x: cx, y: cy, active: false, el, timer: setTimeout(() => {
      const d = drag.current;
      if (!d) return;
      d.active = true; d.timer = null; suppressClick.current = true;
      try { el.setPointerCapture(pointerId); } catch { /* non supportato */ }
      document.addEventListener("touchmove", stopTouch.current, { passive: false });
      try { navigator.vibrate?.(25); } catch { /* niente vibrazione */ }
      setPressing(null); setSel(null); setMsg(null); moveDrag(r.id, d.x, d.y);
    }, HOLD_MS) };
  };
  const onMove = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    if (!d.active) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) endDrag(); else { d.x = e.clientX; d.y = e.clientY; } return; }
    moveDrag(d.id, e.clientX, e.clientY);
  };
  const onUp = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const ui = dragLatest.current, wasActive = d.active, id = d.id;
    endDrag();
    if (!wasActive || !ui?.plan) return;
    const plan = ui.plan;
    if (plan.status === "blocked") { setRejected(id); setTimeout(() => setRejected(null), 450); return fail(plan.reason); }
    if (!plan.union && !plan.displaced.length && !plan.needsConfirm) return void commit([plan.move], plan.move.name + " spostato: " + label(plan.move.from) + " ➔ " + label(plan.move.to));
    setConfirmLocks(false); setBanner(plan);
  };

  const selRes = sel?.kind === "block" ? view.find((r) => r.id === sel.id) : undefined;
  const selTable = sel?.kind === "gap" ? p.tables.find((t) => t.id === sel.tableId) : undefined;
  const dragTargets = dragUi?.plan?.status === "ready" ? dragUi.plan.target : [];
  const dragRes = dragUi ? view.find((r) => r.id === dragUi.id) : undefined;

  return (
    <div data-testid="gantt-live" style={S.wrap}>
      <style>{KEYFRAMES}</style>
      <div style={S.bar}>
        <strong style={{ marginRight: 12, marginBottom: 6 }}>Gantt Live · {booked} coperti</strong>
        {p.canDrag ? <span style={S.badge}>Tieni premuto un blocco e trascinalo su un altro tavolo</span> : <span style={S.badge} title="Per spostare una comitiva usa la versione completa">Sola lettura spostamenti in Lite</span>}
        <span style={S.badge}>{p.lockPolicy === "strict" ? "🔒 Lucchetti: blocco stretto" : "🔒 Lucchetti: spostabili con conferma"}</span>
        {history.length > 0 && <button type="button" disabled={busy} style={S.btn} onClick={undoLast}>↶ Annulla ultima modifica</button>}
      </div>

      {msg && <div data-testid="gl-msg" role={msg.kind === "error" ? "alert" : "status"} style={{ padding: "8px 10px", fontWeight: "bold", borderBottom: "1px solid #bbb", background: msg.kind === "error" ? "#fde2e2" : "#d9f2dd", color: msg.kind === "error" ? "#7f1d1d" : "#14532d" }}>
        {msg.text} <button type="button" style={{ ...S.btn, margin: "0 0 0 8px", padding: "4px 10px" }} onClick={() => setMsg(null)}>OK</button>
      </div>}

      {banner && (
        <div data-testid="gl-banner" role="alertdialog" aria-label="Proposta di riorganizzazione" style={{ ...S.panel, background: "#fff8e1" }}>
          <div style={{ fontWeight: "bold", fontSize: 17 }}>{banner.move.name} ({banner.move.people}p): {label(banner.move.from)} ➔ {label(banner.move.to)}{banner.union ? " · unione di tavoli" : ""}{banner.move.scomodi ? " · posti stretti" : ""}</div>
          {banner.relayout.map((c) => <div key={c.id}>{c.locked ? "🔒 Bloccato (richiede conferma) · " : ""}{c.name} ({c.people}p): {label(c.from)} ➔ <b>{label(c.to)}</b>{c.scomodi ? " · posti stretti" : ""}</div>)}
          {banner.unplaced.map((r) => <div key={r.id} style={{ color: "#7f1d1d", fontWeight: "bold" }}>{r.tavolo_bloccato ? "🔒 " : ""}{r.name} ({r.people}p, {r.time}): nessun tavolo libero, torna «Da assegnare»</div>)}
          {banner.needsConfirm && (
            <label style={{ display: "block", margin: "6px 0", fontWeight: "bold" }}>
              <input type="checkbox" checked={confirmLocks} onChange={(e) => setConfirmLocks(e.target.checked)} style={{ width: 22, height: 22, verticalAlign: "middle", marginRight: 8 }} />
              🔒 Confermo lo spostamento delle prenotazioni col lucchetto: {banner.lockedNames.join(", ")}
            </label>
          )}
          <div style={{ marginTop: 8 }}>
            <button type="button" disabled={busy || (banner.needsConfirm && !confirmLocks)} style={{ ...S.btn, ...S.on }} onClick={() => void commit(planChanges(banner, "all"), "Riorganizzazione applicata")}>{banner.displaced.length ? "Applica riorganizzazione" : "Applica spostamento"}</button>
            {banner.displaced.length > 0 && <button type="button" disabled={busy || (banner.needsConfirm && !confirmLocks)} style={S.btn} title="Gli altri tornano «Da assegnare»" onClick={() => void commit(planChanges(banner, "only"), "Spostato solo " + banner.move.name + ": gli altri sono «Da assegnare»")}>Solo questo tavolo (gli altri «Da assegnare»)</button>}
            <button type="button" style={S.btn} onClick={() => setBanner(null)}>Annulla</button>
          </div>
        </div>
      )}

      {selRes && !banner && (() => {
        const r = selRes, it = interval(r, cfg), dur = r.duration_min ?? cfg.duration, buf = r.buffer_min ?? cfg.buffer;
        const freed = r.arrived && liveFreed(r, nowMin ?? 24 * 60);
        return (
          <div data-testid="gl-panel" style={S.panel}>
            <div style={{ fontWeight: "bold", fontSize: 17 }}>{r.tavolo_bloccato ? "🔒 " : ""}{r.time} {r.name} · {r.people}p · {label(r.table_ids)} · fino {dur < 0 ? "fine serata" : fmt(it.end)}{dur >= 0 ? " (libero dalle " + fmt(it.free) + ")" : ""}</div>
            {r.notes ? <div style={{ fontSize: 14 }}>{r.notes}</div> : null}
            {p.onEdit && <button type="button" style={S.btn} disabled={busy} onClick={() => p.onEdit?.(r)}>Modifica prenotazione</button>}
            {nowMin !== null && !freed && r.table_ids.length > 0 && <div style={{ marginTop: 6 }}>
              <button type="button" disabled={busy} style={{ ...S.btn, ...S.on }} onClick={() => void liveEvent(r, r.arrived ? "departure" : "arrival")}>{r.arrived ? "Libera tavolo" : "Segna arrivo"}</button>
            </div>}
            {dur >= 0 && <div style={{ marginTop: 6 }}>
              <span style={{ marginRight: 8 }}>Durata</span>
              <button type="button" disabled={busy || dur <= 30} style={S.btn} aria-label="Accorcia di 15 minuti" onClick={() => void patchRes(r, { duration_min: dur - 15 }, "Durata di " + r.name + ": " + (dur - 15) + " min")}>−15</button>
              {DURATION_PRESETS.map((d) => <button key={d} type="button" disabled={busy} aria-pressed={dur === d} style={{ ...S.btn, ...(dur === d ? S.on : {}) }} onClick={() => void patchRes(r, { duration_min: d }, "Durata di " + r.name + ": " + d + " min")}>{d}</button>)}
              <button type="button" disabled={busy} style={S.btn} aria-label="Allunga di 15 minuti" onClick={() => void patchRes(r, { duration_min: dur + 15 }, "Durata di " + r.name + ": " + (dur + 15) + " min")}>+15</button>
            </div>}
            <div style={{ marginTop: 2 }}>
              <span style={{ marginRight: 8 }}>Riallestimento</span>
              {BUFFERS.map((b) => <button key={b} type="button" disabled={busy} aria-pressed={buf === b} style={{ ...S.btn, ...(buf === b ? S.on : {}) }} onClick={() => void patchRes(r, { buffer_min: b }, "Riallestimento dopo " + r.name + ": " + b + " min")}>{b} min</button>)}
              <button type="button" disabled={busy} style={S.btn} onClick={() => void patchRes(r, { tavolo_bloccato: !r.tavolo_bloccato }, r.tavolo_bloccato ? r.name + " sbloccato" : r.name + " bloccato col lucchetto")}>{r.tavolo_bloccato ? "🔓 Sblocca" : "🔒 Blocca tavolo"}</button>
              <button type="button" style={S.btn} onClick={() => setSel(null)}>Chiudi</button>
            </div>
          </div>
        );
      })()}

      {sel?.kind === "gap" && selTable && !banner && (() => {
        const fits = pendingFits(selTable, sel, view, cfg);
        const onTable = view.filter((r) => !r.no_show && r.table_ids.includes(selTable.id)).map((r) => ({ r, i: interval(r, cfg) })).filter((v) => !isNaN(v.i.start));
        const before = onTable.filter((v) => v.i.free <= sel.from).sort((a, b) => b.i.free - a.i.free)[0];
        const after = onTable.filter((v) => v.i.start >= sel.to).sort((a, b) => a.i.start - b.i.start)[0];
        const nowInside = nowMin !== null && nowMin >= sel.from && nowMin < sel.to;
        return (
          <div data-testid="gl-panel" style={S.panel}>
            <div style={{ fontWeight: "bold", fontSize: 17 }}>T.{selTable.name} ({selTable.seats}p) libero {fmt(sel.from)}–{fmt(sel.to)} · {sel.to - sel.from} min</div>
            <div style={{ marginTop: 6 }}>
              {p.onNew && <button type="button" disabled={busy} style={{ ...S.btn, ...S.on }} onClick={() => p.onNew?.(fmt(sel.from), selTable.id)}>Nuova prenotazione</button>}
              {fits.map((r) => <button key={r.id} type="button" disabled={busy} style={{ ...S.btn, ...S.on }} onClick={() => void commit([{ id: r.id, name: r.name, people: r.people, from: [], to: [selTable.id], scomodi: r.people > (selTable.coperti_comodi ?? selTable.seats), locked: !!r.tavolo_bloccato }], r.name + " assegnato al T." + selTable.name)}>Assegna {r.time} {r.name} {r.people}p</button>)}
              {!fits.length && <span style={{ marginRight: 10 }}>Nessuna prenotazione «Da assegnare» adatta a questa finestra.</span>}
              {nowInside && p.onWalkin && <button type="button" style={S.btn} onClick={() => { const id = selTable.id; setSel(null); p.onWalkin?.(id); }}>Accomoda passante</button>}
            </div>
            <div>
              {before && <button type="button" style={S.btn} onClick={() => setSel({ kind: "block", id: before.r.id })}>Modifica chi precede: {before.r.name} (fino {fmt(before.i.end)})</button>}
              {after && <button type="button" style={S.btn} onClick={() => setSel({ kind: "block", id: after.r.id })}>Modifica chi segue: {after.r.name} ({after.r.time})</button>}
              <button type="button" style={S.btn} onClick={() => setSel(null)}>Chiudi</button>
            </div>
          </div>
        );
      })()}

      {pending.length > 0 && (
        <div style={{ ...S.bar, background: "#fff8e1" }}>
          <strong style={{ marginRight: 8, marginBottom: 6 }}>Da assegnare:</strong>
          {pending.map((r) => <button key={r.id} type="button" style={{ ...S.btn, ...(sel?.kind === "block" && sel.id === r.id ? S.on : {}) }} onClick={() => setSel({ kind: "block", id: r.id })}>{r.time || "—"} {r.name} {r.people}p</button>)}
          <span style={{ fontSize: 13, marginBottom: 6 }}>Tocca uno spazio libero del tavolo per assegnarle.</span>
        </div>
      )}

      <div style={{ overflowX: "auto" }}>
        <div style={{ position: "relative", width: LABEL_W + trackW, minWidth: "100%" }}>
          <div style={{ display: "flex", height: 26, borderBottom: "2px solid #111" }}>
            <div style={{ ...S.label, fontSize: 13 }}>Tavolo</div>
            <div style={{ position: "relative", width: trackW, flex: "none" }}>
              {ticks.map((t) => <span key={t} style={{ position: "absolute", left: x(t) + 3, top: 4, fontSize: 14, fontWeight: t % 60 === 0 ? "bold" : "normal" }}>{fmt(t)}</span>)}
            </div>
          </div>
          {groups.map(({ room, rows: list }) => (
            <div key={room.id} role="group" aria-label={room.name}>
              <div style={{ position: "sticky", left: 0, display: "inline-block", padding: "3px 8px", fontSize: 13, fontWeight: "bold", letterSpacing: 1, textTransform: "uppercase", background: "#111", color: "#fff" }}>{room.name}</div>
              {list.map((row) => row.kind !== "table" ? null : (
                <div key={row.table.id} data-testid="gl-row" data-table={row.table.name} ref={(el) => { if (el) rowEls.current.set(row.table.id, el); else rowEls.current.delete(row.table.id); }}
                  style={{ display: "flex", height: ROW_H, borderBottom: "1px solid #9ca3af", background: dragUi?.targetId === row.table.id && dragUi.plan?.status === "blocked" ? "#fde2e2" : dragTargets.includes(row.table.id) ? (dragUi?.plan?.status === "ready" && dragUi.plan.displaced.length ? "#ffe9b8" : "#d9f2dd") : "#fff" }}>
                  <div style={{ ...S.label, background: "inherit" }}>{row.table.name}<span style={{ fontSize: 13, fontWeight: "normal", marginLeft: 4 }}>{row.table.seats}p</span></div>
                  <div style={{ position: "relative", width: trackW, flex: "none", backgroundImage: `repeating-linear-gradient(to right, #d1d5db 0, #d1d5db 1px, transparent 1px, transparent ${30 * PPM}px)` }}>
                    {freeSegments(row.table.id, view, cfg, { start, end }).map((g) => (
                      <button key={g.from} type="button" data-testid="gl-free" aria-label={`Tavolo ${row.table.name} libero ${fmt(g.from)}–${fmt(g.to)}`} onClick={() => setSel({ kind: "gap", tableId: row.table.id, from: g.from, to: g.to })}
                        style={{ position: "absolute", left: x(g.from), width: x(g.to) - x(g.from), top: 0, height: ROW_H - 1, zIndex: 1, border: sel?.kind === "gap" && sel.tableId === row.table.id && sel.from === g.from ? "3px solid #1b7a2e" : "none", background: "transparent", padding: "2px 4px", textAlign: "left", fontSize: 12, color: "#4b5563", overflow: "hidden", whiteSpace: "nowrap", boxSizing: "border-box" }}>
                        {g.from > start ? "dalle " + fmt(g.from) : g.to < end ? "fino " + fmt(g.to) : ""}{g.from > start && g.to < end ? " · " + (g.to - g.from) + " min" : ""}
                      </button>
                    ))}
                    {row.blocks.map((b) => {
                      const r = b.r, isSel = sel?.kind === "block" && sel.id === r.id, lifted = dragUi?.id === r.id;
                      return [
                        b.free > b.end && <div key={r.id + "-b"} aria-hidden style={{ position: "absolute", left: x(b.end), width: x(b.free) - x(b.end), top: 0, height: ROW_H * b.span - 1, zIndex: 2, pointerEvents: "none", backgroundImage: "repeating-linear-gradient(135deg, #cbd5e1 0, #cbd5e1 2px, transparent 2px, transparent 7px)" }} />,
                        <div key={r.id} data-testid="gl-block" role="button" tabIndex={0} aria-label={`${r.time} ${r.name}, ${r.people} persone, ${label(r.table_ids)}${r.tavolo_bloccato ? ", bloccato col lucchetto" : ""}`}
                          onClick={() => { if (suppressClick.current) { suppressClick.current = false; return; } setSel(isSel ? null : { kind: "block", id: r.id }); }}
                          onKeyDown={(e) => { if (e.key === "Enter") setSel({ kind: "block", id: r.id }); }}
                          onPointerDown={(e) => onDown(e, r)} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={endDrag}
                          onContextMenu={(e) => { if (p.canDrag) e.preventDefault(); }}
                          style={{ position: "absolute", left: x(b.start), width: Math.max(x(b.end) - x(b.start), 24), top: 0, height: ROW_H * b.span - 1, zIndex: lifted ? 5 : 3, boxSizing: "border-box", borderRadius: 4, padding: "2px 5px", overflow: "hidden", lineHeight: 1.2, fontSize: 14, cursor: p.canDrag ? "grab" : "pointer", userSelect: "none", ...tone(r),
                            ...(isSel ? { outline: "3px solid #111", outlineOffset: 1 } : {}), ...(lifted ? { boxShadow: "0 8px 18px rgba(0,0,0,.45)", opacity: 0.85, transform: "scale(1.03)" } : {}), ...(rejected === r.id ? { animation: "glshake .4s" } : {}) }}>
                          <div style={{ fontWeight: "bold", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.tavolo_bloccato ? "🔒 " : ""}{r.arrived ? "✓ " : ""}{r.name}</div>
                          <div style={{ fontSize: 13, whiteSpace: "nowrap" }}>{r.time} · {r.people}p{r.table_ids.length > 1 ? " · " + label(r.table_ids) : ""}</div>
                          {pressing === r.id && <div aria-hidden style={{ position: "absolute", left: 0, bottom: 0, height: 5, background: "#111", animation: `glpress ${HOLD_MS}ms linear forwards` }} />}
                        </div>,
                      ];
                    })}
                    {row.refs.map((ref) => <div key={ref.r.id} style={{ position: "absolute", left: x(ref.start), width: x(ref.end) - x(ref.start), top: 8, height: ROW_H - 17, zIndex: 2, boxSizing: "border-box", border: "1px dashed #111", background: "#fff", padding: "0 5px", fontSize: 13, lineHeight: (ROW_H - 19) + "px", whiteSpace: "nowrap", overflow: "hidden" }}>↳ unito a {ref.to} · {ref.r.name}</div>)}
                  </div>
                </div>
              ))}
            </div>
          ))}
          {nowMin !== null && nowMin >= start && nowMin <= end && <div aria-hidden data-testid="gl-now" style={{ position: "absolute", left: LABEL_W + x(nowMin), top: 0, bottom: 0, width: 0, borderLeft: "2px solid #dc2626", zIndex: 4, pointerEvents: "none" }} />}
        </div>
      </div>
      {!groups.length && <p style={{ padding: 12 }}>Nessuna sala aperta in questo turno.</p>}
      <div style={{ padding: "6px 8px", fontSize: 13, borderTop: "1px solid #bbb" }}>Grigio chiaro: prenotato · Ambra: in arrivo · Arancio tratteggiato: ritardo · Viola tratteggiato: non arrivato oltre {LATE_GRACE_MINUTES} min (fino a {LATE_GRACE_MINUTES + LATE_UNANNOUNCED_MINUTES}) · Rosso: seduto · Grigio: liberato · Righe oblique: riallestimento · Linea rossa: adesso</div>

      {dragUi && dragRes && (
        <div aria-live="polite" style={{ position: "fixed", left: Math.max(8, dragUi.x + 14), top: Math.max(8, dragUi.y - 46), zIndex: 100, pointerEvents: "none", padding: "6px 10px", borderRadius: 6, fontWeight: "bold", fontSize: 15, color: "#fff", background: !dragUi.plan ? "#374151" : dragUi.plan.status === "blocked" ? "#b91c1c" : dragUi.plan.displaced.length ? "#b45309" : "#15803d", maxWidth: 320 }}>
          {!dragUi.plan ? dragRes.name + " " + dragRes.people + "p" : dragUi.plan.status === "blocked" ? dragUi.plan.reason : dragRes.name + " " + dragRes.people + "p ➔ " + label(dragUi.plan.target) + (dragUi.plan.displaced.length ? " · sposta " + dragUi.plan.displaced.map((o) => o.name).join(", ") : "")}
        </div>
      )}
    </div>
  );
}
