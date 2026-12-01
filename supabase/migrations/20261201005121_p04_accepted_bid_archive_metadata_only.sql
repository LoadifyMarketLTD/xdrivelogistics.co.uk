CREATE OR REPLACE FUNCTION public.fn_lock_accepted_bid()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status = 'accepted' THEN
      RAISE EXCEPTION 'Accepted bid % cannot be deleted.', OLD.id USING ERRCODE = '23514';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.status = 'accepted' THEN
    -- Only the trusted, authorized server may change archive metadata.
    -- Compare every other column, including future columns, fail closed.
    IF current_setting('role', true) = 'service_role'
       AND (to_jsonb(NEW) - ARRAY['poster_archived_at','bidder_archived_at','updated_at'])
           = (to_jsonb(OLD) - ARRAY['poster_archived_at','bidder_archived_at','updated_at'])
       AND NOT (NEW.poster_archived_at IS DISTINCT FROM OLD.poster_archived_at
                AND NEW.bidder_archived_at IS DISTINCT FROM OLD.bidder_archived_at)
    THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Accepted bid % is immutable — field "%" cannot be changed.', OLD.id, TG_OP USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$function$;
