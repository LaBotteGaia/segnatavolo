import { describe, expect, it } from 'vitest';
import { liveDestinations } from '@/lib/live-destinations';
import type { Room, RTable } from '@/lib/data';
import type { LiveRes } from '@/lib/live-floor';
const tables = [{id:'source',room_id:'in'}, {id:'outside',room_id:'out'}, {id:'occupied',room_id:'in'}, {id:'free',room_id:'in'}, {id:'upcoming',room_id:'in'}] as RTable[];
const rooms = [{id:'in',environment:'interno',is_outdoor:false}, {id:'out',environment:'esterno',is_outdoor:true}] as Room[];
const row = (id: string, table: string, arrived: boolean, time='20:00'): LiveRes => ({id,table_ids:[table],arrived,time,name:id,people:2,notes:''});
describe('destinazioni sposta/scambia', () => {
 it('evidenzia liberi della stessa zona senza escludere dehors o assegnati', () => {
  const from=row('a','source',true), occupied=row('b','occupied',true), incoming=row('c','upcoming',false,'20:15');
  const result=liveDestinations(tables,rooms,tables[0],from,[from,occupied,incoming],1200,{duration:90,buffer:15});
  expect(result[0]).toMatchObject({table:{id:'free'},sameZone:true,free:true});
  expect(result.map(x=>x.table.id)).toContain('outside');
  expect(result.find(x=>x.table.id==='occupied')?.occupant?.id).toBe('b');
  expect(result.find(x=>x.table.id==='upcoming')?.occupant?.id).toBe('c');
  expect(result.map(x=>x.table.id)).not.toContain('source');
 });
 it('una prenotazione futura resta disponibile per lo scambio', () => {
  const from=row('a','source',true), future=row('b','free',false,'22:00');
  expect(liveDestinations(tables,rooms,tables[0],from,[from,future],1200,{duration:90,buffer:15}).find(x=>x.table.id==='free')).toMatchObject({free:true,occupant:{id:'b'}});
 });
});
