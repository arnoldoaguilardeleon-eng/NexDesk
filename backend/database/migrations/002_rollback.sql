-- =========================================================
-- NexDesk - Rollback de la migración 002
--
-- ADVERTENCIA: elimina la tabla ticket_events (todo el historial) y la
-- columna tickets.resolved_at (todas las fechas de resolución).
-- Los tickets, comentarios y demás datos NO se tocan.
--
-- Protección: si hay eventos o fechas de resolución, el script se
-- detiene. Primero exporta esos datos (consulta de ejemplo en 002_verify.sql) y,
-- solo si quieres descartarlos, agrega esta línea justo después de BEGIN:
--
--     SET LOCAL nexdesk.allow_data_loss = 'on';
-- =========================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
DECLARE
    n_events bigint := 0;
    n_dates  bigint := 0;
BEGIN
    IF to_regclass('public.ticket_events') IS NOT NULL THEN
        SELECT count(*) INTO n_events FROM public.ticket_events;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'tickets'
           AND column_name = 'resolved_at'
    ) THEN
        EXECUTE 'SELECT count(*) FROM public.tickets WHERE resolved_at IS NOT NULL' INTO n_dates;
    END IF;

    IF (n_events > 0 OR n_dates > 0)
       AND coalesce(current_setting('nexdesk.allow_data_loss', true), '') <> 'on' THEN
        RAISE EXCEPTION
            'Rollback 002 detenido: hay % eventos y % fechas de resolucion que se perderian. Exportalos y, si quieres continuar, agrega SET LOCAL nexdesk.allow_data_loss = ''on''; tras BEGIN.',
            n_events, n_dates;
    END IF;
END
$$;

-- Orden inverso al de creación.
DROP TABLE IF EXISTS public.ticket_events;            -- elimina sus índices y trigger
DROP FUNCTION IF EXISTS public.ticket_events_guard_update();

DROP TRIGGER IF EXISTS tickets_set_resolved_at ON public.tickets;
DROP FUNCTION IF EXISTS public.set_ticket_resolved_at();

ALTER TABLE public.tickets DROP CONSTRAINT IF EXISTS tickets_resolved_at_status_chk;
ALTER TABLE public.tickets DROP CONSTRAINT IF EXISTS tickets_resolved_at_after_created_chk;
ALTER TABLE public.tickets DROP CONSTRAINT IF EXISTS tickets_id_organization_uniq;
ALTER TABLE public.tickets DROP COLUMN IF EXISTS resolved_at;

COMMIT;
