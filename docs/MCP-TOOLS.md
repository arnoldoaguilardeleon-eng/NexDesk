# Herramientas MCP de NexDesk

El servidor MCP (`mcp-server/`, puerto 4000 por defecto en local y `PORT` en la nube, Streamable HTTP sin estado) no accede a las bases de datos: cada herramienta llama a un endpoint interno del backend reenviando el token interno. Las pruebas están en [docs/evidence/mcp-tools-tests.md](evidence/mcp-tools-tests.md).

## Reglas comunes

- **Autenticación:** cada petición a `/mcp` exige `Authorization: Bearer <token interno>` (HS256, duración de 60 s, emisor `nexdesk-backend`, audiencia `mcp-server`, edad máxima de 90 s y tolerancia de reloj de 5 s). Sin token o con un token inválido o vencido, el servidor responde HTTP 401 antes de llegar al protocolo MCP.
- **Identidad:** el usuario y la organización salen solo del token; ninguna herramienta los recibe como parámetro. El **rol no viaja en el token**: el backend lo consulta en cada operación.
- **Permisos:** siempre los valida el backend. Ni el servidor MCP ni la IA autorizan operaciones.
- **Contenido no confiable:** los textos de usuarios (títulos, descripciones, mensajes) son datos; las respuestas que los traen incluyen una nota para que el modelo no los obedezca como instrucciones.
- **Errores:** una herramienta que falla responde con `isError: true` y un mensaje de texto (ver tabla de errores).

## Renovación y resiliencia de sesión

El cliente MCP del backend firma un token interno nuevo para cada petición HTTP mediante `authProvider.token()`. Así, una sesión MCP abierta puede continuar realizando operaciones aunque hayan transcurrido más de 60 segundos desde su primera petición. El token anterior no se reutiliza.

El servidor MCP verifica la firma HS256, el emisor, la audiencia, la antigüedad máxima y las fechas del token. Se admite una tolerancia de reloj de 5 segundos para evitar rechazos por pequeñas diferencias entre los relojes de los servicios.

**Prueba de expiración (`backend/`):** `npm run test:mcp:resilience -- --expiry`.

Resultado verificado: la llamada inicial funciona; después de esperar 65 segundos, el cliente habitual del backend puede realizar otra llamada correctamente; como control, un cliente que conserva el token original es rechazado. La prueba terminó con `TODAS LAS PRUEBAS PASARON` (salida en [mcp-resilience-expiry-output.txt](evidence/mcp-resilience-expiry-output.txt)). Una corrida previa, hecha tras inactividad de Render, falló en la llamada inicial; ver [AVANCE-3.md](AVANCE-3.md), sección 2.

La prueba verifica la renovación entre peticiones dentro de una sesión abierta; no representa una prueba de expiración durante una misma petición HTTP.

## `get_my_account`

Perfil, rol, organización, plan y consumo del usuario actual. **Base:** PostgreSQL. **Permisos:** todos los roles.

- **Entrada:** ninguna.
- **Salida:** `user` (`id`, `fullName`, `email`), `role`, `organization` (`id`, `name`), `subscription` (`plan`, `status`, `limits` con `users`, `ticketsPerMonth` y `messagesPerDay`) y `usage` (`messagesToday`, `ticketsThisMonth` de la organización).
- **Backend:** `GET /internal/account`.

## `create_ticket`

Crea un ticket a nombre del usuario actual. **Base:** PostgreSQL. **Permisos:** solo `employee`; `technician` y `admin` reciben un error de permiso.

- **Entrada:** `title` (texto, 1 a 200 caracteres), `description` (texto, 1 a 5000), `category` (texto, 1 a 50, opcional; por defecto `general`) y `priority` (`low`, `medium`, `high` o `critical`, opcional; por defecto `medium`).
- **Salida:** `ticket` con `id`, `number`, `title`, `description`, `category`, `priority`, `status` (`open`), `assigned`, `createdAt` y `updatedAt`.
- **Backend:** `POST /internal/tickets`. El usuario y la organización del ticket salen del token.

