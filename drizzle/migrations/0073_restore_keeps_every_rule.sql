-- Una stessa frase dettata può generare più regole: nel ripristino vanno ricaricate tutte, con la data originale.
CREATE OR REPLACE FUNCTION public.guard_recent_assignment_rule()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE fingerprint text;
BEGIN
  IF NEW.restaurant_id IS NULL THEN RAISE EXCEPTION 'Ristorante richiesto' USING ERRCODE = '23502'; END IF;
  fingerprint := md5(lower(regexp_replace(btrim(NEW.raw_text), '\s+', ' ', 'g')));
  IF current_setting('segnatavolo.restore', true) = 'on' AND public.is_super_admin() THEN NEW.rule_hash := fingerprint; RETURN NEW; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.restaurant_id::text, 81421));
  IF TG_OP = 'INSERT' AND EXISTS (
    SELECT 1 FROM public.restaurant_assignment_rules r
    WHERE r.restaurant_id = NEW.restaurant_id
      AND coalesce(r.rule_hash, md5(lower(regexp_replace(btrim(r.raw_text), '\s+', ' ', 'g')))) = fingerprint
      AND r.created_at >= clock_timestamp() - interval '10 seconds'
  ) THEN
    RAISE EXCEPTION 'Questa regola è già stata salvata negli ultimi 10 secondi.' USING ERRCODE = '23505';
  END IF;
  NEW.rule_hash := fingerprint;
  IF TG_OP = 'INSERT' THEN NEW.created_at := clock_timestamp(); END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.restore_restaurant_data(_target_restaurant_id uuid, _backup_data jsonb)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE b jsonb := _backup_data; t uuid := _target_restaurant_id;
 cur public.restaurants%ROWTYPE; nr public.restaurants%ROWTYPE; src jsonb; rj jsonb;
 keys text[] := ARRAY['legal_name','vat_number','registered_address','public_address','public_logo_url','main_email','main_phone','main_whatsapp',
   'contact_phone','contact_whatsapp','website_url','privacy_email','custom_privacy_url','timezone','settings',
   'tempo_riassetto_minuti','no_show_tolerance_minutes','enable_double_shift','double_shift_days','first_shift_duration_minutes','schedule_exceptions',
   'online_enabled','online_config','custom_intro_text','booking_window_days','allow_same_day_online','booking_email_override','booking_email',
   'booking_phone_override','online_turns_override','notify_restaurant_on_confirmation',
   'morning_reminder_enabled','daily_summary_enabled','reminder_default_channel'];
