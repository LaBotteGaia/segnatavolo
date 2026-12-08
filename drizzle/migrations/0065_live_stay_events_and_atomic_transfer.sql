ALTER TABLE public.reservations ADD COLUMN live_arrived_at timestamptz, ADD COLUMN live_departed_at timestamptz;
CREATE OR REPLACE FUNCTION public.stamp_live_stay() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF current_setting('app.live_event',true)='yes' THEN
  IF TG_OP='INSERT' AND NEW.arrived THEN NEW.live_arrived_at:=clock_timestamp(); NEW.live_departed_at:=NULL; END IF;
 ELSE
  IF TG_OP='INSERT' THEN NEW.live_arrived_at:=NULL; NEW.live_departed_at:=NULL;
  ELSE
   NEW.live_arrived_at:=OLD.live_arrived_at; NEW.live_departed_at:=OLD.live_departed_at;
   IF NEW.arrived IS DISTINCT FROM OLD.arrived OR NEW.time IS DISTINCT FROM OLD.time OR NEW.date IS DISTINCT FROM OLD.date OR NEW.duration_min IS DISTINCT FROM OLD.duration_min OR NEW.buffer_min IS DISTINCT FROM OLD.buffer_min THEN NEW.live_arrived_at:=NULL; NEW.live_departed_at:=NULL; END IF;
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER stamp_live_stay BEFORE INSERT OR UPDATE ON public.reservations FOR EACH ROW EXECUTE FUNCTION public.stamp_live_stay();
CREATE FUNCTION public.live_reservation_event(_rid uuid,_id uuid,_action text,_expected jsonb) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE r public.reservations; cfg jsonb; local_now timestamp; n integer; start_min integer; d integer;
BEGIN
 IF NOT public.can_use_restaurant(_rid) THEN RAISE EXCEPTION 'Accesso richiesto'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_rid::text,0));
 SELECT * INTO r FROM public.reservations WHERE id=_id AND restaurant_id=_rid AND deleted_at IS NULL AND status='confirmed' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Prenotazione non disponibile'; END IF;
 IF jsonb_build_object('arrived',r.arrived,'duration_min',r.duration_min,'buffer_min',r.buffer_min,'table_ids',r.table_ids,'live_arrived_at',r.live_arrived_at,'live_departed_at',r.live_departed_at) IS DISTINCT FROM _expected THEN RAISE EXCEPTION 'La prenotazione è cambiata: aggiorna e riprova'; END IF;
 local_now:=clock_timestamp() AT TIME ZONE 'Europe/Rome';
 IF r.date<>local_now::date THEN RAISE EXCEPTION 'Azione disponibile solo oggi'; END IF;
 n:=extract(hour FROM local_now)::integer*60+extract(minute FROM local_now)::integer;
 start_min:=split_part(r.time,':',1)::integer*60+split_part(r.time,':',2)::integer;
 SELECT settings INTO cfg FROM public.restaurants WHERE id=_rid;
 PERFORM set_config('app.live_event','yes',true);
 IF _action='arrival' AND NOT r.arrived THEN
  d:=coalesce(r.duration_min,(cfg->>'duration')::integer,90);
  UPDATE public.reservations SET arrived=true,no_show=false,live_arrived_at=clock_timestamp(),live_departed_at=NULL,duration_min=CASE WHEN d<0 THEN d ELSE greatest(0,n-start_min)+d END WHERE id=_id;
 ELSIF _action='departure' AND r.arrived AND r.live_departed_at IS NULL THEN
  UPDATE public.reservations SET duration_min=greatest(0,n-start_min),buffer_min=0,live_departed_at=CASE WHEN live_arrived_at IS NOT NULL THEN clock_timestamp() ELSE NULL END WHERE id=_id;
 ELSE RAISE EXCEPTION 'Stato non valido: aggiorna e riprova'; END IF;
 PERFORM set_config('app.live_event','',true);
END $$;
CREATE FUNCTION public.live_walkin(_people integer,_table uuid,_name text,_limited boolean DEFAULT false) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE result uuid;
BEGIN
 PERFORM set_config('app.live_event','yes',true);
 IF _limited THEN result:=public.seat_walkin_limited(_people,_table,_name)::uuid; ELSE result:=public.create_service_walkin(_people,_table,_name); END IF;
 PERFORM set_config('app.live_event','',true);
 RETURN result;
