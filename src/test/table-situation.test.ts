import { describe, expect, it } from "vitest";
import { tableSituation } from "@/lib/service-sheet";

const rooms = [{ id: "int", name: "Interno" }, { id: "deh", name: "Dehors" }];
const tables = [
  { id: "d1", name: "20", room_id: "deh" },
  { id: "t10", name: "10", room_id: "int" },
  { id: "t2", name: "2", room_id: "int" },
];
const cfg = { duration: 90, buffer: 15 };
const open = 12 * 60, last = 14 * 60 + 30; // Pranzo 12:00–14:30
const res = (id: string, time: string, table_ids: string[], extra: object = {}) => ({ id, name: id, people: 2, time, table_ids, ...extra });
const linesOf = (rows: ReturnType<typeof res>[], tableId: string) =>
  tableSituation(tables, rooms, rows, open, last, cfg).flatMap((g) => g.tables).find((t) => t.table.id === tableId)!.lines
    .map((l) => (l.kind === "blank" ? `[${l.label}]` : `${l.from}-${l.to} ${l.r.id}`));

describe("Foglio Situazione Tavoli", () => {
  it("ordina per sala e poi per numero di tavolo", () => {
    const out = tableSituation(tables, rooms, [], open, last, cfg);
    expect(out.map((g) => g.room.name)).toEqual(["Interno", "Dehors"]);
    expect(out.flatMap((g) => g.tables.map((t) => t.table.name))).toEqual(["2", "10", "20"]);
  });
  it("lascia il tavolo libero tutto il turno con una riga bianca senza scritte", () => {
    expect(linesOf([], "t2")).toEqual(["[]"]);
  });
  it("mostra il tempo disponibile prima e dopo la prenotazione", () => {
    // 13:00 + 90' = 14:30 seduti, libero dalle 14:45 (oltre l'ultimo arrivo 14:30): nessuna riga dopo
    expect(linesOf([res("rossi", "13:00", ["t2"])], "t2")).toEqual(["[fino 12:45]", "13:00-14:30 rossi"]);
    expect(linesOf([res("verdi", "12:00", ["t2"], { duration_min: 60 })], "t2")).toEqual(["12:00-13:00 verdi", "[dalle 13:15]"]);
  });
  it("mostra la fascia libera tra due prenotazioni solo se di almeno 30 minuti", () => {
    const first = res("a", "12:00", ["t2"], { duration_min: 45 }); // libero dalle 13:00
    expect(linesOf([first, res("b", "13:45", ["t2"], { duration_min: -1 })], "t2")).toEqual(["12:00-12:45 a", "[13:00–13:30]", "13:45-fine b"]);
    expect(linesOf([first, res("b", "13:30", ["t2"], { duration_min: -1 })], "t2")).toEqual(["12:00-12:45 a", "13:30-fine b"]);
  });
  it("ignora i no-show e riporta le comitive su ogni tavolo unito", () => {
    expect(linesOf([res("assente", "13:00", ["t2"], { no_show: true })], "t2")).toEqual(["[]"]);
    const joined = [res("gruppo", "12:00", ["t2", "t10"], { duration_min: -1 })];
    expect(linesOf(joined, "t2")).toEqual(["12:00-fine gruppo"]);
    expect(linesOf(joined, "t10")).toEqual(["12:00-fine gruppo"]);
  });
});
