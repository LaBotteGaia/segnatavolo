import { describe, it, expect } from "vitest";
import { ALL_BACKUP_KEYS, CONFIG_BACKUP_KEYS, backupFileName, isRestorable, validateBackup } from "@/lib/backup";

describe("backup ristorante", () => {
  it("nome file nel formato backup-nome-YYYY-MM-DD-HHmm.json", () => {
    expect(backupFileName("Osteria La BotteGaia", new Date(2026, 9, 22, 9, 5))).toBe("backup-osteria-la-bottegaia-2026-10-22-0905.json");
  });
  it("rifiuta un file senza sale, tavoli o prenotazioni", () => {
    expect(validateBackup({ rooms: [], tables: [] }).ok).toBe(false);
    expect(validateBackup("x").ok).toBe(false);
  });
  it("riassume un backup valido", () => {
    const r = validateBackup({ meta: { exported_at: "2026-10-22T07:00:00Z" }, restaurant: { name: "A" }, rooms: [{}], tables: [{}, {}], reservations: [{}, {}, {}] });
    expect(r.ok && r.summary).toMatchObject({ rooms: 1, tables: 2, reservations: 3, restaurantName: "A" });
  });
  it("un backup parziale non è ripristinabile, uno completo sì", () => {
    expect(isRestorable(ALL_BACKUP_KEYS)).toBe(true);
    expect(isRestorable(CONFIG_BACKUP_KEYS)).toBe(false);
    expect(isRestorable(ALL_BACKUP_KEYS.filter((k) => k !== "customers"))).toBe(false);
  });
  it("rifiuta il ripristino di un file che dichiara solo alcune sezioni, anche se ha sale, tavoli e prenotazioni", () => {
    const partial = { meta: { included_sections: ["rooms", "tables", "reservations"] }, rooms: [], tables: [], reservations: [] };
    expect(validateBackup(partial).ok).toBe(false);
    const full = { meta: { included_sections: ALL_BACKUP_KEYS }, rooms: [], tables: [], reservations: [] };
    expect(validateBackup(full).ok).toBe(true);
  });
  it("la sola configurazione esclude prenotazioni, clienti e staff", () => {
    for (const k of ["reservations", "customers", "service_notes", "staff", "invites"]) expect(CONFIG_BACKUP_KEYS).not.toContain(k);
    for (const k of ["identity", "online_booking", "rooms", "tables", "assignment_rules"]) expect(CONFIG_BACKUP_KEYS).toContain(k);
  });
  it("rifiuta un backup che riporta solo un numero per ogni tavolo", () => {
    const broken = validateBackup({ rooms: [{}], tables: [0, 3, 5], reservations: [] });
    expect(broken.ok).toBe(false);
    expect(!broken.ok && broken.error).toContain("non contiene i dati dei tavoli");
    expect(validateBackup({ rooms: [{}], tables: [{ name: "1", x: 0, y: 0, coperti_comodi: 4 }], reservations: [] }).ok).toBe(true);
  });
});
