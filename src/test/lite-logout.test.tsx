import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

/** Uscita dalla versione leggera: la conferma decide se la sessione viene chiusa o lasciata invariata. */
const h = vi.hoisted(() => ({
  signOut: vi.fn(),
  clearAssist: vi.fn(),
  navigate: vi.fn(),
  cancelQueries: vi.fn(),
  clear: vi.fn(),
  invalidate: vi.fn(),
}));

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => () => ({}),
  Link: ({ children }: { children: string }) => children,
  useNavigate: () => h.navigate,
}));
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ cancelQueries: h.cancelQueries, clear: h.clear, invalidateQueries: h.invalidate }),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { signOut: h.signOut }, rpc: vi.fn(), from: vi.fn() },
}));
vi.mock('@/lib/assist', () => ({ clearAssist: h.clearAssist }));
vi.mock('@/components/RestaurantGate', () => ({
  RestaurantGate: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('@/lib/data', () => ({
  useReservations: () => ({ data: [], isLoading: false }),
  useRooms: () => ({ data: [] }),
  useTables: () => ({ data: [] }),
  shiftCounters: () => ({ total: 0, pending: 0, inside: 0, outside: 0 }),
  tableLabel: () => '',
  compareTables: () => () => 0,
}));
vi.mock('@/lib/membership', () => ({ useSettings: () => ({}), useWalkinBuffer: () => 5 }));
vi.mock('@/lib/tenant', () => ({ useActiveRestaurantId: () => 'r-1' }));
vi.mock('@/lib/extras', () => ({ useServiceClock: () => new Date('2026-12-08T20:00:00') }));
vi.mock('@/lib/no-show', () => ({ serviceClock: () => ({ date: '2026-12-08', minutes: 1200 }) }));
vi.mock('@/lib/rotation', () => ({ isRoomClosedFor: () => false, toMin: (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) }));
vi.mock('@/lib/service-actions', () => ({ walkinClock: () => ({ shift: 'sera' }), walkinValues: () => ({}) }));
vi.mock('@/lib/live-floor', () => ({
  limitedStay: () => null,
  liveTableState: () => ({ kind: 'free' }),
  nextBookingOn: () => null,
  walkinFit: () => 'ok',
}));

import { LitePage } from '@/routes/_authenticated/lite';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const esci = () => screen.getByRole('button', { name: 'Esci' });

it('confermando l’uscita la sessione viene chiusa e la cache svuotata', async () => {
  vi.stubGlobal('confirm', vi.fn(() => true));
  render(<LitePage />);
  fireEvent.click(esci());
  await vi.waitFor(() => expect(h.signOut).toHaveBeenCalled());
  expect(h.cancelQueries).toHaveBeenCalled();
  expect(h.clear).toHaveBeenCalled();
  expect(h.clearAssist).toHaveBeenCalled();
  expect(h.navigate).toHaveBeenCalledWith({ to: '/auth', replace: true });
});

it('annullando la conferma l’accesso resta attivo', () => {
  vi.stubGlobal('confirm', vi.fn(() => false));
  render(<LitePage />);
  fireEvent.click(esci());
  expect(h.signOut).not.toHaveBeenCalled();
  expect(h.clear).not.toHaveBeenCalled();
  expect(h.navigate).not.toHaveBeenCalled();
});
