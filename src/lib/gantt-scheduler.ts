/** Motore del Gantt Live: spostamenti, unioni, lucchetti e riorganizzazione. Logica pura (testata), nessuna interfaccia. */
import { interval, type RotationCfg } from "./rotation";
import { calculateBestTableAssignment, type AssignmentTable } from "./allocation";
import { canJoin } from "./data";
import type { ActiveRule } from "./custom-rules";
import type { AssignmentRules } from "./assignment-rules";

/** strict: le prenotazioni col lucchetto non si toccano. confirm_override: si possono spostare solo dopo conferma esplicita. */
export type LockPolicy = "strict" | "confirm_override";
export const DEFAULT_LOCK_POLICY: LockPolicy = "strict";
export const normalizeLockPolicy = (v: unknown): LockPolicy => (v === "confirm_override" ? "confirm_override" : "strict");

export type SchedRes = {
  id: string; name: string; people: number; time: string; table_ids: string[];
  outside?: boolean; duration_min?: number | null; buffer_min?: number | null; no_show?: boolean; tavolo_bloccato?: boolean | null; notes?: string | null;
};
type RoomLite = { id: string; environment?: string | null; open_days?: number[] | null; closed_periods?: unknown; closed_shifts?: string[] | null };
export type SchedChange = { id: string; name: string; people: number; from: string[]; to: string[]; scomodi: boolean; locked: boolean };
export type MovePlan =
  | { status: "blocked"; reason: string }
  | {
      status: "ready"; target: string[]; union: boolean; move: SchedChange;
      /** Prenotazioni che occupano la destinazione in quell'orario. */
      displaced: SchedRes[];
      /** Nuovo tavolo proposto per chi viene spostato di conseguenza. */
      relayout: SchedChange[];
      /** Chi non trova posto: tornerebbe "Da assegnare". */
      unplaced: SchedRes[];
      /** Vero se sono coinvolti lucchetti: serve la conferma esplicita dell'operatore. */
      needsConfirm: boolean; lockedNames: string[];
    };

const comfort = (t: AssignmentTable) => t.coperti_comodi ?? t.seats;
const maxSeats = (t: AssignmentTable) => Math.max(comfort(t), t.coperti_max ?? t.seats);
const live = (r: SchedRes) => !r.no_show;

/** Due prenotazioni non possono condividere un tavolo se gli intervalli (riallestimento incluso) si toccano o se una è senza orario. */
export function clash(a: SchedRes, b: SchedRes, cfg: RotationCfg): boolean {
  const x = interval(a, cfg), y = interval(b, cfg);
  if (isNaN(x.start) || isNaN(y.start)) return true;
  return x.start < y.free && y.start < x.free;
}

/** Prima coppia di prenotazioni sovrapposte sullo stesso tavolo, se esiste. */
export function firstOverlap<R extends SchedRes>(rows: readonly R[], cfg: RotationCfg): [R, R] | null {
  const on = rows.filter((r) => live(r) && r.table_ids.length);
  for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) {
    const a = on[i], b = on[j];
    if (a && b && a.table_ids.some((t) => b.table_ids.includes(t)) && clash(a, b, cfg)) return [a, b];
  }
  return null;
}

export type MoveParams = {
  res: SchedRes; targetId: string;
  /** Tavoli delle sale aperte, già nell'ordine sala → numero. */
  tables: AssignmentTable[]; rooms: RoomLite[]; reservations: SchedRes[];
  cfg: RotationCfg; date: string; shift: string; lockPolicy: LockPolicy;
  wallsFor: (roomId: string) => string[]; rules?: AssignmentRules | undefined; customRules?: ActiveRule[] | undefined;
};

