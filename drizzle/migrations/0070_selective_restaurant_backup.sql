DROP FUNCTION IF EXISTS public.export_restaurant_data(uuid);

CREATE FUNCTION public.export_restaurant_data(_restaurant_id uuid, _sections text[] DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
 res jsonb; rj jsonb; st jsonb; r public.restaurants%ROWTYPE; s text[];
 allk text[] := ARRAY['identity','service_settings','online_booking','reminders','rooms','tables','customers','reservations','service_notes',
   'assignment_rules','delivery_settings','whatsapp_settings','ai_settings','staff','invites','reminder_logs','notifications'];
BEGIN
 IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Non autorizzato'; END IF;
 SELECT * INTO r FROM restaurants WHERE id=_restaurant_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Ristorante non trovato'; END IF;
 s := coalesce(_sections, allk);
 IF cardinality(s)=0 THEN RAISE EXCEPTION 'Seleziona almeno una sezione'; END IF;
 IF EXISTS (SELECT 1 FROM unnest(s) k WHERE k IS NULL OR k <> ALL(allk)) THEN RAISE EXCEPTION 'Sezione di backup sconosciuta'; END IF;
 s := ARRAY(SELECT k FROM unnest(allk) k WHERE k = ANY(s));

 rj := jsonb_build_object('id',r.id,'name',r.name,'created_at',r.created_at);
 st := '{}'::jsonb;
 IF 'identity' = ANY(s) THEN
  rj := rj || jsonb_build_object('legal_name',r.legal_name,'vat_number',r.vat_number,'registered_address',r.registered_address,
    'public_address',r.public_address,'public_logo_url',r.public_logo_url,'main_email',r.main_email,'main_phone',r.main_phone,
    'main_whatsapp',r.main_whatsapp,'contact_phone',r.contact_phone,'contact_whatsapp',r.contact_whatsapp,'website_url',r.website_url,
    'privacy_email',r.privacy_email,'custom_privacy_url',r.custom_privacy_url,'timezone',r.timezone);
  IF r.settings ? 'profile' THEN st := st || jsonb_build_object('profile', r.settings->'profile'); END IF;
 END IF;
 IF 'service_settings' = ANY(s) THEN
  st := st || (r.settings - 'profile');
  rj := rj || jsonb_build_object('tempo_riassetto_minuti',r.tempo_riassetto_minuti,'no_show_tolerance_minutes',r.no_show_tolerance_minutes,
    'enable_double_shift',r.enable_double_shift,'double_shift_days',r.double_shift_days,
    'first_shift_duration_minutes',r.first_shift_duration_minutes,'schedule_exceptions',r.schedule_exceptions);
 END IF;
 IF 'identity' = ANY(s) OR 'service_settings' = ANY(s) THEN rj := rj || jsonb_build_object('settings', st); END IF;
 IF 'online_booking' = ANY(s) THEN
  rj := rj || jsonb_build_object('online_enabled',r.online_enabled,'web_slug',r.web_slug,'online_config',r.online_config,
    'custom_intro_text',r.custom_intro_text,'booking_window_days',r.booking_window_days,'allow_same_day_online',r.allow_same_day_online,
    'booking_email_override',r.booking_email_override,'booking_email',r.booking_email,'booking_phone_override',r.booking_phone_override,
    'online_turns_override',r.online_turns_override,'notify_restaurant_on_confirmation',r.notify_restaurant_on_confirmation);
 END IF;
 IF 'reminders' = ANY(s) THEN
  rj := rj || jsonb_build_object('morning_reminder_enabled',r.morning_reminder_enabled,'daily_summary_enabled',r.daily_summary_enabled,
    'reminder_default_channel',r.reminder_default_channel);
 END IF;

 res := jsonb_build_object(
  'meta', jsonb_build_object('format','segnatavolo-backup','schema_version',2,
     'exported_at', to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),
     'source_restaurant_id', _restaurant_id, 'included_sections', to_jsonb(s)),
  'restaurant', rj);

 IF 'rooms' = ANY(s) THEN res := res || jsonb_build_object('rooms', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.sort_order, x.created_at) FROM rooms x WHERE x.restaurant_id=_restaurant_id),'[]')); END IF;
 IF 'tables' = ANY(s) THEN res := res || jsonb_build_object('tables', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM restaurant_tables x WHERE x.restaurant_id=_restaurant_id),'[]')); END IF;
 IF 'customers' = ANY(s) THEN res := res || jsonb_build_object('customers', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM customers x WHERE x.restaurant_id=_restaurant_id),'[]')); END IF;
 IF 'reservations' = ANY(s) THEN res := res || jsonb_build_object('reservations', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.date, x.time) FROM reservations x WHERE x.restaurant_id=_restaurant_id),'[]')); END IF;
 IF 'service_notes' = ANY(s) THEN res := res || jsonb_build_object('service_notes', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM service_notes x WHERE x.restaurant_id=_restaurant_id),'[]')); END IF;
 IF 'assignment_rules' = ANY(s) THEN res := res || jsonb_build_object('assignment_rules', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at) FROM restaurant_assignment_rules x WHERE x.restaurant_id=_restaurant_id),'[]')); END IF;
 IF 'delivery_settings' = ANY(s) THEN res := res || jsonb_build_object('delivery_settings',
   (SELECT jsonb_build_object('settings',x.settings,'has_password',x.encrypted_password IS NOT NULL,'updated_at',x.updated_at) FROM restaurant_delivery_settings x WHERE x.restaurant_id=_restaurant_id)); END IF;
 IF 'whatsapp_settings' = ANY(s) THEN res := res || jsonb_build_object('whatsapp_settings',
   (SELECT (to_jsonb(x) - 'encrypted_token') || jsonb_build_object('has_token',x.encrypted_token IS NOT NULL) FROM restaurant_whatsapp_settings x WHERE x.restaurant_id=_restaurant_id)); END IF;
 IF 'ai_settings' = ANY(s) THEN res := res || jsonb_build_object('ai_settings',
   (SELECT (to_jsonb(x) - 'encrypted_key') || jsonb_build_object('has_key',x.encrypted_key IS NOT NULL) FROM restaurant_ai_settings x WHERE x.restaurant_id=_restaurant_id)); END IF;
 IF 'staff' = ANY(s) THEN res := res || jsonb_build_object('staff', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at) FROM restaurant_members x WHERE x.restaurant_id=_restaurant_id),'[]')); END IF;
 IF 'invites' = ANY(s) THEN res := res || jsonb_build_object('invites', coalesce((SELECT jsonb_agg((to_jsonb(x) - 'token') ORDER BY x.created_at) FROM restaurant_invites x WHERE x.restaurant_id=_restaurant_id),'[]')); END IF;
 IF 'reminder_logs' = ANY(s) THEN res := res || jsonb_build_object('reminder_logs', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at) FROM reservation_reminder_logs x WHERE x.restaurant_id=_restaurant_id),'[]')); END IF;
 IF 'notifications' = ANY(s) THEN res := res || jsonb_build_object('notifications', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.created_at) FROM service_notifications x WHERE x.restaurant_id=_restaurant_id),'[]')); END IF;
 RETURN res;
