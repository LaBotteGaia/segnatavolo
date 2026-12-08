import { supabase } from '@/integrations/supabase/client';
import type { LiveRes } from './live-floor';

export function liveSnapshot(r: LiveRes) {
  return { arrived: r.arrived, duration_min: r.duration_min ?? null, buffer_min: r.buffer_min ?? null, table_ids: r.table_ids, live_arrived_at: r.live_arrived_at ?? null, live_departed_at: r.live_departed_at ?? null };
}
export async function recordLiveEvent(restaurantId: string | null, r: LiveRes, action: 'arrival' | 'departure') {
  if (!restaurantId) throw new Error('Ristorante non disponibile');
  const { error } = await supabase.rpc('live_reservation_event', { _rid: restaurantId, _id: r.id, _action: action, _expected: liveSnapshot(r) });
  if (error) throw new Error(error.message);
}
export async function transferLive(restaurantId: string | null, r: LiveRes, source: string, to: string, other: LiveRes | null) {
  if (!restaurantId) throw new Error('Ristorante non disponibile');
  const { error } = await supabase.rpc('live_transfer', { _rid: restaurantId, _from: r.id, _source: source, _to: to, ...(other ? { _other: other.id, _expected_other: other.table_ids } : {}), _expected_from: r.table_ids });
  if (error) throw new Error(error.message);
}
