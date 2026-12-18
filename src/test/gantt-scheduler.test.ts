import { describe, expect, it } from "vitest";
import { applyChanges, editConflict, firstOverlap, freeSegments, invertChanges, normalizeLockPolicy, pendingFits, planChanges, planMove, targetTables, type MoveParams, type SchedRes } from "@/lib/gantt-scheduler";

const cfg = { duration: 90, buffer: 15 };
const table = (id: string, x: number, seats = 4, extra: Record<string, unknown> = {}) => ({ id, name: id, seats, x, y: 0, room_id: "sala", no_join: [] as string[], allow_extras: false, coperti_comodi: seats, coperti_max: seats, ...extra });
const tables = [table("1", 0, 2), table("5", 1), table("6", 2), table("7", 3), table("8", 4)];
const rooms = [{ id: "sala", environment: "interno" }];
const res = (id: string, time: string, people: number, table_ids: string[], extra: Partial<SchedRes> = {}): SchedRes => ({ id, name: id, people, time, table_ids, ...extra });
const params = (r: SchedRes, targetId: string, reservations: SchedRes[], extra: Partial<MoveParams> = {}): MoveParams => ({
  res: r, targetId, tables, rooms, reservations, cfg, date: "2026-12-18", shift: "sera", lockPolicy: "strict", wallsFor: () => [], ...extra,
});
const ready = (p: MoveParams) => { const plan = planMove(p); if (plan.status !== "ready") throw new Error(plan.reason); return plan; };

