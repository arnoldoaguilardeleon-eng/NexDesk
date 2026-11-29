# Pruebas del cliente MCP del backend (etapa 6)

Fecha: 29 de noviembre de 2026
Entorno: Windows con Git Bash, Node v24.19.0. Backend local (puerto 3000) contra PostgreSQL en Supabase y MongoDB Atlas; servidor MCP local (puerto 4000).
SDK de MCP v2: `@modelcontextprotocol/client` 2.4.0 en el backend (misma versión exacta que en `mcp-server`).
Sin IA: el cliente del backend (`backend/src/mcp/client.ts`, función `withMcpClient`) descubre e invoca las herramientas del servidor MCP. Cada petición HTTP lleva un token interno recién firmado, porque `authProvider.token()` se invoca antes de cada petición. Las identidades salen de los correos `empleado@test.com`, `tecnico@test.com` y `admin@test.com`; no se pegan tokens a mano.

## Herramientas con los 3 roles (`scripts/test-mcp-client.ts`)

Corrida sin `--create`: 16 pruebas, todas OK. Corrida con `--create`: 18 pruebas, todas OK. La bandera `--create` se usó una sola vez en este script y creó el ticket número 15.

| Grupo | Prueba | Resultado |
|---|---|---|
| Descubrimiento | `listTools` desde el cliente del backend devuelve las 4 herramientas | OK |
| `get_my_account` | Rol employee, technician y admin | OK (3 pruebas) |
| `list_tickets` | Cada rol lista sin error: empleado 11, técnico 5, admin 13 (corrida sin `--create`) | OK (3 pruebas) |
| `list_tickets` | El admin ve al menos tantos como el empleado y el técnico | OK |
| `create_ticket` | Técnico y admin reciben "Sin permiso: Solo los empleados pueden crear tickets" | OK (2 pruebas) |
| `create_ticket` | Título vacío se rechaza con error de validación del servidor MCP | OK |
| `create_ticket` | Con `--create`: el empleado crea el ticket 15 y aparece en su lista | OK (2 pruebas) |
| `get_conversation_history` | Empleado y admin listan sus conversaciones (1 cada uno) | OK (2 pruebas) |
| `get_conversation_history` | El empleado lee los 2 mensajes de su conversación | OK |
| `get_conversation_history` | El empleado no lee la conversación del admin: "Conversación no encontrada" | OK |
| `get_conversation_history` | Id inválido se rechaza con error de validación | OK |

## Resiliencia (`scripts/test-mcp-resilience.ts`)

Se ejecuta una prueba a la vez: `--expiry` y `--backend-down`.

| Prueba | Resultado |
|---|---|
| `--expiry`: llamada inicial funciona | OK |
| `--expiry`: tras esperar 65 s con la sesión abierta (el token interno dura 60 s), el cliente del backend sigue funcionando porque firma un token nuevo por petición | OK |
| `--expiry`: control con un token fijo firmado al inicio, misma llamada tras la espera | Falla con `UnauthorizedError` (resultado esperado; demuestra que la espera sí vence tokens) |
| `--backend-down`: el script verifica antes que el backend no responda; con el backend encendido se niega a contar la prueba | OK |
| `--backend-down`: la herramienta devuelve un error de herramienta, sin colgarse ni lanzar excepción | OK |
| `--backend-down`: el mensaje es "El servicio de NexDesk no está disponible por ahora. Intenta de nuevo más tarde." | OK |
| `--backend-down`: el mensaje no filtra `ECONNREFUSED`, direcciones ni puertos | OK |

## Observación durante las pruebas

En las dos primeras ejecuciones de `--backend-down`, Windows imprimió al final `Assertion failed: !(handle->flags & UV_HANDLE_CLOSING), file src\win\async.c, line 94`, después de mostrar los resultados. Aparecía al terminar el proceso con `process.exit()`. Se cambió a `process.exitCode = ...` y en la siguiente ejecución el mensaje no apareció y el código de salida fue 0. Se trata como una causa probable, no demostrada.

## Cómo reproducir

Con el servidor MCP (`mcp-server/`, `npm run dev`) y el backend (`backend/`, `npm run dev`) encendidos, desde `backend/`:

```bash
npm run test:mcp
npm run test:mcp -- --create
npm run test:mcp:resilience -- --expiry
```

Para `--backend-down`, apagar antes el backend (dejar encendido el servidor MCP):

```bash
npm run test:mcp:resilience -- --backend-down
```