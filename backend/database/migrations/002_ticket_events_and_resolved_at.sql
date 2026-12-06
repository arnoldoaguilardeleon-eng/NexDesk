-- =========================================================
-- NexDesk - Migration 002
-- Fecha de resolución e historial de actividad de tickets
--
-- Qué agrega (todo aditivo; NO hace UPDATE ni DELETE de datos):
--   1. tickets.resolved_at (nullable) + 2 restricciones de consistencia
--   2. UNIQUE (id, organization_id) en tickets (para la FK compuesta)
--   3. Trigger que mantiene resolved_at cuando cambia el estado
--   4. Tabla ticket_events (historial de solo anexar) con índices
--   5. RLS activado y permisos revocados a anon/authenticated
--
-- Reversión: 002_rollback.sql
-- Comprobaciones: 002_verify.sql
--
-- Los permisos por rol (employee/technician/admin) los decide el
-- backend, que es la única vía de escritura. La base de datos
-- garantiza integridad (organización coherente, valores válidos,
-- historial inmutable), no reglas de rol.
-- =========================================================

BEGIN;

-- Falla rápido en lugar de quedar en cola detrás de otra transacción.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ---------------------------------------------------------
-- 0. Preflight: aborta si el esquema no es el esperado
--    o si la migración ya se aplicó (total o parcialmente).
-- ---------------------------------------------------------
DO $$
BEGIN
    IF to_regclass('public.tickets') IS NULL
       OR to_regclass('public.users') IS NULL
       OR to_regclass('public.organizations') IS NULL THEN
        RAISE EXCEPTION 'Preflight 002: faltan tablas base (tickets, users, organizations)';
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'tickets'
           AND column_name = 'resolved_at'
    ) THEN
        RAISE EXCEPTION 'Preflight 002: tickets.resolved_at ya existe';
    END IF;

    IF to_regclass('public.ticket_events') IS NOT NULL THEN
        RAISE EXCEPTION 'Preflight 002: public.ticket_events ya existe';
    END IF;

    IF to_regprocedure('public.set_ticket_resolved_at()') IS NOT NULL
       OR to_regprocedure('public.ticket_events_guard_update()') IS NOT NULL THEN
        RAISE EXCEPTION 'Preflight 002: ya existen funciones de esta migración';
    END IF;

    -- Foto del estado previo para compararlo al final.
    PERFORM set_config('nexdesk.m002_tickets_before',
                       (SELECT count(*) FROM public.tickets)::text, true);
END
$$;

-- ---------------------------------------------------------
-- 1. tickets.resolved_at
--    Nullable y sin DEFAULT: no reescribe la tabla y los tickets
--    existentes quedan con NULL (= "sin dato"). No se rellena.
-- ---------------------------------------------------------
ALTER TABLE public.tickets
    ADD COLUMN resolved_at timestamptz;

-- Solo un ticket resuelto/cerrado puede tener fecha de resolución.
-- (El inverso NO se exige: los tickets antiguos resueltos tienen NULL.)
ALTER TABLE public.tickets
    ADD CONSTRAINT tickets_resolved_at_status_chk
    CHECK (resolved_at IS NULL OR status IN ('resolved', 'closed'));

ALTER TABLE public.tickets
    ADD CONSTRAINT tickets_resolved_at_after_created_chk
    CHECK (resolved_at IS NULL OR resolved_at >= created_at);

-- Necesaria para la FK compuesta de ticket_events: garantiza que un
-- evento siempre pertenezca a la MISMA organización que su ticket.
-- (id ya es PK; esto solo habilita la referencia (id, organization_id).)
ALTER TABLE public.tickets
    ADD CONSTRAINT tickets_id_organization_uniq UNIQUE (id, organization_id);

-- ---------------------------------------------------------
-- 2. Trigger de resolved_at
--    Solo actúa cuando CAMBIA el estado (UPDATE OF status):
--      no final -> resolved/closed : resolved_at = now()
--      resolved/closed -> no final : resolved_at = NULL (reapertura)
--      resolved <-> closed         : se conserva
--    Así la fecha es coherente sin importar quién actualice
--    (API, MCP o un arreglo manual).
-- ---------------------------------------------------------
CREATE FUNCTION public.set_ticket_resolved_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF NEW.status IN ('resolved', 'closed')
           AND OLD.status NOT IN ('resolved', 'closed') THEN
            NEW.resolved_at := now();
        ELSIF NEW.status NOT IN ('resolved', 'closed') THEN
            NEW.resolved_at := NULL;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER tickets_set_resolved_at
BEFORE UPDATE OF status ON public.tickets
FOR EACH ROW
EXECUTE FUNCTION public.set_ticket_resolved_at();

