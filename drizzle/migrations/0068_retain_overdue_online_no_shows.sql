CREATE OR REPLACE FUNCTION public.cancel_overdue_online_bookings()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE venue record; changed integer; total integer:=0;
BEGIN
 FOR venue IN SELECT id,timezone,no_show_tolerance_minutes FROM public.restaurants LOOP
  PERFORM pg_advisory_xact_lock(hashtextextended(venue.id::text,0));
  UPDATE public.reservations SET no_show=true
  WHERE restaurant_id=venue.id AND channel='online' AND status='confirmed'
   AND deleted_at IS NULL AND NOT arrived AND NOT no_show AND NOT delay_notified
   AND date=(now() AT TIME ZONE venue.timezone)::date
   AND time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
   AND now() > ((date::text||' '||time)::timestamp AT TIME ZONE venue.timezone)+make_interval(mins=>venue.no_show_tolerance_minutes);
  GET DIAGNOSTICS changed=ROW_COUNT; total:=total+changed;
 END LOOP;
 RETURN total;
END $function$;
COMMENT ON FUNCTION public.cancel_overdue_online_bookings() IS 'Marks overdue online bookings as visible no-shows; does not delete bookings or remove table references. Existing job name retained for compatibility.';