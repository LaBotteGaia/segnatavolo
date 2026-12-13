/** Stato live dei tavoli durante il servizio (Modalità Sala Live). Logica pura (testata). */
import { fmt, interval, toMin, type RotationCfg } from "./rotation";
import type { Reservation, RTable } from "./data";

/** Una prenotazione è "in arrivo" se inizia entro questa finestra (minuti). */
export const SOON_MINUTES = 60;
/** Tolleranza per chi è in ritardo di pochi minuti e non è ancora segnato arrivato. */
export const LATE_GRACE_MINUTES = 15;
/** Dopo la tolleranza: ritardo non comunicato, ancora visibile per poter contattare il cliente. */
export const LATE_UNANNOUNCED_MINUTES = 15;

/** Fase dell'attesa: in arrivo, ritardo tollerato (0-15 min), ritardo non comunicato (15-30 min). */
export type LatePhase = "soon" | "late" | "overdue";
export function latePhase(lateMin: number): LatePhase {
  return lateMin <= 0 ? "soon" : lateMin <= LATE_GRACE_MINUTES ? "late" : "overdue";
}

export type LiveRes = Pick<Reservation, "id" | "name" | "people" | "time" | "table_ids" | "arrived" | "notes"> & {
  live_arrived_at?: string | null;
  live_departed_at?: string | null;
  max_stay_until?: string | null;
  duration_min?: number | null;
  buffer_min?: number | null;
  no_show?: boolean;
  phone?: string | null;
};

export type LiveTableState =
  | { kind: "free" }
  | { kind: "seated"; res: LiveRes; sinceMin: number; until: string }
  | { kind: "incoming"; res: LiveRes; at: string; lateMin: number; phase: LatePhase };

/** Stato live di un tavolo all'orario `nowMin` (minuti da mezzanotte): seduto > in arrivo > libero. */
export function liveTableState(tableId: string, rows: LiveRes[], nowMin: number, cfg: RotationCfg, soon: number = SOON_MINUTES): LiveTableState {
  let incoming: { res: LiveRes; at: string; start: number } | null = null;
  for (const r of rows) {
    if (r.no_show || !r.table_ids.includes(tableId)) continue;
    const it = interval(r, cfg);
    if (isNaN(it.start)) continue;
    // Arrivato anche in anticipo (entro la finestra "in arrivo"): il tavolo è già seduto.
    if (r.arrived && nowMin >= it.start - soon && nowMin < it.free && it.free > it.start) {
      return { kind: "seated", res: r, sinceMin: Math.max(0, nowMin - it.start), until: it.free >= 24 * 60 ? "fine serata" : fmt(it.free) };
    }
    if (!r.arrived && it.start >= nowMin - LATE_GRACE_MINUTES - LATE_UNANNOUNCED_MINUTES && it.start <= nowMin + soon) {
      if (!incoming || it.start < incoming.start) incoming = { res: r, at: r.time, start: it.start };
    }
  }
  return incoming ? { kind: "incoming", res: incoming.res, at: incoming.at, lateMin: Math.max(0, nowMin - incoming.start), phase: latePhase(nowMin - incoming.start) } : { kind: "free" };
}

/** Seduta chiusa a mano dalla Sala Live (partenza registrata o tavolo liberato con il tocco). */
export function liveFreed(r: LiveRes, nowMin: number): boolean {
  if (r.live_departed_at) return true;
  const s = toMin(r.time);
  return r.buffer_min === 0 && typeof r.duration_min === "number" && r.duration_min >= 0 && !isNaN(s) && s + r.duration_min <= nowMin;
}

/** Prossimo cliente atteso sul tavolo, senza limite di anticipo e senza includere seduti o no-show. */
export function nextArrivalOn(tableId: string, rows: LiveRes[], fromMin: number): LiveRes | null {
  let next: LiveRes | null = null;
  for (const r of rows) {
    if (r.no_show || r.arrived || !r.table_ids.includes(tableId)) continue;
    const start = toMin(r.time);
    if (!Number.isFinite(start) || start < fromMin) continue;
    if (!next || start < toMin(next.time)) next = r;
  }
  return next;
}

/**
 * Stato per la Sala Live leggera: un tavolo arrivato resta occupato finché non viene liberato a mano,
 * o fino a `releaseMin` (fine servizio + tolleranza), quando tutti i tavoli tornano liberi.
 * `next` è la prossima prenotazione non arrivata sullo stesso tavolo, mostrata sotto l'occupante.
 */