END $$;
CREATE FUNCTION public.live_transfer(_rid uuid,_from uuid,_source uuid,_to uuid,_other uuid,_expected_from uuid[],_expected_other uuid[]) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE a public.reservations; b public.reservations; ta public.restaurant_tables; tb public.restaurant_tables; ra public.rooms; rb public.rooms; ids_a uuid[]; ids_b uuid[]; cfg jsonb; rec record;
BEGIN
 IF NOT public.can_use_restaurant(_rid) THEN RAISE EXCEPTION 'Accesso richiesto'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_rid::text,0));
 SELECT * INTO a FROM public.reservations WHERE id=_from AND restaurant_id=_rid AND deleted_at IS NULL AND status='confirmed' FOR UPDATE;
 IF NOT FOUND OR a.table_ids IS DISTINCT FROM _expected_from OR NOT _source=ANY(a.table_ids) THEN RAISE EXCEPTION 'La comitiva è cambiata: aggiorna'; END IF;
 IF _source=_to THEN RAISE EXCEPTION 'Seleziona un altro tavolo'; END IF;
 SELECT * INTO ta FROM public.restaurant_tables WHERE id=_source AND restaurant_id=_rid;
 SELECT * INTO tb FROM public.restaurant_tables WHERE id=_to AND restaurant_id=_rid;
 IF ta.id IS NULL OR tb.id IS NULL THEN RAISE EXCEPTION 'Tavolo non disponibile'; END IF;
 SELECT * INTO ra FROM public.rooms WHERE id=ta.room_id AND restaurant_id=_rid;
 SELECT * INTO rb FROM public.rooms WHERE id=tb.room_id AND restaurant_id=_rid;
 ids_a:=array_replace(a.table_ids,_source,_to);
 IF _to=ANY(a.table_ids) THEN RAISE EXCEPTION 'Tavolo già nella stessa comitiva'; END IF;
 IF _other IS NOT NULL THEN
  SELECT * INTO b FROM public.reservations WHERE id=_other AND restaurant_id=_rid AND deleted_at IS NULL AND status='confirmed' FOR UPDATE;
  IF NOT FOUND OR b.id=a.id OR b.date<>a.date OR b.shift<>a.shift OR b.table_ids IS DISTINCT FROM _expected_other OR NOT _to=ANY(b.table_ids) OR _source=ANY(b.table_ids) THEN RAISE EXCEPTION 'La destinazione è cambiata: aggiorna'; END IF;
  ids_b:=array_replace(b.table_ids,_to,_source);
 END IF;
 IF NOT public.room_service_open(rb,a.date,a.shift) OR (b.id IS NOT NULL AND NOT public.room_service_open(ra,b.date,b.shift)) THEN RAISE EXCEPTION 'Sala chiusa'; END IF;
 IF a.people>(SELECT coalesce(sum(greatest(t.coperti_max,t.seats)),0) FROM public.restaurant_tables t WHERE t.id=ANY(ids_a) AND t.restaurant_id=_rid) OR (b.id IS NOT NULL AND b.people>(SELECT coalesce(sum(greatest(t.coperti_max,t.seats)),0) FROM public.restaurant_tables t WHERE t.id=ANY(ids_b) AND t.restaurant_id=_rid)) THEN RAISE EXCEPTION 'Capienza insufficiente'; END IF;
 SELECT settings INTO cfg FROM public.restaurants WHERE id=_rid;
 FOR rec IN SELECT a.id AS id,a.time AS time,a.duration_min AS duration_min,a.buffer_min AS buffer_min,ids_a AS ids UNION ALL SELECT b.id,b.time,b.duration_min,b.buffer_min,ids_b WHERE b.id IS NOT NULL LOOP
  IF EXISTS(SELECT 1 FROM public.reservations o WHERE o.restaurant_id=_rid AND o.date=a.date AND o.shift=a.shift AND o.deleted_at IS NULL AND o.status='confirmed' AND NOT o.no_show AND o.id<>a.id AND (b.id IS NULL OR o.id<>b.id) AND o.table_ids && rec.ids AND split_part(o.time,':',1)::int*60+split_part(o.time,':',2)::int < CASE WHEN coalesce(rec.duration_min,(cfg->>'duration')::int,90)<0 THEN 1440 ELSE split_part(rec.time,':',1)::int*60+split_part(rec.time,':',2)::int+coalesce(rec.duration_min,(cfg->>'duration')::int,90)+coalesce(rec.buffer_min,(cfg->>'buffer')::int,15) END AND split_part(rec.time,':',1)::int*60+split_part(rec.time,':',2)::int < CASE WHEN coalesce(o.duration_min,(cfg->>'duration')::int,90)<0 THEN 1440 ELSE split_part(o.time,':',1)::int*60+split_part(o.time,':',2)::int+coalesce(o.duration_min,(cfg->>'duration')::int,90)+coalesce(o.buffer_min,(cfg->>'buffer')::int,15) END) THEN RAISE EXCEPTION 'Il tavolo ha un altro impegno incompatibile'; END IF;
 END LOOP;
 UPDATE public.reservations SET table_ids=ids_a,outside=rb.environment='esterno' WHERE id=a.id;
 IF b.id IS NOT NULL THEN UPDATE public.reservations SET table_ids=ids_b,outside=ra.environment='esterno' WHERE id=b.id; END IF;
END $$;
REVOKE ALL ON FUNCTION public.live_reservation_event(uuid,uuid,text,jsonb),public.live_walkin(integer,uuid,text,boolean),public.live_transfer(uuid,uuid,uuid,uuid,uuid,uuid[],uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.live_reservation_event(uuid,uuid,text,jsonb),public.live_walkin(integer,uuid,text,boolean),public.live_transfer(uuid,uuid,uuid,uuid,uuid,uuid[],uuid[]) TO authenticated,service_role;