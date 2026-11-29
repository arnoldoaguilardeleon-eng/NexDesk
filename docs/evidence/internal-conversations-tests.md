# Pruebas: endpoints internos de conversaciones (etapa 2b)

Fecha: 29 de noviembre de 2026
Entorno: backend local (`npm run dev`), MongoDB Atlas, Git Bash en Windows.
Endpoints: `GET /internal/conversations` y `GET /internal/conversations/:id/messages`.
Reutilizan `listConversations` y `getMessages` de `services/conversations.ts` sin modificarlo.
Datos de prueba creados una sola vez con `backend/scripts/seed-test-conversations.ts`
(1 conversación con 2 mensajes por usuario: empleado, técnico y admin).

| # | Prueba | Esperado | Resultado |
|---|---|---|---|
| A1 | Lista como empleado | 200, solo su conversación | 200, 1 conversación "Prueba 2b - empleado@test.com" |
| A2 | Lista como técnico | 200, solo su conversación | 200, 1 conversación "Prueba 2b - tecnico@test.com" |
| A3 | Lista como admin | 200, solo su conversación | 200, 1 conversación "Prueba 2b - admin@test.com" |
| B1 | Mensajes propios (empleado) | 200, 2 mensajes en orden | 200, `user` y luego `assistant` |
| B2 | Mensajes propios (admin) | 200, 2 mensajes en orden | 200, `user` y luego `assistant` |
| C1 | Empleado pide la conversación del admin | 404 | 404, "Conversación no encontrada" |
| C2 | Admin pide la conversación del empleado | 404 | 404, "Conversación no encontrada" |
| C3 | Técnico pide la conversación del empleado | 404 | 404, "Conversación no encontrada" |
| D | Id inválido | 400 | 400, "Id de conversación inválido" |
| E | `limit=0` | 400 | 400, "Parámetros inválidos" |
| F | Sin token | 401 | 401, "Falta el token interno" |

## Notas

- La identidad sale solo del token interno; el servicio filtra por `user_id` y `organization_id`.
- Ningún rol (ni admin) ve conversaciones de otro usuario: el aislamiento es por usuario, no por rol.
- La respuesta devuelve campos explícitos (`id`, `title`, `createdAt`, `updatedAt` y, en mensajes, `role`, `content`, `ticketId`, `createdAt`); no expone `user_id` ni `organization_id`.
- Las conversaciones de prueba quedan en Atlas (colecciones `conversations` y `messages`).
