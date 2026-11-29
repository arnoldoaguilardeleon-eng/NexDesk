# Pruebas de las herramientas MCP (etapa 5)

Fecha: 29 de noviembre de 2026
Entorno: Windows con Git Bash, Node v24.19.0. Backend local (puerto 3000) contra PostgreSQL en Supabase y MongoDB Atlas; servidor MCP local (puerto 4000).
SDK de MCP v2: `server` 2.4.0, `client` 2.4.0, `node` 2.1.2, `express` 2.0.2.
Sin IA: las herramientas se descubren e invocan con un cliente MCP (`mcp-server/scripts/test-tools.ts`). Los tokens internos de 60 s se generaron con `backend/scripts/mint-internal-token.ts` para `empleado@test.com`, `tecnico@test.com` y `admin@test.com`.
La bandera `--create` se usó una sola vez y creó el ticket número 14.

## Protocolo y autenticación (`scripts/probe-client.ts`)

| # | Prueba | Resultado |
|---|---|---|
| 1 | `tools/list` descubre las herramientas | OK |
| 2 | El servidor publica instrucciones para el modelo | OK |
| 3 | `get_my_account` responde sin error (rol employee) | OK |
| 4 | La identidad sale del token (`user.id` igual al `sub`) | OK |
| 5 | Sin token | OK, 401 |
| 6 | Token alterado | OK, 401 |
| 7 | Token firmado con otro secreto | OK, 401 |
| 8 | Token con audiencia incorrecta | OK, 401 |
| 9 | `GET /mcp` (modo sin estado) | OK, 405 |

## Herramientas con los 3 roles (`scripts/test-tools.ts`)

| Grupo | Prueba | Resultado |
|---|---|---|
| Descubrimiento | `tools/list` publica las 4 herramientas | OK |
| Descubrimiento | Ninguna herramienta tiene parámetros de identidad (usuario, organización, rol) | OK (4 pruebas) |
| `get_my_account` | Rol employee, technician y admin, organización Demo Corp | OK (3 pruebas) |
| `list_tickets` | El conteo de la herramienta coincide con el endpoint interno: empleado 10, técnico 5, admin 12 | OK (3 pruebas) |
| `list_tickets` | El admin ve al menos tantos como el empleado y el técnico | OK |
| `list_tickets` | Filtros `status=open` (7 tickets) y `priority=high` (3 tickets) | OK |
| `list_tickets` | Estado inválido se rechaza como error de herramienta | OK |
| `create_ticket` | Técnico y admin reciben "Solo los empleados pueden crear tickets" | OK (2 pruebas) |
| `create_ticket` | Título vacío se rechaza antes de llegar al backend | OK |
| `create_ticket` | El empleado crea el ticket 14 (estado `open`) y aparece en su lista | OK (2 pruebas) |
| `get_conversation_history` | Empleado y admin listan sus conversaciones | OK (2 pruebas) |
| `get_conversation_history` | El empleado lee los 2 mensajes de su conversación | OK |
| `get_conversation_history` | Empleado y técnico no leen la conversación del admin: "Conversación no encontrada" | OK (2 pruebas) |
| `get_conversation_history` | Id inválido se rechaza como error de herramienta | OK |

Resultado: `TODAS LAS PRUEBAS PASARON` en ambos scripts (9 y 26 comprobaciones).

## Notas

- Los conteos de `list_tickets` se midieron antes de crear el ticket 14; tras crearlo, el empleado pasa a 11 y el admin a 13.
- El aislamiento es por usuario y organización también en MongoDB: ni el admin ni el técnico acceden a conversaciones ajenas.
- No se probó aún el mensaje de error con el backend apagado ni el caso de un token que vence en medio de una llamada.