-- ---------------------------------------------------------
-- 3. ticket_events: historial de actividad (solo anexar)
--    Los comentarios siguen en ticket_comments; la línea de tiempo
--    del detalle combina ambas tablas al leer.
--    from_value / to_value:
--      status_changed / priority_changed -> valores del enum
--      assigned / unassigned             -> UUID del técnico (texto)
-- ---------------------------------------------------------
CREATE TABLE public.ticket_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id uuid NOT NULL,
    organization_id uuid NOT NULL
        REFERENCES public.organizations(id) ON DELETE RESTRICT,
    -- NULL si el usuario se elimina (se conserva el evento, se anonimiza)
    -- o si lo originó el sistema.
    actor_id uuid
        REFERENCES public.users(id) ON DELETE SET NULL,
    -- Rol que tenía el actor EN ESE MOMENTO (no cambia si luego lo reasignan).
    actor_role text
        CHECK (actor_role IN ('employee', 'technician', 'admin')),
    -- Por dónde entró la acción: API REST, herramienta MCP (IA) o sistema.
    source text NOT NULL DEFAULT 'api'
        CHECK (source IN ('api', 'mcp', 'system')),
    type text NOT NULL
        CHECK (type IN ('created', 'status_changed', 'priority_changed',
                        'assigned', 'unassigned')),
    from_value text,
    to_value text,
    created_at timestamptz NOT NULL DEFAULT now(),

    -- El evento y el ticket deben compartir organización (aislamiento).
    CONSTRAINT ticket_events_ticket_org_fk
        FOREIGN KEY (ticket_id, organization_id)
        REFERENCES public.tickets (id, organization_id)
        ON DELETE CASCADE,

    -- Cada tipo exige su forma de datos. Se usa "IS NOT NULL AND ..."
    -- porque un CHECK que evalúa a NULL se acepta.
    CONSTRAINT ticket_events_payload_chk CHECK (
        CASE type
            WHEN 'created' THEN
                from_value IS NULL AND to_value IS NULL
            WHEN 'status_changed' THEN
                from_value IS NOT NULL AND to_value IS NOT NULL
                AND from_value IN ('open', 'in_progress', 'on_hold', 'resolved', 'closed')
                AND to_value   IN ('open', 'in_progress', 'on_hold', 'resolved', 'closed')
                AND from_value <> to_value
            WHEN 'priority_changed' THEN
                from_value IS NOT NULL AND to_value IS NOT NULL
                AND from_value IN ('low', 'medium', 'high', 'critical')
                AND to_value   IN ('low', 'medium', 'high', 'critical')
                AND from_value <> to_value
            WHEN 'assigned' THEN
                to_value IS NOT NULL
                AND to_value ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                AND (from_value IS NULL
                     OR from_value ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
                AND from_value IS DISTINCT FROM to_value
            WHEN 'unassigned' THEN
                from_value IS NOT NULL
                AND from_value ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                AND to_value IS NULL
            ELSE false
        END
    )
);

-- Línea de tiempo de un ticket.
CREATE INDEX ticket_events_ticket_created_idx
    ON public.ticket_events (ticket_id, created_at, id);

-- Reportes y auditoría por organización.
CREATE INDEX ticket_events_org_created_idx
    ON public.ticket_events (organization_id, created_at);

-- Acelera el ON DELETE SET NULL cuando se elimina un usuario.
CREATE INDEX ticket_events_actor_idx
    ON public.ticket_events (actor_id)
    WHERE actor_id IS NOT NULL;

-- Historial inmutable: el único UPDATE permitido es el que hace la
-- propia FK al eliminar un usuario (actor_id -> NULL).
-- DELETE sí se permite (cascada al eliminar un ticket).
CREATE FUNCTION public.ticket_events_guard_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF NEW.actor_id IS NOT NULL
       OR (to_jsonb(NEW) - 'actor_id') IS DISTINCT FROM (to_jsonb(OLD) - 'actor_id') THEN
        RAISE EXCEPTION 'ticket_events es de solo anexar: UPDATE no permitido'
            USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER ticket_events_guard_update
BEFORE UPDATE ON public.ticket_events
FOR EACH ROW
EXECUTE FUNCTION public.ticket_events_guard_update();

COMMENT ON TABLE public.ticket_events IS
    'Historial de actividad de tickets. Solo anexar. Escribe unicamente el backend, en la misma transaccion que el cambio.';
COMMENT ON COLUMN public.tickets.resolved_at IS
    'Momento en que el ticket paso a resolved/closed. NULL = abierto o sin dato (tickets anteriores a la migracion 002).';

-- ---------------------------------------------------------
-- 4. Seguridad: RLS sin políticas (denegar por defecto) y sin
--    permisos para los roles de la API pública de Supabase.
--    El backend usa su conexión directa a PostgreSQL.
-- ---------------------------------------------------------
ALTER TABLE public.ticket_events ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        EXECUTE 'REVOKE ALL ON public.ticket_events FROM anon';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        EXECUTE 'REVOKE ALL ON public.ticket_events FROM authenticated';
    END IF;
END
$$;

-- ---------------------------------------------------------
-- 5. Postcondición: ningún dato existente cambió.
-- ---------------------------------------------------------
DO $$
DECLARE
    before_count bigint := current_setting('nexdesk.m002_tickets_before')::bigint;
    after_count  bigint := (SELECT count(*) FROM public.tickets);
    with_date    bigint := (SELECT count(*) FROM public.tickets WHERE resolved_at IS NOT NULL);
    n_events     bigint := (SELECT count(*) FROM public.ticket_events);
BEGIN
    IF before_count <> after_count THEN
        RAISE EXCEPTION 'Postcondicion 002: cambio el numero de tickets (% -> %)', before_count, after_count;
    END IF;
    IF with_date <> 0 OR n_events <> 0 THEN
        RAISE EXCEPTION 'Postcondicion 002: se esperaban 0 resolved_at y 0 eventos (hay % y %)', with_date, n_events;
    END IF;
END
$$;

COMMIT;
