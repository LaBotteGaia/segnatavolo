CREATE OR REPLACE FUNCTION public.live_walkin(_people integer,_table uuid,_name text,_limited boolean DEFAULT false) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE result uuid;
BEGIN
 PERFORM set_config('app.live_event','yes',true);
 IF _limited THEN PERFORM public.seat_walkin_limited(_people,_table,_name); ELSE result:=public.create_service_walkin(_people,_table,_name); END IF;
 PERFORM set_config('app.live_event','',true);
 RETURN result;
END $$;