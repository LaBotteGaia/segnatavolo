import { describe, expect, it } from "vitest";
import { compactNames, fitHint, ganttSheet, slotLoad } from "@/lib/gantt-sheet";

const rooms = [{ id: "int", name: "Sala" }, { id: "est", name: "Lastrone" }];
const t = (id: string, room_id: string, seats = 2) => ({ id, name: id, room_id, seats });
const tables = [t("1", "int"), t("2", "int"), t("3", "int"), t("4", "int", 4), t("21", "est"), t("22", "est"), t("A", "est")];
const cfg = { duration: 90, buffer: 15 };
const axis = { start: 19 * 60, end: 23 * 60 + 30, lastArrival: 22 * 60 };
const res = (id: string, time: string, table_ids: string[], extra: object = {}) => ({ id, name: id, people: 2, time, table_ids, ...extra });
const tableRow = (rows: ReturnType<typeof res>[], id: string, compact = false) => {
  const row = ganttSheet(tables, rooms, rows, axis, cfg, compact).flatMap((g) => g.rows).find((x) => x.kind === "table" && x.table.id === id);
  if (!row || row.kind !== "table") throw new Error("riga mancante");
  return row;
};

describe("Foglio di Sala Gantt", () => {
  it("accorpa numeri e lettere consecutivi dei tavoli liberi", () => {
    expect(compactNames(["21", "22", "23", "25", "A", "B", "C", "E", "Bancone"])).toBe("21–23, 25, A–C, E, Bancone");
  });
  it("disegna un solo blocco per l'unione di tavoli adiacenti", () => {
    const rows = [res("gruppo", "20:00", ["1", "2", "3"], { people: 6 })];
    expect(tableRow(rows, "1").blocks.map((b) => b.span)).toEqual([3]);
    expect(tableRow(rows, "2").blocks).toEqual([]);
    expect(tableRow(rows, "2").refs).toEqual([]);
  });
  it("mette solo il rimando sul tavolo unito non adiacente", () => {
    const rows = [res("gruppo", "20:00", ["1", "3"]), res("altro", "20:00", ["2"])];
    expect(tableRow(rows, "1").blocks.map((b) => b.span)).toEqual([1]);
    expect(tableRow(rows, "3").refs.map((r) => r.to)).toEqual(["1"]);
  });
  it("etichetta le finestre libere solo con orari o minuti", () => {
    // 20:00 + 60' + 15' = libero dalle 21:15; seconda alle 22:15 → 45 min scrivibili
    const rows = [res("a", "20:00", ["1"], { duration_min: 60 }), res("b", "22:15", ["1"], { duration_min: -1 })];
    expect(tableRow(rows, "1").gaps.map((g) => g.label)).toEqual(["fino 19:45", "45 min"]);
    expect(tableRow([res("c", "19:00", ["1"], { duration_min: 60 })], "1").gaps.map((g) => g.label)).toEqual(["dalle 20:15"]);
  });
  it("lascia senza scritte il tavolo libero e ignora i no-show", () => {
    const row = tableRow([res("assente", "20:00", ["1"], { no_show: true })], "1");
    expect([row.blocks, row.refs, row.gaps]).toEqual([[], [], []]);
  });
  it("riunisce in una riga i tavoli liberi tutto il turno solo se richiesto", () => {
    const rows = [res("a", "20:00", ["1"])];
    const compact = ganttSheet(tables, rooms, rows, axis, cfg, true);
    expect(compact[0]?.rows.map((r) => (r.kind === "free" ? r.label : r.table.id))).toEqual(["1", "2–4"]);
    expect(compact[1]?.rows.map((r) => (r.kind === "free" ? r.label : r.table.id))).toEqual(["21–22, A"]);
    expect(ganttSheet(tables, rooms, rows, axis, cfg, false).flatMap((g) => g.rows)).toHaveLength(7);
  });
  it("conta i coperti di una comitiva unita una volta sola", () => {
    const load = slotLoad([res("gruppo", "20:00", ["1", "2"], { people: 6 })], new Set(["1", "2"]), cfg, 19 * 60, 21 * 60);
    expect(load.map((s) => [s.covers, s.tables])).toEqual([[0, 0], [0, 0], [6, 2], [6, 2]]);
  });
  it("indica i tavoli liberi adatti a una prenotazione da assegnare", () => {
    const busy = [res("a", "20:00", ["4"])];
    expect(fitHint(res("x", "20:30", [], { people: 3 }), tables, busy, cfg)).toBe("solo unendo tavoli");
    expect(fitHint(res("x", "22:00", [], { people: 3 }), tables, busy, cfg)).toBe("liberi: 4");
    expect(fitHint(res("x", "20:30", [], { people: 40 }), tables, busy, cfg)).toBe("nessun tavolo libero");
  });
});