/** Tavoli di destinazione: il tavolo scelto, allargato ai vicini unibili finché la comitiva ci sta. */
export function targetTables(p: Pick<MoveParams, "res" | "targetId" | "tables" | "reservations" | "cfg" | "wallsFor">): AssignmentTable[] | null {
  const t = p.tables.find((x) => x.id === p.targetId);
  if (!t) return null;
  if (maxSeats(t) >= p.res.people) return [t];
  if (t.accoppiabile === false) return null;
  const room = p.tables.filter((x) => x.room_id === t.room_id);
  const at = room.indexOf(t);
  const near = room.filter((x) => x !== t).sort((a, b) => Math.abs(room.indexOf(a) - at) - Math.abs(room.indexOf(b) - at) || room.indexOf(b) - room.indexOf(a));
  const freeFor = (x: AssignmentTable) => !p.reservations.some((o) => live(o) && o.id !== p.res.id && o.table_ids.includes(x.id) && clash(o, p.res, p.cfg));
  const set = [t];
  const seats = () => set.reduce((s, x) => s + maxSeats(x), 0);
  // Prima i vicini liberi in quell'orario, poi anche quelli occupati (che entreranno nella riorganizzazione).
  for (const pass of [true, false]) {
    for (let grew = true; grew && seats() < p.res.people; ) {
      grew = false;
      for (const x of near) {
        if (set.includes(x) || (pass && !freeFor(x)) || !set.some((y) => canJoin(x, y, p.wallsFor))) continue;
        set.push(x); grew = true;
        if (seats() >= p.res.people) break;
      }
    }
    if (seats() >= p.res.people) break;
  }
  if (seats() < p.res.people) return null;
  return set.sort((a, b) => p.tables.indexOf(a) - p.tables.indexOf(b));
}

/** Proposta per lo spostamento di una prenotazione su un tavolo: mai sovrapposizioni, mai lucchetti mossi di nascosto. */
export function planMove(p: MoveParams): MovePlan {
  const { res, cfg } = p;
  const nameOf = (id: string) => p.tables.find((t) => t.id === id)?.name ?? "?";
  if (isNaN(interval(res, cfg).start)) return { status: "blocked", reason: `${res.name || "La prenotazione"} non ha un orario: impostalo prima di spostarla` };
  if (res.table_ids.includes(p.targetId)) return { status: "blocked", reason: `${res.name || "La comitiva"} è già al T.${nameOf(p.targetId)}` };
  if (res.tavolo_bloccato && p.lockPolicy === "strict") return { status: "blocked", reason: `🔒 ${res.name || "La prenotazione"} è bloccata col lucchetto: sbloccala per spostarla` };
  const set = targetTables(p);
  if (!set) return { status: "blocked", reason: `Il T.${nameOf(p.targetId)} non basta per ${res.people} persone, nemmeno unendo i tavoli vicini` };
  const target = set.map((t) => t.id);
  const displaced = p.reservations.filter((o) => live(o) && o.id !== res.id && o.table_ids.some((id) => target.includes(id)) && clash(o, res, cfg));
  const lockedOnes = displaced.filter((o) => o.tavolo_bloccato);
  if (lockedOnes.length && p.lockPolicy === "strict") return { status: "blocked", reason: `🔒 T.${target.map(nameOf).join("+")} occupato da ${lockedOnes.map((o) => o.name).join(", ")} con lucchetto: non si sposta` };
  const moved: SchedRes = { ...res, table_ids: target };
  const placed: SchedRes[] = [...p.reservations.filter((o) => o.id !== res.id && !displaced.includes(o)), moved];
  const relayout: SchedChange[] = [], unplaced: SchedRes[] = [];
  for (const o of [...displaced].sort((a, b) => b.people - a.people || a.time.localeCompare(b.time))) {
    const pick = calculateBestTableAssignment({
      people: o.people, date: p.date, shift: p.shift, time: o.time, tables: p.tables, rooms: p.rooms, others: placed, cfg, wallsFor: p.wallsFor,
      me: o, outside: o.outside, notes: o.notes ?? undefined, customRules: p.customRules, ...(p.rules ? { rules: p.rules } : {}),
    });
    if (!pick) { unplaced.push(o); continue; }
    placed.push({ ...o, table_ids: pick.ids });
    relayout.push({ id: o.id, name: o.name, people: o.people, from: o.table_ids, to: pick.ids, scomodi: pick.ha_posti_scomodi, locked: !!o.tavolo_bloccato });
  }
  return {
    status: "ready", target, union: target.length > 1, displaced, relayout, unplaced,
    move: { id: res.id, name: res.name, people: res.people, from: res.table_ids, to: target, scomodi: res.people > set.reduce((s, t) => s + comfort(t), 0), locked: !!res.tavolo_bloccato },
    needsConfirm: !!res.tavolo_bloccato || lockedOnes.length > 0,
    lockedNames: [...(res.tavolo_bloccato ? [res.name] : []), ...lockedOnes.map((o) => o.name)],
  };
}

