# NexDesk: Avance 3

Equipo 04, grupo 8AA. Curso de Programación Lógica y Funcional, Unidad 4.

## 1. Despliegue (producción, Stripe en modo de prueba)

| Componente | Plataforma | URL |
|---|---|---|
| Frontend | Vercel (Hobby) | https://nex-desk-wmce.vercel.app |
| Backend | Render (Free) | https://nexdesk-backend-facr.onrender.com |
| Servidor MCP | Render (Free) | https://nexdesk-mcp.onrender.com |
| PostgreSQL / Auth | Supabase | (servicio gestionado) |
| Conversaciones | MongoDB Atlas | (servicio gestionado) |
| Pagos | Stripe, modo de prueba | destino de webhook "NexDesk Backend Render" |

Es el **despliegue de producción** de NexDesk, con **Stripe en modo de prueba**: no se procesan cobros reales. Los servicios gratuitos de Render se duermen tras unos 15 minutos sin tráfico; la primera petición puede tardar cerca de un minuto.

### Configuración de producción

- Backend y MCP: scripts `build` (tsc) y `start` (`node dist/index.js`). Render usa `npm install --include=dev && npm run build` y `npm start`.
- MCP: escucha en `0.0.0.0` y usa `PORT`. Variables: `BACKEND_URL`, `MCP_INTERNAL_JWT_SECRET`.
- Backend: `PORT` lo asigna Render. Variables (solo nombres): `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `MONGODB_URI`, `MONGODB_DB`, `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY`, `MCP_INTERNAL_JWT_SECRET`, `MCP_SERVER_URL`, `FRONTEND_ORIGIN`, `STRIPE_SECRET_KEY`, `STRIPE_PRO_PRICE_ID`, `STRIPE_WEBHOOK_SECRET`.
- Frontend: `VITE_API_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. En compilaciones de producción, `VITE_API_URL` es obligatoria (sin ella la página lanza un error en lugar de apuntar a localhost).
- MongoDB Atlas permite acceso desde cualquier IP (`0.0.0.0/0`) porque Render Free no tiene IP fija.
- Ningún secreto está versionado: los `.env` están en `.gitignore` y solo existe `frontend/.env.example`.

## 2. Verificaciones realizadas

### Local
- `npm run test:mcp` (backend): el cliente MCP descubre las **6 herramientas** y todas las pruebas pasan.
- `tsc --noEmit` de backend y MCP: sin errores. `npm run build` de ambos y `start` desde `dist/` verificados en local.
- Pruebas de las herramientas MCP (`npm run test:tools`), aislamiento entre organizaciones, 404 en tickets ajenos y validaciones: ver `docs/evidence/mcp-tools-tests.md`.
- Stripe en local con Stripe CLI: checkout, webhooks, pago fallido, cancelación, firma inválida, idempotencia, 403 y 409: ver `docs/evidence/stripe-*`.

### Nube
- Backend: `GET /health` devuelve `{"ok":true,"db":"up","mongo":"up"}` (Supabase y MongoDB conectados).
- MCP: `GET /health` devuelve `{"ok":true}`; `POST /mcp` sin token devuelve **401**.
- CORS: el backend permite el origen del frontend en Vercel (verificado con una petición OPTIONS).
- Login como administrador en el frontend desplegado (se muestra "Plan Pro activo").
- Chat de punta a punta como empleado: Vercel, backend, Gemini y MCP en Render; la herramienta `list_tickets` devolvió los 15 tickets del empleado.
- Chat como administrador: "Dame el detalle del ticket #16" usó `list_tickets` y `get_ticket_details` y devolvió el detalle completo del ticket.
- Webhook de Stripe en la nube: una firma inválida devuelve **400**; tras configurar el secreto del destino, un `invoice.paid` generado con `stripe trigger` se entregó con **200 OK**. Antes de corregir el secreto, las entregas recibieron 400 "Firma de Stripe inválida.".

Alcance: el evento de `stripe trigger` es sintético y su cliente no existe en la base de datos. Demuestra firma y entrega, no el cambio de plan de una organización; esa cadena se probó en local. Después, el 8 dic 2026 (UTC), se verificó en la nube un checkout completo con cambio de plan: ver [stripe-cloud-checkout-output.txt](evidence/stripe-cloud-checkout-output.txt).

### Resiliencia de autenticación MCP

Se ejecutó `npm run test:mcp:resilience -- --expiry` desde el backend local contra el servidor MCP desplegado en Render.

Resultados:
- La llamada inicial a `get_my_account` funcionó.
- Se mantuvo abierta la sesión y se esperaron 65 segundos, superando la duración de 60 segundos del token interno.
- El cliente MCP habitual del backend realizó una nueva llamada correctamente, obteniendo un token renovado.
- El cliente de control que conservaba el token original fue rechazado (`UnauthorizedError`).

