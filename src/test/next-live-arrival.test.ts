import { describe, expect, it } from "vitest";
import { liteTableState, liveTableState, nextArrivalOn, type LiveRes } from "@/lib/live-floor";

const cfg = { duration: 90, buffer: 15 };
const r = (patch: Partial<LiveRes> = {}): LiveRes => ({ id: "a", name: "Rossi", people: 2, time: "21:30", table_ids: ["t"], arrived: false, notes: "", ...patch });

describe("Prossimo cliente sui tavoli liberi", () => {
  it("mostra l’orario anche oltre un’ora prima senza occupare il tavolo", () => {
    const rows = [r()];
    expect(liveTableState("t", rows, 19 * 60, cfg).kind).toBe("free");
    expect(nextArrivalOn("t", rows, 19 * 60)?.time).toBe("21:30");
    const lite = liteTableState("t", rows, 19 * 60, cfg, 25 * 60);
    expect(lite.state.kind).toBe("free");
    expect(lite.next?.time).toBe("21:30");
  });

  it("sceglie il primo cliente ancora atteso sul tavolo corretto", () => {
    const rows = [r(), r({ id: "b", time: "20:15" }), r({ id: "c", time: "20:00", arrived: true }), r({ id: "d", time: "19:30", no_show: true }), r({ id: "e", time: "19:45", table_ids: ["altro"] }), r({ id: "f", time: "18:00" }), r({ id: "g", time: "non valido" })];
    expect(nextArrivalOn("t", rows, 19 * 60)?.id).toBe("b");
  });

  it("mantiene l’orario all’istante dell’arrivo e lo stato in arrivo senza duplicarlo in lite", () => {
    expect(nextArrivalOn("t", [r()], 21 * 60 + 30)?.time).toBe("21:30");
    const lite = liteTableState("t", [r()], 21 * 60, cfg, 25 * 60);
    expect(lite.state.kind).toBe("incoming");
    expect(lite.next).toBeNull();
  });

  it("mantiene l’occupante e il prossimo arrivo anche oltre la durata prevista in lite", () => {
    const lite = liteTableState("t", [r({ id: "seduto", time: "19:00", arrived: true }), r({ time: "22:00" })], 21 * 60 + 30, cfg, 25 * 60);
    expect(lite.state.kind).toBe("seated");
    expect(lite.next?.time).toBe("22:00");
  });

  it("mantiene la liberazione totale a fine servizio e non mostra arrivi inesistenti", () => {
    expect(liteTableState("t", [r()], 25 * 60, cfg, 25 * 60)).toEqual({ state: { kind: "free" }, next: null });
    expect(nextArrivalOn("t", [], 19 * 60)).toBeNull();
  });
});