/** Modifiche da salvare: "all" applica anche la riorganizzazione, "only" sposta solo la comitiva e rimette gli altri "Da assegnare". */
export function planChanges(plan: Extract<MovePlan, { status: "ready" }>, mode: "all" | "only"): SchedChange[] {
  const out = (o: SchedRes): SchedChange => ({ id: o.id, name: o.name, people: o.people, from: o.table_ids, to: [], scomodi: false, locked: !!o.tavolo_bloccato });
  return mode === "all" ? [plan.move, ...plan.relayout, ...plan.unplaced.map(out)] : [plan.move, ...plan.displaced.map(out)];
}
export const invertChanges = (changes: readonly SchedChange[]): SchedChange[] => changes.map((c) => ({ ...c, from: c.to, to: c.from }));
/** Anteprima ottimistica: le stesse righe con i tavoli delle modifiche. */
export function applyChanges<R extends { id: string; table_ids: string[] }>(rows: readonly R[], changes: readonly Pick<SchedChange, "id" | "to">[]): R[] {
  const by = new Map(changes.map((c) => [c.id, c.to]));
  return rows.map((r) => (by.has(r.id) ? { ...r, table_ids: by.get(r.id) ?? [] } : r));
}

/** Finestre libere di un tavolo sull'asse, al netto del riallestimento; vuoto se una prenotazione è senza orario. */
export function freeSegments(tableId: string, rows: readonly SchedRes[], cfg: RotationCfg, axis: { start: number; end: number }, min = 15): { from: number; to: number }[] {
  const its = rows.filter((r) => live(r) && r.table_ids.includes(tableId)).map((r) => interval(r, cfg));
  if (its.some((i) => isNaN(i.start))) return [];
  const out: { from: number; to: number }[] = [];
  let cursor = axis.start;
  for (const i of its.sort((a, b) => a.start - b.start)) {
    if (i.start - cursor >= min) out.push({ from: cursor, to: Math.min(i.start, axis.end) });
    cursor = Math.max(cursor, i.free);
  }
  if (axis.end - cursor >= min) out.push({ from: cursor, to: axis.end });
  return out;
}

/** Prenotazioni "Da assegnare" che possono sedersi su quel tavolo in quella finestra, in ordine di orario. */
export function pendingFits<R extends SchedRes>(table: AssignmentTable, gap: { from: number; to: number }, rows: readonly R[], cfg: RotationCfg): R[] {
  return rows.filter((r) => {
    if (!live(r) || r.table_ids.length || r.people > maxSeats(table)) return false;
    const me = interval(r, cfg);
    if (isNaN(me.start) || me.start < gap.from || me.start >= gap.to) return false;
    return !rows.some((o) => live(o) && o.id !== r.id && o.table_ids.includes(table.id) && clash(o, r, cfg));
  }).sort((a, b) => a.time.localeCompare(b.time));
}

/** Cambiando durata o riallestimento: la prima prenotazione che finirebbe sovrapposta sugli stessi tavoli, altrimenti null. */
export function editConflict<R extends SchedRes>(res: R, patch: { duration_min?: number | null; buffer_min?: number | null }, rows: readonly R[], cfg: RotationCfg): R | null {
  const next = { ...res, ...patch };
  return rows.find((o) => live(o) && o.id !== res.id && o.table_ids.some((t) => res.table_ids.includes(t)) && clash(o, next, cfg)) ?? null;
}