describe("gantt scheduler", () => {
  it("sposta su un tavolo libero senza coinvolgere nessuno", () => {
    const a = res("Anna", "20:00", 3, ["5"]);
    const plan = ready(params(a, "7", [a]));
    expect(plan.target).toEqual(["7"]);
    expect(plan.union).toBe(false);
    expect(plan.displaced).toEqual([]);
    expect(plan.needsConfirm).toBe(false);
  });

  it("propone l'unione con i tavoli vicini quando il tavolo non basta", () => {
    const g = res("Gori", "20:00", 10, ["1"]);
    const set = targetTables(params(g, "6", [g]));
    expect(set?.map((t) => t.id)).toEqual(["5", "6", "7"]);
    expect(ready(params(g, "6", [g])).union).toBe(true);
  });

  it("rifiuta quando nemmeno l'unione basta o il tavolo non è unibile", () => {
    const big = res("Banchetto", "20:00", 40, []);
    expect(planMove(params(big, "5", [big])).status).toBe("blocked");
    const solo = [table("9", 0, 2, { accoppiabile: false }), table("10", 1)];
    expect(targetTables({ ...params(res("x", "20:00", 4, []), "9", []), tables: solo })).toBeNull();
  });

  it("riorganizza chi occupa la destinazione senza mai sovrapporre", () => {
    const a = res("Anna", "20:00", 4, ["5"]), b = res("Bruno", "20:30", 4, ["7"]), c = res("Carla", "22:30", 2, ["7"]);
    const rows = [a, b, c];
    const plan = ready(params(a, "7", rows));
    expect(plan.displaced.map((r) => r.id)).toEqual(["Bruno"]);
    expect(plan.relayout).toHaveLength(1);
    expect(plan.relayout[0]?.to).not.toContain("7");
    expect(firstOverlap(applyChanges(rows, planChanges(plan, "all")), cfg)).toBeNull();
    const only = applyChanges(rows, planChanges(plan, "only"));
    expect(only.find((r) => r.id === "Bruno")?.table_ids).toEqual([]);
    expect(only.find((r) => r.id === "Carla")?.table_ids).toEqual(["7"]);
    expect(firstOverlap(only, cfg)).toBeNull();
  });

  it("lascia da assegnare chi non trova posto nella riorganizzazione", () => {
    const two = [table("5", 0), table("6", 1)];
    const a = res("Anna", "20:00", 4, ["5"]), b = res("Bruno", "20:00", 4, ["6"]), x = res("Extra", "20:00", 4, []);
    const plan = ready({ ...params(x, "6", [a, b, x]), tables: two });
    expect(plan.unplaced.map((r) => r.id)).toEqual(["Bruno"]);
    expect(applyChanges([a, b, x], planChanges(plan, "all")).find((r) => r.id === "Bruno")?.table_ids).toEqual([]);
  });

  it("lucchetto in modalità stretta: non sposta né la prenotazione bloccata né chi è bloccato sulla destinazione", () => {
    const locked = res("Vip", "20:00", 4, ["5"], { tavolo_bloccato: true }), a = res("Anna", "20:00", 4, ["6"]);
    expect(planMove(params(locked, "7", [locked, a])).status).toBe("blocked");
    const onTarget = planMove(params(a, "5", [locked, a]));
    expect(onTarget.status).toBe("blocked");
    expect(onTarget.status === "blocked" && onTarget.reason).toContain("Vip");
  });

  it("lucchetto con doppia conferma: propone ma richiede la conferma esplicita", () => {
    const locked = res("Vip", "20:00", 4, ["5"], { tavolo_bloccato: true }), a = res("Anna", "20:00", 4, ["6"]);
    const plan = ready(params(a, "5", [locked, a], { lockPolicy: "confirm_override" }));
    expect(plan.needsConfirm).toBe(true);
    expect(plan.lockedNames).toEqual(["Vip"]);
    expect(plan.relayout[0]?.locked).toBe(true);
    expect(ready(params(locked, "7", [locked, a], { lockPolicy: "confirm_override" })).needsConfirm).toBe(true);
    expect(normalizeLockPolicy("altro")).toBe("strict");
  });

  it("un tavolo occupato in un altro orario non è un conflitto e i no-show non occupano", () => {
    const a = res("Anna", "19:30", 4, ["5"]), late = res("Tardi", "21:30", 4, ["7"]), ns = res("Assente", "19:30", 4, ["7"], { no_show: true });
    expect(ready(params(a, "7", [a, late, ns])).displaced).toEqual([]);
  });

  it("annulla riporta esattamente ai tavoli di partenza", () => {
    const a = res("Anna", "20:00", 4, ["5"]), b = res("Bruno", "20:30", 4, ["7"]);
    const rows = [a, b], changes = planChanges(ready(params(a, "7", rows)), "all");
    expect(applyChanges(applyChanges(rows, changes), invertChanges(changes))).toEqual(rows);
  });

  it("finestre libere al netto del riallestimento e prenotazioni in attesa che ci stanno", () => {
    const rows = [res("Anna", "20:00", 4, ["5"]), res("Lorenzo", "19:45", 3, []), res("Tanti", "22:00", 9, []), res("Dopo", "22:00", 2, [])];
    expect(freeSegments("5", rows, cfg, { start: 1140, end: 1410 })).toEqual([{ from: 1140, to: 1200 }, { from: 1305, to: 1410 }]);
    const five = tables[1];
    if (!five) throw new Error("fixture");
    expect(pendingFits(five, { from: 1305, to: 1410 }, rows, cfg).map((r) => r.id)).toEqual(["Dopo"]);
    expect(pendingFits(five, { from: 1140, to: 1200 }, rows, cfg)).toEqual([]);
    expect(freeSegments("5", [res("Senza", "", 2, ["5"])], cfg, { start: 1140, end: 1410 })).toEqual([]);
  });

  it("blocca l'allungamento di durata che invaderebbe la prenotazione successiva", () => {
    const a = res("Anna", "20:00", 4, ["5"]), b = res("Bruno", "22:00", 4, ["5"]);
    expect(editConflict(a, { duration_min: 120 }, [a, b], cfg)?.id).toBe("Bruno");
    expect(editConflict(a, { duration_min: 105, buffer_min: 15 }, [a, b], cfg)).toBeNull();
    expect(editConflict(a, { duration_min: 120, buffer_min: 0 }, [a, b], cfg)).toBeNull();
  });
});