BEGIN
 IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Non autorizzato'; END IF;
 SELECT * INTO cur FROM restaurants WHERE id=t;
 IF NOT FOUND THEN RAISE EXCEPTION 'Ristorante non trovato'; END IF;
 IF b IS NULL OR jsonb_typeof(b)<>'object' OR jsonb_typeof(b->'rooms') IS DISTINCT FROM 'array'
    OR jsonb_typeof(b->'tables') IS DISTINCT FROM 'array' OR jsonb_typeof(b->'reservations') IS DISTINCT FROM 'array' THEN
  RAISE EXCEPTION 'File di backup non conforme';
 END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(b->'rooms') e WHERE jsonb_typeof(e)<>'object') OR EXISTS(SELECT 1 FROM jsonb_array_elements(b->'tables') e WHERE jsonb_typeof(e)<>'object')
    OR EXISTS(SELECT 1 FROM jsonb_array_elements(b->'reservations') e WHERE jsonb_typeof(e)<>'object') THEN
  RAISE EXCEPTION 'Il file non contiene i dati dei tavoli: è stato creato con una versione precedente. Scarica un nuovo backup';
 END IF;
 IF jsonb_typeof(b->'meta'->'included_sections')='array' AND NOT (b->'meta'->'included_sections') @> '["identity","service_settings","rooms","tables","customers","reservations","service_notes"]'::jsonb THEN RAISE EXCEPTION 'Backup parziale: per il ripristino serve un backup con anagrafica, impostazioni di servizio, sale, tavoli, clienti, prenotazioni e note'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(t::text,0));
 PERFORM set_config('segnatavolo.restore','on',true);

 DELETE FROM service_notes WHERE restaurant_id=t;
 DELETE FROM reservations WHERE restaurant_id=t;
 DELETE FROM customers WHERE restaurant_id=t;
 DELETE FROM restaurant_tables WHERE restaurant_id=t;
 DELETE FROM rooms WHERE restaurant_id=t;

 DROP TABLE IF EXISTS pg_temp._rmap;
 CREATE TEMP TABLE _rmap(old uuid PRIMARY KEY, new uuid NOT NULL DEFAULT gen_random_uuid()) ON COMMIT DROP;
 INSERT INTO _rmap(old)
  SELECT DISTINCT (x->>'id')::uuid FROM (
   SELECT jsonb_array_elements(b->'rooms') x UNION ALL SELECT jsonb_array_elements(b->'tables')
   UNION ALL SELECT jsonb_array_elements(coalesce(b->'customers','[]'))
   UNION ALL SELECT jsonb_array_elements(b->'reservations')
   UNION ALL SELECT jsonb_array_elements(coalesce(b->'service_notes','[]'))) s
  WHERE x->>'id' IS NOT NULL;

 INSERT INTO rooms(id,name,sort_order,created_at,restaurant_id,environment,capacity,walls,grid_cols,grid_rows,locked,open_days,closed_periods,closed_shifts,double_shifts)
 SELECT m.new, p.name, coalesce(p.sort_order,0), coalesce(p.created_at,now()), t, coalesce(p.environment,'interno'), p.capacity,
   coalesce(p.walls,'[]'), coalesce(p.grid_cols,6), coalesce(p.grid_rows,5), coalesce(p.locked,true),
   coalesce(p.open_days,'{0,1,2,3,4,5,6}'), coalesce(p.closed_periods,'[]'), coalesce(p.closed_shifts,'{}'), coalesce(p.double_shifts,'[]')
 FROM jsonb_array_elements(b->'rooms') x CROSS JOIN LATERAL jsonb_populate_record(NULL::public.rooms, x) p JOIN _rmap m ON m.old=p.id;

 -- Tavoli: i file precedenti ai coperti comodi/massimi ricadono sui posti del tavolo.
 INSERT INTO restaurant_tables(id,room_id,name,seats,x,y,created_at,restaurant_id,allow_extras,no_join,
   coperti_comodi,coperti_max,posti_scomodi_solo_in_unione,ordine_riempimento,accoppiabile,adatto_seduta_lunga)
 SELECT m.new, rm.new, p.name, coalesce(p.seats,4), coalesce(p.x,0), coalesce(p.y,0), coalesce(p.created_at,now()), t, coalesce(p.allow_extras,true),
   coalesce(ARRAY(SELECT m2.new FROM unnest(coalesce(p.no_join,'{}')) o JOIN _rmap m2 ON m2.old=o),'{}'),
   coalesce(p.coperti_comodi,p.seats,4), coalesce(p.coperti_max,p.coperti_comodi,p.seats,4), coalesce(p.posti_scomodi_solo_in_unione,true),
   coalesce(p.ordine_riempimento,10), coalesce(p.accoppiabile,true), coalesce(p.adatto_seduta_lunga,false)
 FROM jsonb_array_elements(b->'tables') x CROSS JOIN LATERAL jsonb_populate_record(NULL::public.restaurant_tables, x) p
 JOIN _rmap m ON m.old=p.id JOIN _rmap rm ON rm.old=p.room_id;

 INSERT INTO customers(id,name,phone,notes,created_at,restaurant_id,first_name,last_name,extra_phones,emails,marketing_consent,marketing_consent_at)
 SELECT m.new, p.name, p.phone, p.notes, coalesce(p.created_at,now()), t, coalesce(p.first_name,''), coalesce(p.last_name,''),
   coalesce(p.extra_phones,'{}'), coalesce(p.emails,'{}'), coalesce(p.marketing_consent,false), p.marketing_consent_at
 FROM jsonb_array_elements(coalesce(b->'customers','[]')) x CROSS JOIN LATERAL jsonb_populate_record(NULL::public.customers, x) p JOIN _rmap m ON m.old=p.id;

 -- Prenotazioni: il link di gestione del cliente e l'identificativo della richiesta online restano quelli del file,
 -- tranne quando appartengono ancora a un altro ristorante (importazione di una copia).
 INSERT INTO reservations(id,date,shift,time,name,phone,customer_id,people,table_ids,notes,outside,is_new,arrived,created_at,restaurant_id,created_by,
   extra_sponde,extra_barelle,barella_seats,duration_min,buffer_min,no_show,tags,created_by_name,updated_by_name,updated_at,deleted_at,status,rejection_reason,decided_at,channel,contact_email,privacy_consent_at,privacy_policy_url,
   tavolo_bloccato,max_stay_until,ha_posti_scomodi,confirmation_status,customer_notes,morning_reminder_sent_at,morning_reminder_attempted_at,morning_reminder_error,
   delay_notified,customer_change_request,cancellation_reason,modification_status,modification_reason,reminder_channel,live_arrived_at,live_departed_at,
   management_token,online_request_id)
 SELECT m.new, p.date, p.shift, coalesce(p.time,''), coalesce(p.name,''), p.phone, cm.new, coalesce(p.people,2),
   coalesce(ARRAY(SELECT m2.new FROM unnest(coalesce(p.table_ids,'{}')) o JOIN _rmap m2 ON m2.old=o),'{}'),
   coalesce(p.notes,''), coalesce(p.outside,false), coalesce(p.is_new,false), coalesce(p.arrived,false), coalesce(p.created_at,now()), t, p.created_by,
   coalesce(p.extra_sponde,0), coalesce(p.extra_barelle,0), coalesce(p.barella_seats,2), p.duration_min, p.buffer_min, coalesce(p.no_show,false),
   coalesce(p.tags,'{}'), coalesce(p.created_by_name,''), p.updated_by_name, p.updated_at, p.deleted_at, coalesce(p.status,'confirmed'), p.rejection_reason, p.decided_at, coalesce(p.channel,'internal'), p.contact_email, p.privacy_consent_at, p.privacy_policy_url,
   coalesce(p.tavolo_bloccato,false), p.max_stay_until, coalesce(p.ha_posti_scomodi,false), coalesce(p.confirmation_status,'in_attesa_riconferma'), coalesce(p.customer_notes,''),
   p.morning_reminder_sent_at, p.morning_reminder_attempted_at, p.morning_reminder_error,
   coalesce(p.delay_notified,false), nullif(p.customer_change_request,'null'::jsonb), coalesce(p.cancellation_reason,''), coalesce(p.modification_status,'none'), coalesce(p.modification_reason,''),
   coalesce(p.reminder_channel,'automatic'), p.live_arrived_at, p.live_departed_at,
   CASE WHEN p.management_token IS NULL OR EXISTS(SELECT 1 FROM reservations o WHERE o.management_token=p.management_token) THEN gen_random_uuid() ELSE p.management_token END,
   CASE WHEN EXISTS(SELECT 1 FROM reservations o WHERE o.online_request_id=p.online_request_id) THEN NULL ELSE p.online_request_id END
 FROM jsonb_array_elements(b->'reservations') x CROSS JOIN LATERAL jsonb_populate_record(NULL::public.reservations, x) p
 JOIN _rmap m ON m.old=p.id LEFT JOIN _rmap cm ON cm.old=p.customer_id;

 INSERT INTO service_notes(id,restaurant_id,date,shift,body,updated_at)
 SELECT m.new, t, p.date, p.shift, coalesce(p.body,''), coalesce(p.updated_at,now())
 FROM jsonb_array_elements(coalesce(b->'service_notes','[]')) x CROSS JOIN LATERAL jsonb_populate_record(NULL::public.service_notes, x) p JOIN _rmap m ON m.old=p.id;

 -- Regole di assegnazione: sostituite solo se il file contiene la sezione.
 IF jsonb_typeof(b->'assignment_rules')='array' THEN
  DELETE FROM restaurant_assignment_rules WHERE restaurant_id=t;
  INSERT INTO restaurant_assignment_rules(restaurant_id,raw_text,parsed_logic,is_active,created_at)
  SELECT t, p.raw_text, coalesce(p.parsed_logic,'{}'), coalesce(p.is_active,true), coalesce(p.created_at,now())
  FROM jsonb_array_elements(b->'assignment_rules') WITH ORDINALITY x(v,n)
  CROSS JOIN LATERAL jsonb_populate_record(NULL::public.restaurant_assignment_rules, x.v) p
  WHERE jsonb_typeof(x.v)='object' AND p.raw_text IS NOT NULL
  ORDER BY p.created_at, x.n;
 END IF;

 -- Anagrafica, servizio, prenotazioni online e promemoria: solo le voci presenti nel file; le altre restano come sono.
 src := CASE WHEN jsonb_typeof(b->'restaurant')='object' THEN b->'restaurant' ELSE '{}'::jsonb END;
 SELECT coalesce(jsonb_object_agg(e.key,e.value),'{}'::jsonb) INTO rj FROM jsonb_each(src) e WHERE e.key = ANY(keys) AND jsonb_typeof(e.value)<>'null';
 nr := jsonb_populate_record(cur, rj);
 IF src ? 'web_slug' THEN
  nr.web_slug := nullif(src->>'web_slug','');
  -- L'indirizzo web è unico: se appartiene a un altro ristorante la copia nasce senza, con il canale online spento.
  IF nr.web_slug IS NOT NULL AND EXISTS(SELECT 1 FROM restaurants o WHERE o.id<>t AND lower(o.web_slug)=lower(nr.web_slug)) THEN nr.web_slug := NULL; END IF;
 END IF;
 IF nr.web_slug IS NULL THEN nr.online_enabled := false; END IF;
 UPDATE restaurants SET
  legal_name=nr.legal_name, vat_number=nr.vat_number, registered_address=nr.registered_address, public_address=nr.public_address,
  public_logo_url=nr.public_logo_url, main_email=nr.main_email, main_phone=nr.main_phone, main_whatsapp=nr.main_whatsapp,
  contact_phone=nr.contact_phone, contact_whatsapp=nr.contact_whatsapp, website_url=nr.website_url, privacy_email=nr.privacy_email,
  custom_privacy_url=nr.custom_privacy_url, timezone=nr.timezone, settings=nr.settings,
  tempo_riassetto_minuti=nr.tempo_riassetto_minuti, no_show_tolerance_minutes=nr.no_show_tolerance_minutes,
  enable_double_shift=nr.enable_double_shift, double_shift_days=nr.double_shift_days,
  first_shift_duration_minutes=nr.first_shift_duration_minutes, schedule_exceptions=nr.schedule_exceptions,
  online_enabled=nr.online_enabled, web_slug=nr.web_slug, online_config=nr.online_config, custom_intro_text=nr.custom_intro_text,
  booking_window_days=nr.booking_window_days, allow_same_day_online=nr.allow_same_day_online,
  booking_email_override=nr.booking_email_override, booking_email=nr.booking_email, booking_phone_override=nr.booking_phone_override,
  online_turns_override=nr.online_turns_override, notify_restaurant_on_confirmation=nr.notify_restaurant_on_confirmation,
  morning_reminder_enabled=nr.morning_reminder_enabled, daily_summary_enabled=nr.daily_summary_enabled,
  reminder_default_channel=nr.reminder_default_channel
 WHERE id=t;

 PERFORM set_config('segnatavolo.restore','off',true);
 RETURN true;
END $function$;
