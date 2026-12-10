import { describe, expect, it } from "vitest";
import { liteTableState, type LiveRes } from "@/lib/live-floor";
const cfg = { duration: 90, buffer: 15 };
const r = (p: Partial<LiveRes>): LiveRes => ({ id: "a", name: "Rossi", people: 2, time: "20:00", table_ids: ["t"], arrived: false, notes: "", ...p });
describe("Sala Live leggera", () => {
  it("tavolo arrivato resta occupato oltre la durata standard", () => {
    expect(liteTableState("t", [r({ arrived: true })], 23 * 60, cfg, 24 * 60 + 45).state.kind).toBe("seated");
  });
  it("mostra il prossimo arrivo sotto l'occupante", () => {
    const s = liteTableState("t", [r({ arrived: true }), r({ id: "b", name: "Bianchi", time: "21:30" })], 21 * 60, cfg, 24 * 60);
    expect(s.next?.name).toBe("Bianchi");
  });
  it("liberato a mano torna libero", () => {
    expect(liteTableState("t", [r({ arrived: true, duration_min: 30, buffer_min: 0 })], 21 * 60, cfg, 24 * 60).state.kind).toBe("free");
  });
  it("dopo fine servizio + tolleranza tutti i tavoli sono liberi", () => {
    expect(liteTableState("t", [r({ arrived: true })], 24 * 60 + 45, cfg, 24 * 60 + 45).state.kind).toBe("free");
  });
});
