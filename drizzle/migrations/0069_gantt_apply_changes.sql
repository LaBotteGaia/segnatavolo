CREATE OR REPLACE FUNCTION public.gantt_apply_changes(_rid uuid, _changes jsonb, _override_locks boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE c jsonb; r public.reservations; ids uuid[]; exp uuid[]; changed uuid[] := '{}'; d date; sh text; cfg jsonb; dur int; buf int;
BEGIN
 IF NOT public.can_use_restaurant(_rid) THEN RAISE EXCEPTION 'Accesso richiesto'; END IF;
 IF _changes IS NULL OR jsonb_typeof(_changes)<>'array' OR jsonb_array_length(_changes)=0 OR jsonb_array_length(_changes)>80 THEN RAISE EXCEPTION 'Nessuna modifica da salvare'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_rid::text,0));
 FOR c IN SELECT * FROM jsonb_array_elements(_changes) LOOP
  exp := ARRAY(SELECT x::uuid FROM jsonb_array_elements_text(coalesce(c->'expected','[]'::jsonb)) x);
  ids := ARRAY(SELECT x::uuid FROM jsonb_array_elements_text(coalesce(c->'to','[]'::jsonb)) x);
  SELECT * INTO r FROM public.reservations WHERE id=(c->>'id')::uuid AND restaurant_id=_rid AND deleted_at IS NULL AND status='confirmed' FOR UPDATE;
  IF NOT FOUND OR r.table_ids IS DISTINCT FROM exp OR r.id=ANY(changed) THEN RAISE EXCEPTION 'La sala è cambiata nel frattempo: aggiorna e riprova'; END IF;
  IF d IS NULL THEN d:=r.date; sh:=r.shift; ELSIF r.date<>d OR r.shift<>sh THEN RAISE EXCEPTION 'Le prenotazioni appartengono a turni diversi'; END IF;
  IF r.tavolo_bloccato AND NOT _override_locks THEN RAISE EXCEPTION 'Prenotazione bloccata col lucchetto: serve la conferma'; END IF;
  IF cardinality(ids)>0 THEN
   IF (SELECT count(DISTINCT t.id) FROM public.restaurant_tables t WHERE t.id=ANY(ids) AND t.restaurant_id=_rid)<>cardinality(ids) THEN RAISE EXCEPTION 'Tavolo non disponibile'; END IF;
   IF EXISTS(SELECT 1 FROM public.restaurant_tables t JOIN public.rooms ro ON ro.id=t.room_id WHERE t.id=ANY(ids) AND NOT t.id=ANY(r.table_ids) AND NOT public.room_service_open(ro,r.date,r.shift)) THEN RAISE EXCEPTION 'Sala chiusa'; END IF;
   IF r.people>(SELECT coalesce(sum(greatest(t.coperti_max,t.seats)),0) FROM public.restaurant_tables t WHERE t.id=ANY(ids) AND t.restaurant_id=_rid) THEN RAISE EXCEPTION 'Capienza insufficiente'; END IF;
  END IF;
  UPDATE public.reservations SET table_ids=ids, extra_sponde=0, extra_barelle=0,
   ha_posti_scomodi=coalesce((c->>'scomodi')::boolean,false),
   outside=CASE WHEN cardinality(ids)>0 THEN coalesce((SELECT bool_or(ro.environment='esterno') FROM public.restaurant_tables t JOIN public.rooms ro ON ro.id=t.room_id WHERE t.id=ANY(ids)),outside) ELSE outside END
  WHERE id=r.id;
  changed := changed || r.id;
 END LOOP;
 SELECT settings INTO cfg FROM public.restaurants WHERE id=_rid;
 dur := coalesce((cfg->>'duration')::int,90); buf := coalesce((cfg->>'buffer')::int,15);
 IF EXISTS(
  WITH live AS (
   SELECT x.id, x.table_ids, x.time ~ '^\d{1,2}:\d{2}$' AS timed,
    CASE WHEN x.time ~ '^\d{1,2}:\d{2}$' THEN split_part(x.time,':',1)::int*60+split_part(x.time,':',2)::int END AS s,
    coalesce(x.duration_min,dur) AS du, coalesce(x.buffer_min,buf) AS bu
   FROM public.reservations x
   WHERE x.restaurant_id=_rid AND x.date=d AND x.shift=sh AND x.deleted_at IS NULL AND x.status='confirmed' AND NOT x.no_show AND cardinality(x.table_ids)>0)
  SELECT 1 FROM live a JOIN live o ON o.id<>a.id AND o.table_ids && a.table_ids
  WHERE a.id=ANY(changed) AND (NOT a.timed OR NOT o.timed
   OR (a.s < CASE WHEN o.du<0 THEN 1440 ELSE o.s+o.du+o.bu END AND o.s < CASE WHEN a.du<0 THEN 1440 ELSE a.s+a.du+a.bu END))
 ) THEN RAISE EXCEPTION 'Due prenotazioni si sovrapporrebbero sullo stesso tavolo'; END IF;
END $function$;

REVOKE ALL ON FUNCTION public.gantt_apply_changes(uuid, jsonb, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gantt_apply_changes(uuid, jsonb, boolean) TO authenticated, service_role;