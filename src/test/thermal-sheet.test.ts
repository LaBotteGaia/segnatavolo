import { describe, expect, it } from "vitest";
import { thermalTextLines } from "@/lib/service-sheet";

const head = { title: "PRANZO 14/11", subtitle: "sabato", totals: "Coperti 9" };
describe("scontrino termico testuale", () => {
  it("nessuna riga supera la larghezza del rotolo", () => {
    for (const w of [42, 32]) {
      const lines = thermalTextLines(head, [{ time: "12:30", table: "T.10+T.11", name: "Cliente con un nome lunghissimo davvero", people: 12, notes: "Allergia crostacei e seggiolone per bambino piccolo", phone: "3331234567" }], w);
      expect(lines.every((l) => l.length <= w)).toBe(true);
    }
  });
  it("mostra ora, tavolo e coperti sulla riga del cliente", () => {
    const l = thermalTextLines(head, [{ time: "13:00", table: "T.2", name: "Bianchi", people: 2 }]);
    expect(l.some((x) => x.startsWith("13:00 T.2") && x.includes("Bianchi") && x.endsWith("   2"))).toBe(true);
  });
});
