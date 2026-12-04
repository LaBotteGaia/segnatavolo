import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ sendMail: vi.fn(), from: vi.fn() }));
vi.mock('cloudflare-smtp', () => ({ sendMail: mocks.sendMail }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: mocks.from } }));
import { encryptPassword, sendRestaurantMessage } from '@/lib/restaurant-email.server';

const restaurantId = '11111111-1111-4111-8111-111111111111';
const settings = { custom: true, host: 'smtp.gmail.com', username: 'locale@example.com', port: 465, security: 'tls' };
const booking = { name: 'Cliente di prova', date: '2026-12-07', time: '19:30', shift: 'cena', people: 5, phone: '+393331234567', contact_email: 'cliente@example.com', status: 'pending', notes: '', table_ids: [], management_token: 'test-token' };

beforeEach(async () => {
  vi.clearAllMocks();
  vi.stubEnv('RESTAURANT_EMAIL_ENCRYPTION_KEY', 'test-only-encryption-key');
  const encrypted_password = await encryptPassword('test-password', restaurantId);
  mocks.sendMail.mockResolvedValue(undefined);
  mocks.from.mockImplementation((table: string) => {
    const data = table === 'reservations' ? booking : table === 'restaurants' ? { name: 'Locale', main_email: 'locale@example.com', main_phone: '', main_whatsapp: '', booking_email: 'locale@example.com', booking_email_override: true, booking_phone_override: false, notify_restaurant_on_confirmation: false } : table === 'restaurant_tables' ? [] : { settings, encrypted_password };
    const result = { data, error: null };
    const query = { select: vi.fn(), eq: vi.fn(), is: vi.fn(), in: vi.fn(), single: vi.fn(), maybeSingle: vi.fn() };
    for (const method of [query.select, query.eq, query.is]) method.mockReturnValue(query);
    for (const method of [query.in, query.single, query.maybeSingle]) method.mockResolvedValue(result);
    return query;
  });
});

describe('notifica richiesta online al ristorante', () => {
  it('indirizza Rispondi al cliente senza cambiare mittente o destinatario del locale', async () => {
    const result = await sendRestaurantMessage(restaurantId, 'locale@example.com', 'Richiesta', 'Test', booking.contact_email);
    expect(result).toMatchObject({ sent: true });
    expect(mocks.sendMail).toHaveBeenCalledWith(expect.objectContaining({ from: 'locale@example.com', to: 'locale@example.com' }), expect.objectContaining({ replyTo: 'cliente@example.com' }));
    await sendRestaurantMessage(restaurantId, booking.contact_email, 'Richiesta ricevuta', 'Test');
    const customerCall = mocks.sendMail.mock.calls.find(([config]) => config.to === 'cliente@example.com');
    expect(customerCall).toBeDefined();
    expect(customerCall?.[1]).not.toHaveProperty('replyTo');
    expect(mocks.from).toHaveBeenCalledWith('restaurant_delivery_settings');
  });

  it.each([undefined, null, '', 'non-email', 'cliente@example.com\r\nBcc: altro@example.com'])('non imposta un indirizzo risposta assente o non sicuro: %s', async replyTo => {
    await sendRestaurantMessage(restaurantId, 'locale@example.com', 'Prova', 'Test', replyTo);
    expect(mocks.sendMail).toHaveBeenCalledOnce();
    expect(mocks.sendMail.mock.calls[0]?.[1]).not.toHaveProperty('replyTo');
  });
});