-- =========================================================
-- NexDesk - Comprobaciones de la migración 002 (SOLO LECTURA,
-- salvo el bloque F, que corre dentro de una transacción que se revierte).
-- Ejecuta cada bloque por separado y compara con lo esperado.
-- =========================================================

-- ---------- ANTES de aplicar (estado de partida) ----------
-- A1. Quién eres, quién es dueño de tickets y si RLS está activo.
SELECT current_user AS conectado_como,
       t.tableowner AS dueno_de_tickets,
       c.relrowsecurity AS rls_activo
  FROM pg_tables t
  JOIN pg_class c ON c.oid = 'public.tickets'::regclass
 WHERE t.schemaname = 'public' AND t.tablename = 'tickets';

-- A2. Restricciones y triggers reales de tickets (compara con schema.sql).
SELECT conname, pg_get_constraintdef(oid) AS definicion
  FROM pg_constraint WHERE conrelid = 'public.tickets'::regclass ORDER BY conname;
SELECT tgname FROM pg_trigger WHERE tgrelid = 'public.tickets'::regclass AND NOT tgisinternal;

-- A3. Foto de los datos: guarda estos números.
SELECT status, count(*) FROM public.tickets GROUP BY status ORDER BY status;
SELECT count(*) AS total_tickets, max(updated_at) AS ultimo_updated_at FROM public.tickets;

-- ---------- DESPUÉS de aplicar ----------
-- B. Mismos totales que en A3; resolved_at debe ser NULL en todos.
SELECT count(*) AS total_tickets,
       max(updated_at) AS ultimo_updated_at,           -- igual que en A3
       count(resolved_at) AS con_resolved_at           -- esperado: 0
  FROM public.tickets;

-- C. Objetos creados (esperado: 3 restricciones, 2 triggers, 3 índices, RLS = true).
SELECT conname FROM pg_constraint
 WHERE conrelid IN ('public.tickets'::regclass, 'public.ticket_events'::regclass)
   AND conname IN ('tickets_resolved_at_status_chk','tickets_resolved_at_after_created_chk',
                   'tickets_id_organization_uniq','ticket_events_ticket_org_fk','ticket_events_payload_chk')
 ORDER BY conname;                                      -- esperado: 5 filas
SELECT tgname FROM pg_trigger
 WHERE NOT tgisinternal AND tgname IN ('tickets_set_resolved_at','ticket_events_guard_update');
SELECT indexname FROM pg_indexes
 WHERE tablename = 'ticket_events' AND indexname <> 'ticket_events_pkey';
SELECT relrowsecurity FROM pg_class WHERE oid = 'public.ticket_events'::regclass;

-- D. Permisos: anon y authenticated NO deben tener ninguno; el rol del backend sí.
SELECT grantee, privilege_type FROM information_schema.role_table_grants
 WHERE table_schema = 'public' AND table_name = 'ticket_events'
   AND grantee IN ('anon', 'authenticated');            -- esperado: 0 filas
SELECT has_table_privilege(current_user, 'public.ticket_events', 'INSERT') AS puede_insertar,
       has_table_privilege(current_user, 'public.ticket_events', 'SELECT') AS puede_leer;

-- E. Tickets antiguos resueltos/cerrados: quedan con resolved_at NULL ("sin dato").
SELECT status, count(*) AS total, count(resolved_at) AS con_fecha
  FROM public.tickets WHERE status IN ('resolved','closed') GROUP BY status;

-- F. Prueba funcional del trigger. TODO se revierte con ROLLBACK.
BEGIN;
  UPDATE public.tickets SET status = 'resolved'
   WHERE id = (SELECT id FROM public.tickets WHERE status = 'open' LIMIT 1)
  RETURNING number, status, resolved_at;                -- resolved_at = ahora
ROLLBACK;

-- ---------- Antes de un ROLLBACK de la migración ----------
-- Exportar lo que se perdería (guarda los resultados como CSV):
-- SELECT * FROM public.ticket_events ORDER BY created_at;
-- SELECT id, number, status, resolved_at FROM public.tickets WHERE resolved_at IS NOT NULL;