export function liteTableState(tableId: string, rows: LiveRes[], nowMin: number, cfg: RotationCfg, releaseMin: number): { state: LiveTableState; next: LiveRes | null } {
  if (nowMin >= releaseMin) return { state: { kind: "free" }, next: null };
  let seated: LiveRes | null = null;
  for (const r of rows) {
    if (r.no_show || !r.arrived || !r.table_ids.includes(tableId) || liveFreed(r, nowMin)) continue;
    if (isNaN(toMin(r.time))) continue;
    if (!seated || toMin(r.time) > toMin(seated.time)) seated = r;
  }
  if (!seated) {
    const state = liveTableState(tableId, rows, nowMin, cfg);
    return { state, next: state.kind === "free" ? nextArrivalOn(tableId, rows, nowMin) : null };
  }
  const sStart = toMin(seated.time);
  const next = nextArrivalOn(tableId, rows, sStart);
  const it = interval(seated, cfg);
  return { state: { kind: "seated", res: seated, sinceMin: Math.max(0, nowMin - sStart), until: isNaN(it.free) || it.free >= 24 * 60 ? "fine serata" : fmt(it.free) }, next };
}

/** Contatori sintetici della barra superiore: coperti seduti, tavoli liberi, tavoli in arrivo. */
export function liveCounters(tables: Pick<RTable, "id">[], rows: LiveRes[], nowMin: number, cfg: RotationCfg) {
  let seatedCovers = 0, freeTables = 0, incomingTables = 0;
  for (const t of tables) {
    const st = liveTableState(t.id, rows, nowMin, cfg);
    if (st.kind === "seated") seatedCovers += st.res.people;
    else if (st.kind === "incoming") incomingTables++;
    else freeTables++;
  }
  return { seatedCovers, freeTables, incomingTables };
}

/** Elenchi arrivi ordinati per orario; i no-show restano consultabili senza occupare tavoli. */
export function arrivalsLists(rows: LiveRes[]): { incoming: LiveRes[]; seated: LiveRes[]; noShows: LiveRes[] } {
  const ok = rows.filter((r) => !r.no_show);
  return {
    incoming: ok.filter((r) => !r.arrived).sort((a, b) => toMin(a.time) - toMin(b.time)),
    seated: ok.filter((r) => r.arrived).sort((a, b) => toMin(a.time) - toMin(b.time)),
    noShows: rows.filter((r) => r.no_show && !r.arrived).sort((a, b) => toMin(a.time) - toMin(b.time)),
  };
}

/** "Seduti da 45 min" / "Seduti da 1h 20m". */
export function seatedSinceLabel(min: number): string {
  if (min < 60) return `Seduti da ${min} min`;
  return `Seduti da ${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m`;
}

/** Spostamento rapido: sostituisce il tavolo `from` con `to` dentro l'elenco assegnato, preservando le eventuali unioni. */
export function movedTableIds(ids: string[], from: string, to: string): string[] {
  return ids.map((id) => (id === from ? to : id));
}

/** Scambio rapido: inverte i due tavoli tra le due comitive. */
export function swappedTableIds(aIds: string[], bIds: string[], aTable: string, bTable: string): { a: string[]; b: string[] } {
  return { a: movedTableIds(aIds, aTable, bTable), b: movedTableIds(bIds, bTable, aTable) };
}

/** Minuti da mezzanotte di "HH:MM"; NaN se non valido. */
export { toMin };

/* ---------- Incastro con permanenza massima (tavolo prenotato più tardi) ---------- */
/** Margine minimo per proporre la permanenza vincolata. */
export const MIN_LIMITED_STAY = 15;
/** Soglia di allerta del badge "⏳ Max fino alle". */
export const MAX_STAY_ALERT = 15;

/** Prima prenotazione futura (inizio > adesso) su uno qualsiasi dei tavoli indicati. */
export function nextBookingOn(tableIds: string[], rows: LiveRes[], nowMin: number): LiveRes | null {
  let best: LiveRes | null = null;
  for (const r of rows) {
    if (r.no_show || !r.table_ids.some((id) => tableIds.includes(id))) continue;
    const s = toMin(r.time);
    if (isNaN(s) || s <= nowMin) continue;
    if (!best || s < toMin(best.time)) best = r;
  }
  return best;
}

/**
 * Permanenza vincolata: null se la seduta standard (durata + riassetto) sta prima della prossima prenotazione.
 * Altrimenti uscita = prossima − riassetto; `allowed` false se restano meno di 15 minuti.
 */
export function limitedStay(nextStart: number, nowMin: number, cfg: RotationCfg): { untilMin: number; until: string; minutes: number; allowed: boolean } | null {
  if (!Number.isFinite(nextStart)) return null;
  if (cfg.duration >= 0 && nowMin + cfg.duration + cfg.buffer <= nextStart) return null;
  const untilMin = nextStart - cfg.buffer;
  const minutes = untilMin - nowMin;
  return { untilMin, until: fmt(untilMin), minutes, allowed: minutes >= MIN_LIMITED_STAY };
}

