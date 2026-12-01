# NexDesk — Evidencias del chat con IA y herramientas MCP

**Proyecto:** NexDesk · **Equipo:** 04 · **Grupo:** 8AA · **Asignatura:** Programación Lógica y Funcional
**Fecha de pruebas:** 30 de noviembre de 2026 · **Commit base:** `144eb60`

## 1. Alcance

Pruebas del chat (`/chat`) con Gemini 3.5 Flash-Lite (nivel gratuito) y las cuatro herramientas MCP. Este documento separa las pruebas **automatizadas** de las **manuales**. No sustituye a [mcp-tools-tests.md](mcp-tools-tests.md), que contiene las pruebas de la etapa 5 (herramientas MCP sin IA, con los tres roles).

## 2. Pruebas automatizadas (IA simulada; MCP, PostgreSQL y MongoDB reales)

Script: `backend/scripts/test-chat-integration.ts` (`npm run test:chat:integration`). Salida completa, con todas las comprobaciones en `OK`: [chat-integration-output.txt](chat-integration-output.txt).

| Sección | Qué comprueba |
|---|---|
| 1. Empleado | Recibe `get_my_account`, `list_tickets`, `create_ticket` y `get_conversation_history`; MCP real devuelve su identidad (`employee`) |
| 2. Persistencia | El turno se guarda en MongoDB en el orden `user → assistant → tool → assistant`, con la llamada y su resultado |
| 3. Administrador | Recibe `get_my_account` y **no** recibe `create_ticket` |
| 4. Llamada forzada | Un modelo simulado propone `create_ticket` como administrador y como técnico: se rechaza como error, el modelo recibe ese error y **no se crea ningún ticket** en PostgreSQL |

El bucle de Function Calling (límites, validación, fallos del proveedor) tiene su propia salida: [chat-loop-output.txt](chat-loop-output.txt).

## 3. Pruebas manuales con Gemini

Backend, servidor MCP y frontend en local, con Gemini real. Son manuales porque cada solicitud consume la cuota gratuita (60 al día en este proyecto). Resultados reportados por el equipo; las capturas están pendientes (sección 5).

| Herramienta | Resultado |
|---|---|
| `get_my_account` | Devolvió los datos de la cuenta autenticada (rol administrador, organización Demo Corp, plan Free) |
| `list_tickets` | Devolvió los 15 tickets de Demo Corp |
| `create_ticket` | Un empleado creó el ticket 17 (prioridad `low`). **Verificado en PostgreSQL:** `reported_by` es `empleado@test.com`, rol `employee`, creado el 2026-12-01 02:36:12 UTC |
| `get_conversation_history` | Al inicio no estaba disponible para Gemini (faltaba en `allowedNames` de `chatService.ts`). Tras añadirla: sin `conversationId` devolvió 5 conversaciones; con `conversationId`, 6 registros (usuario, asistente y resultado de herramienta) |

## 4. Restricción por rol en el chat

`create_ticket` se bloquea a administradores y técnicos en cuatro puntos independientes: no se ofrece al modelo (`getAvailableTools`), el bucle de Function Calling revalida el nombre, `executeMcpTool` revalida otra vez y el servicio `createTicket` responde 403 si el rol no es `employee`. En el chat, al administrador la herramienta ni siquiera se le ofrece, así que no recibe un 403; ese error solo se observa en las pruebas directas de la etapa 5. Las secciones 3 y 4 de la prueba automatizada verifican la oferta y el rechazo de una llamada forzada.

## 5. Limitaciones y pendientes

- Las pruebas con Gemini real son manuales y aún no tienen capturas adjuntas.
- Falta confirmar en MongoDB que el mensaje de herramienta de la creación del ticket 17 pertenece a la conversación del empleado (las conversaciones se filtran por usuario).
- El límite de mensajes por plan no se aplica: `chat_usage_daily` se lee, pero todavía no se escribe.
- La cuota gratuita de Gemini es compartida por todo el proyecto; cada vuelta de herramientas consume una solicitud.
