import { describe, expect, it } from "vitest";
import { matchesSearch, sortCustomers, initialOf } from "@/lib/customers";
const c = (id: string, first: string, last: string, phone = "", extra: string[] = []) =>
  ({ id, name: `${first} ${last}`, first_name: first, last_name: last, phone, extra_phones: extra, emails: [], notes: null }) as never;
describe("rubrica", () => {
  it("cerca anche nei telefoni secondari", () => { expect(matchesSearch(c("1", "Anna", "Rossi", "333", ["3471234"]), "347 12")).toBe(true); });
  it("ordina per cognome di default", () => {
    const l = sortCustomers([c("1", "Anna", "Verdi"), c("2", "Bruno", "Bianchi")], "last", new Map());
    expect(l.map((x: { id: string }) => x.id)).toEqual(["2", "1"]);
  });
  it("abituali in cima", () => {
    const l = sortCustomers([c("1", "A", "A"), c("2", "B", "B")], "visits", new Map([["2", { visits: 8, noShows: 0, last: null }]]));
    expect(l[0]).toMatchObject({ id: "2" });
  });
  it("lettera indice senza accenti", () => { expect(initialOf("Èrica")).toBe("E"); });
});
import { isLinkedReservation } from "@/lib/customers";
describe("collegamento prenotazioni", () => {
  const cu = { id: "c1", phone: "333 111", extra_phones: ["347-22"] };
  it("per id", () => { expect(isLinkedReservation(cu, { customer_id: "c1", phone: null })).toBe(true); });
  it("per telefono secondario normalizzato", () => { expect(isLinkedReservation(cu, { customer_id: null, phone: "34722" })).toBe(true); });
  it("altro cliente no", () => { expect(isLinkedReservation(cu, { customer_id: "x", phone: "999" })).toBe(false); });
});

import { customerRows, stayStats } from '@/lib/customers';
import type { HistoryRow } from '@/lib/no-show';
describe('permanenza solo dalle visite Live complete', () => {
  const row = (id: string, arrival: string | null, departure: string | null, phone = '333-111'): HistoryRow => ({ id, date:'2026-12-08', shift:'sera', time:'20:00', arrived:true, phone, live_arrived_at:arrival, live_departed_at:departure });
  it('media misurata e telefono normalizzato, non il nome', () => {
    const rows = [row('a','2026-12-08T19:00:00Z','2026-12-08T20:00:00Z'),row('b','2026-12-07T19:00:00Z','2026-12-07T21:00:00Z','333 111'),row('c','2026-12-06T19:00:00Z','2026-12-06T23:00:00Z','999')];
    expect(stayStats(customerRows({phone:'333111',extra_phones:[]},rows))).toEqual({count:2,mean:90});
  });
  it('arrivo o partenza dimenticati e durata standard non creano campioni', () => {
    expect(stayStats([row('a',null,null),row('b','2026-12-08T19:00:00Z',null),row('c',null,'2026-12-08T21:00:00Z')])).toEqual({count:0,mean:null});
  });
  it('esclude annullamenti, no-show e timestamp invalidi o invertiti', () => {
    expect(stayStats([{...row('a','2026-12-08T19:00:00Z','2026-12-08T21:00:00Z'),arrived:false},{...row('b','2026-12-08T19:00:00Z','2026-12-08T21:00:00Z'),no_show:true},row('c','invalid','invalid'),row('d','2026-12-08T21:00:00Z','2026-12-08T20:00:00Z')])).toEqual({count:0,mean:null});
  });
  it('gestisce correttamente una visita a cavallo di mezzanotte', () => {
    expect(stayStats([row('a','2026-12-08T22:30:00Z','2026-12-09T00:00:00Z')])).toEqual({count:1,mean:90});
  });
});