/** "1h 30m" / "45 min". */
export function hoursMinutes(min: number): string {
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m`;
}

/** Badge ⏳ per chi ha una permanenza massima; urgent quando mancano meno di 15 minuti. */
export function maxStayBadge(until: string | null | undefined, nowMin: number): { label: string; urgent: boolean } | null {
  const u = toMin(until ?? "");
  if (isNaN(u)) return null;
  const left = Math.max(0, u - nowMin);
  return { label: `⏳ Max fino alle ${until} (${left} min rimanenti)`, urgent: left < MAX_STAY_ALERT };
}

/* ---------- Timer di disponibilità residua sui tavoli liberi ---------- */
/** Sotto questa soglia il tempo non basta per un servizio completo. */
export const IMMINENT_MINUTES = 45;

export type FreeWindow =
  | { kind: "all"; label: string; short: string }
  | { kind: "timer" | "imminent"; minutes: number; next: string; label: string; short: string };

/** Riassetto predefinito per l'Accomoda al Volo quando il locale non l'ha impostato. */
export const DEFAULT_WALKIN_BUFFER = 5;

/** Finestra libera di un tavolo libero adesso: tutto il turno, timer fino all'uscita massima (prossimo arrivo − riassetto) o arrivo imminente (<45 min). */
export function freeWindow(tableId: string, rows: LiveRes[], nowMin: number, buffer: number = DEFAULT_WALKIN_BUFFER): FreeWindow {
  const next = nextBookingOn([tableId], rows, nowMin);
  if (!next) return { kind: "all", label: "🟢 Libero (tutto il turno)", short: "Libero: tutto il turno" };
  const untilMin = toMin(next.time) - buffer;
  const minutes = Math.max(0, untilMin - nowMin);
  if (minutes < IMMINENT_MINUTES) return { kind: "imminent", minutes, next: next.time, label: `⏳ Arrivo imminente alle ${next.time} (${minutes} min rimasti)`, short: `Libero: ${minutes} min` };
  const hm = `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  return { kind: "timer", minutes, next: next.time, label: `⏱️ Libero fino alle ${fmt(untilMin)} (${hm} disponibili)`, short: `Libero: ${hm}` };
}

/** Posti scomodi: coperti oltre i comodi ma entro il massimo (anche se il massimo vale solo in unione). */
export function isScomodo(t: Pick<RTable, "seats" | "coperti_comodi" | "coperti_max">, people: number): boolean {
  const comodi = t.coperti_comodi ?? t.seats, max = Math.max(t.coperti_max ?? comodi, comodi);
  return people > comodi && people <= max;
}

/**
 * Regola unica di capienza per ogni accomodamento al volo (dialog, Sala Live, tavolo liberato):
 * un tavolo più grande dei commensali è sempre ammesso; oltre i comodi serve conferma; oltre il massimo no.
 */
export function walkinFit(t: Pick<RTable, "seats" | "coperti_comodi" | "coperti_max">, people: number): "ok" | "scomodo" | "too_small" {
  const comodi = t.coperti_comodi ?? t.seats, max = Math.max(t.coperti_max ?? t.seats, t.seats, comodi);
  if (people > max) return "too_small";
  return people > comodi ? "scomodo" : "ok";
}

/** Conto alla rovescia verso l'arrivo: tono "late" se in ritardo, "urgent" ≤15 min, "soon" ≤30 min, altrimenti "later". */
export function arrivalCountdown(startMin: number, nowMin: number): { label: string; tone: "late" | "urgent" | "soon" | "later" } | null {
  if (!Number.isFinite(startMin)) return null;
  const d = startMin - nowMin;
  if (d < 0) return { label: `In ritardo di ${hoursMinutes(-d)}`, tone: "late" };
  if (d === 0) return { label: "Arrivo ora", tone: "urgent" };
  return { label: `Arrivo tra ${hoursMinutes(d)}`, tone: d <= 15 ? "urgent" : d <= 30 ? "soon" : "later" };
}

/** Primo tocco su un tavolo in arrivo: segna arrivato e fa partire permanenza e sbarazzo da adesso (allunga la durata del ritardo). */
export function arrivalPatch(r: LiveRes, nowMin: number, cfg: RotationCfg) {
  const start = toMin(r.time);
  const d = r.duration_min ?? cfg.duration;
  if (isNaN(start) || d < 0) return { arrived: true, no_show: false };
  return { arrived: true, no_show: false, duration_min: Math.max(0, nowMin - start) + d };
}

/** Secondo tocco su un tavolo seduto: lo libera subito chiudendo la seduta adesso, senza sbarazzo. */
export function freePatch(r: LiveRes, nowMin: number) {
  const start = toMin(r.time);
  return { duration_min: isNaN(start) ? 0 : Math.max(0, nowMin - start), buffer_min: 0 };
}
