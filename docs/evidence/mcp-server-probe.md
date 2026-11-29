# Prueba mínima del servidor MCP (etapa 3)

Fecha: 29 de noviembre de 2026
Entorno: Windows con Git Bash, Node v24.19.0. Servidor MCP local en el puerto 4000 (`npm run dev` en `mcp-server/`).
SDK de MCP v2 con versiones exactas: `@modelcontextprotocol/server` 2.4.0, `client` 2.4.0, `node` 2.1.2, `express` 2.0.2; `jose` 6.2.15; `zod` 4.6.7.
Cliente de prueba: `mcp-server/scripts/probe-client.ts` (sin IA). El token interno de 60 s se generó con `backend/scripts/mint-internal-token.ts` para `empleado@test.com`.

Esta prueba usa una herramienta temporal, `ping`, que devuelve el usuario y la organización del token. Aún no hay herramientas de negocio ni llamadas al backend.

| # | Prueba | Esperado | Resultado |
|---|---|---|---|
| 1 | `tools/list` con el cliente MCP del SDK | Descubre la herramienta | OK: `ping` |
| 2 | Instrucciones del servidor para el modelo | Presentes | OK |
| 3 | `tools/call ping` | `ok: true` con usuario y organización | OK: usuario y organización reales del empleado de Demo Corp |
| 4 | La identidad sale del token | `userId` igual al `sub` del token | OK |
| 5 | Petición sin token | 401 | OK |
| 6 | Token alterado | 401 | OK |
| 7 | Token firmado con otro secreto | 401 | OK |
| 8 | Token con audiencia incorrecta | 401 | OK |
| 9 | `GET /mcp` (modo sin estado) | 405 | OK |

Resultado: `TODAS LAS PRUEBAS PASARON`.

## Notas

- El servidor MCP solo verifica el token interno (HS256, emisor `nexdesk-backend`, audiencia `mcp-server`, edad máxima 90 s); nunca lo firma ni accede a las bases de datos.
- Modo sin estado: se crea un servidor por petición y la identidad del token viaja solo dentro de esa petición.
- El caso de token expirado no se repitió aquí; se probó en el backend (`internal-endpoints-tests.md`, prueba 11) con la misma librería y opciones.
- Pendiente: las herramientas reales, que llamarán a los endpoints internos del backend reenviando el token.
