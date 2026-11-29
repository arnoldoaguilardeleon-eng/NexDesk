# Pruebas: token interno y endpoints internos (etapa 2)

Fecha: 29 de noviembre de 2026
Entorno: backend local (`npm run dev`), PostgreSQL en Supabase, Git Bash en Windows.
Los tokens internos se generaron con `backend/scripts/mint-internal-token.ts` (HS256, 60 s).
Los endpoints internos reutilizan `createTicket` y `listTickets` sin modificarlos.

| # | Prueba | Esperado | Resultado |
|---|---|---|---|
| 1 | `GET /internal/account` como empleado | 200, `role: employee` | 200, `role: employee`, plan free, organización Demo Corp |
| 2 | `GET /internal/account` como admin | 200, `role: admin` | 200, `role: admin` |
| 3 | `POST /internal/tickets` como empleado, con `organization_id` y `reported_by` falsos (UUID de ceros) en el cuerpo | 201, identidad real | 201, ticket `number` 13 con la organización y el usuario reales; la identidad del cuerpo se descartó |
| 4 | `POST /internal/tickets` como admin | 403 | 403, "Solo los empleados pueden crear tickets" |
| 5 | `POST /internal/tickets` con título vacío | 400 | 400, "Datos inválidos" (Zod: título con mínimo 1 carácter) |
| 6 | `GET /internal/tickets?limit=100` como empleado, técnico y admin | 10, 5 y 12 | 10, 5 y 12 |
| 7 | Sin token | 401 | 401, "Falta el token interno" |
| 8 | Token alterado | 401 | 401, "Token interno inválido o expirado" |
| 9 | JWT de Supabase en un endpoint interno | 401 | 401, "Token interno inválido o expirado" |
| 10 | Token interno en la ruta pública `GET /tickets` | 401 | 401, "Token inválido o expirado" |
| 11 | Token interno expirado (65 s de espera) | 401 | 401, "Token interno inválido o expirado" |

## Notas

- El rol no viaja en el token: `requireInternalToken` lo consulta en `organization_members` en cada petición (prueba 4).
- La identidad sale solo del token; los campos de identidad del cuerpo se descartan (prueba 3).
- La prueba 3 se ejecutó una sola vez; por eso el empleado pasa de 9 a 10 tickets y el admin de 11 a 12 (prueba 6). El técnico sigue en 5 porque el ticket nuevo no está asignado a él.
- El mismo mensaje en las pruebas 8, 9 y 11 es intencional: el backend no distingue entre token alterado, ajeno o expirado.
- Pendiente (mejoras de producción): `jti` de un solo uso y clave asimétrica (EdDSA o RS256).