**Resultado:** `TODAS LAS PRUEBAS PASARON`. Salida guardada: [mcp-resilience-expiry-output.txt](evidence/mcp-resilience-expiry-output.txt) (corrida del 7 dic 2026, con los `/health` del backend y del MCP respondiendo).

**Corrida fallida previa:** la primera corrida de ese día, hecha tras un periodo de inactividad de los servicios de Render, falló en «llamada inicial funciona» y pasó las otras dos comprobaciones; su salida está en [mcp-resilience-expiry-intento1-fallido.txt](evidence/mcp-resilience-expiry-intento1-fallido.txt). Repetida con ambos servicios activos, pasaron las tres. Coincide con un arranque en frío de Render Free, pero la causa no se confirmó: el script no imprime el detalle del error de la herramienta.

Esta prueba verifica la renovación del token entre peticiones y el rechazo del token anterior. No verifica la expiración durante una misma petición HTTP ni el comportamiento con el backend apagado.

## 3. Pendiente de verificar

- Un técnico asignado agrega un comentario a su ticket (`test-tools.ts --assigned=<uuid>`): la prueba existe pero **no se ha ejecutado**.
- `add_ticket_comment` desde el chat desplegado.
- Login como técnico en el frontend desplegado.

## 4. Decisiones de seguridad

- El backend valida autenticación, rol y organización; el MCP y la IA no deciden permisos.
- El MCP no accede a las bases de datos y exige un token interno firmado de corta duración. El verificador aplica una tolerancia de reloj de 5 segundos; la renovación del token entre peticiones se verificó mediante la prueba de resiliencia descrita en la sección 2.
- El servidor MCP imprime una advertencia del SDK por escuchar en `0.0.0.0` sin protección contra DNS rebinding. Es una decisión consciente: `/mcp` exige el token interno, no usa cookies ni sesiones, y en Render el Host público varía.
- El webhook verifica la firma con el cuerpo original y rechaza firmas inválidas.
- Los logs del backend redactan claves de Gemini.

## 5. Limitaciones

- Render Free se duerme y el primer acceso es lento.
- Las cuotas de los planes no están implementadas.
- No hay interfaz completa de gestión de tickets.
- No existen `assign_ticket` ni `update_ticket_status`.
- Gemini puede responder 503 por saturación; reintentar suele bastar.

## 6. Guion de demo

Antes: abrir `/health` del backend y del MCP unos minutos antes.

1. Mostrar el frontend desplegado e iniciar sesión como empleado.
2. Chat: "Muéstrame mis tickets" (usa `list_tickets` vía MCP).
3. Iniciar sesión como administrador y mostrar "Plan Pro activo".
4. Mostrar en Stripe (modo de prueba) la entrega `invoice.paid` con 200 al destino de Render.
5. Mostrar `/health` y la respuesta 401 del MCP sin token.

## 7. Bitácora

- Scripts `build`/`start` y MCP en `0.0.0.0` (commit `fb1498e`).
- URL del API obligatoria en producción y `.env.example` del frontend (commit `36f63ac`).
- Despliegue en Render y Vercel; webhook de Stripe configurado con 7 eventos.

## 8. Cumplimiento de los requisitos del Avance 3

| Requisito | Estado |
|---|---|
| Versión desplegada en staging o producción | Sí: despliegue de producción en Vercel y Render (sección 1), con Stripe en modo de prueba. |
| Al menos seis herramientas MCP | Sí: seis, documentadas en [MCP-TOOLS.md](MCP-TOOLS.md). |
| Chatbot con contexto real autorizado | Sí: verificado en la nube como empleado y como administrador (sección 2). |
| Flujo completo de pagos en modo de prueba | Checkout, webhooks, pago fallido y cancelación probados en local; en la nube se verificó la entrega del webhook (secciones 2 y 3). |
| Seguridad básica | Sección 4. |
| Pruebas y documentación | `docs/evidence/`, README y MCP-TOOLS. |
| Presentación y demostración | Guion en la sección 6. |

## 9. Cómo revisar

1. Abre los `/health` del backend y del MCP (Render Free tarda cerca de un minuto en despertar).
2. Entra a https://nex-desk-wmce.vercel.app con `empleado@test.com`, `tecnico@test.com` o `admin@test.com` (contraseña enviada por correo).
3. En el chat prueba «Muéstrame mis tickets» y «Dame el detalle del ticket #16» (como administrador).
4. Como administrador se muestra el plan Pro; el pago se prueba con la tarjeta de prueba de Stripe `4242 4242 4242 4242`.
5. Pruebas automatizadas y salidas: ver README, sección 10, y `docs/evidence/`.

## 10. Notas adicionales

- La migración 002 (`resolved_at` y `ticket_events`) está en el repositorio y no se ha aplicado a la base de la nube.