END $$;

REVOKE ALL ON FUNCTION public.export_restaurant_data(uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.export_restaurant_data(uuid, text[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.restaurant_backup_inventory(_restaurant_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
 IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Non autorizzato'; END IF;
 IF NOT EXISTS (SELECT 1 FROM restaurants WHERE id=_restaurant_id) THEN RAISE EXCEPTION 'Ristorante non trovato'; END IF;
 RETURN jsonb_build_object(
  'rooms', (SELECT count(*) FROM rooms WHERE restaurant_id=_restaurant_id),
  'tables', (SELECT count(*) FROM restaurant_tables WHERE restaurant_id=_restaurant_id),
  'customers', (SELECT count(*) FROM customers WHERE restaurant_id=_restaurant_id),
  'reservations', (SELECT count(*) FROM reservations WHERE restaurant_id=_restaurant_id),
  'service_notes', (SELECT count(*) FROM service_notes WHERE restaurant_id=_restaurant_id),
  'assignment_rules', (SELECT count(*) FROM restaurant_assignment_rules WHERE restaurant_id=_restaurant_id),
  'delivery_settings', (SELECT count(*) FROM restaurant_delivery_settings WHERE restaurant_id=_restaurant_id),
  'whatsapp_settings', (SELECT count(*) FROM restaurant_whatsapp_settings WHERE restaurant_id=_restaurant_id),
  'ai_settings', (SELECT count(*) FROM restaurant_ai_settings WHERE restaurant_id=_restaurant_id),
  'staff', (SELECT count(*) FROM restaurant_members WHERE restaurant_id=_restaurant_id),
  'invites', (SELECT count(*) FROM restaurant_invites WHERE restaurant_id=_restaurant_id),
  'reminder_logs', (SELECT count(*) FROM reservation_reminder_logs WHERE restaurant_id=_restaurant_id),
  'notifications', (SELECT count(*) FROM service_notifications WHERE restaurant_id=_restaurant_id));
END $$;

REVOKE ALL ON FUNCTION public.restaurant_backup_inventory(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restaurant_backup_inventory(uuid) TO authenticated;

DO $do$
DECLARE def text; anchor text := 'PERFORM pg_advisory_xact_lock(hashtextextended(t::text,0));';
BEGIN
 SELECT pg_get_functiondef('public.restore_restaurant_data(uuid,jsonb)'::regprocedure) INTO def;
 IF position('included_sections' in def) = 0 THEN
  IF position(anchor in def) = 0 THEN RAISE EXCEPTION 'Punto di inserimento del controllo non trovato'; END IF;
  def := replace(def, anchor,
   'IF jsonb_typeof(b->''meta''->''included_sections'')=''array'' AND NOT (b->''meta''->''included_sections'') @> ''["identity","service_settings","rooms","tables","customers","reservations","service_notes"]''::jsonb THEN RAISE EXCEPTION ''Backup parziale: per il ripristino serve un backup con anagrafica, impostazioni di servizio, sale, tavoli, clienti, prenotazioni e note''; END IF;
 ' || anchor);
  EXECUTE def;
 END IF;
END $do$;