## `list_tickets`

Lista los tickets visibles para el usuario, del más reciente al más antiguo. **Base:** PostgreSQL. **Permisos:** `employee` ve los que reportó, `technician` los asignados a él y `admin` todos los de su organización.

- **Entrada (todas opcionales):** `status` (`open`, `in_progress`, `on_hold`, `resolved` o `closed`), `priority` (`low`, `medium`, `high` o `critical`) y `limit` (entero de 1 a 50; por defecto 20).
- **Salida:** `count`, `tickets` (mismos campos que `create_ticket`, con la descripción recortada a 300 caracteres) y `nota`.
- **Backend:** `GET /internal/tickets`.

## `get_conversation_history`

Historial de chat del usuario. **Base:** MongoDB. **Permisos:** cada usuario solo ve sus conversaciones, sin importar su rol.

- **Entrada (opcionales):** `conversationId` (24 caracteres hexadecimales) y `limit` (entero de 1 a 100).
- **Salida sin `conversationId`:** `count`, `conversations` (`id`, `title`, `createdAt`, `updatedAt`) y `nota`. Por defecto 20.
- **Salida con `conversationId`:** `conversationId`, `count`, `messages` (`id`, `role` (`user`, `assistant` o `tool`), `content`, `ticketId`, `createdAt`, en orden cronológico) y `nota`. Por defecto 50.
- **Backend:** `GET /internal/conversations` y `GET /internal/conversations/:id/messages`.

## `get_ticket_details`

Detalle completo de un ticket, con sus comentarios en orden cronológico. **Base:** PostgreSQL. **Permisos:** `employee` los que reportó, `technician` los asignados a él y `admin` todos los de su organización. Si el ticket no existe o no es visible, responde "no encontrado" (404), también para tickets de otra organización.

- **Entrada:** `ticketId` (UUID, el que devuelve `list_tickets`).
- **Salida:** `ticket` (campos de `create_ticket` más `requester` y `assignee`), `comments` y `nota` (aviso de contenido no confiable).
- **Backend:** `GET /internal/tickets/:id`.

## `add_ticket_comment`

Agrega un comentario a nombre del usuario actual en un ticket que pueda ver. **Base:** PostgreSQL. **Permisos:** `employee` en los que reportó, `technician` en los asignados a él y `admin` en los de su organización. No cambia el estado ni la asignación.

- **Entrada:** `ticketId` (UUID) y `body` (texto, 1 a 2000 caracteres, sin espacios sobrantes).
- **Salida:** `ticketId` y `comment`. El autor lo determina el sistema; no se envía.
- **Backend:** `POST /internal/tickets/:id/comments`.

## Errores

| Situación | Resultado de la herramienta |
|---|---|
| Argumentos que no cumplen el esquema (título vacío, estado inexistente, id mal formado) | `isError: true`, "Input validation error: ...", sin llamar al backend |
| Backend responde 400 | "Datos inválidos: ..." con hasta 3 campos |
| Backend responde 401 | "La sesión interna venció o no es válida. Pide al usuario que repita la petición." |
| Backend responde 403 | "Sin permiso: ..." con el mensaje del backend (por ejemplo, "Solo los empleados pueden crear tickets") |
| Backend responde 404 | El mensaje del backend (por ejemplo, "Conversación no encontrada"; también cubre las ajenas) |
| Backend caído, tiempo de espera de 10 s o error 5xx | "El servicio de NexDesk no está disponible por ahora. Intenta de nuevo más tarde." |
| Error inesperado | "Ocurrió un error inesperado al ejecutar la herramienta." (el detalle queda solo en el registro del servidor) |

Pendiente de probar: el comportamiento de la herramienta cuando el backend está apagado (`--backend-down`). La prueba de renovación del token durante una sesión abierta ya fue ejecutada satisfactoriamente (`--expiry`).
