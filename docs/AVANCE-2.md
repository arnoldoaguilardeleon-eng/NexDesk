# NexDesk: Avance 2 

**Materia:** Programación Lógica y Funcional, Unidad 4
**Equipo:** 04, Grupo 8AA
**Integrante:** Arnoldo Aguilar de León
**Fecha de entrega:** martes 1 de diciembre de 2026
**Repositorio:** https://github.com/arnoldoaguilardeleon-eng/NexDesk

Este documento describe el **estado real** del proyecto. Una funcionalidad solo aparece como hecha si tiene una prueba reproducible y su evidencia en `docs/evidence/`. El diseño original está en [AVANCE-1.md](AVANCE-1.md), que no se modifica.

---

## 1. Checklist de requisitos del Avance 2

| Requisito | Estado | Evidencia |
|---|---|---|
| Autenticación y roles con autorización en servidor | Hecho y probado | [auth-tests.md](evidence/auth-tests.md) |
| PostgreSQL conectado y usado | Hecho y probado | [tickets-tests.md](evidence/tickets-tests.md) |
| MongoDB conectado y usado | Hecho y probado (con script, endpoints internos, la herramienta `get_conversation_history` y el chat con Gemini) | [mongodb-tests.md](evidence/mongodb-tests.md), [internal-conversations-tests.md](evidence/internal-conversations-tests.md), [mcp-tools-tests.md](evidence/mcp-tools-tests.md), [chat-integration-tests.md](evidence/chat-integration-tests.md) |
| Tickets con reglas por rol y aislamiento por organización | Hecho y probado | [tickets-tests.md](evidence/tickets-tests.md) |
| Capa interna para MCP: token interno firmado y endpoints internos (cuenta, tickets, conversaciones) | Hecho y probado (11 pruebas de token y tickets, 11 de conversaciones) | [internal-endpoints-tests.md](evidence/internal-endpoints-tests.md), [internal-conversations-tests.md](evidence/internal-conversations-tests.md) |
| Servidor MCP con 4 herramientas (cuenta, crear y listar tickets, historial de conversaciones), descubiertas e invocadas con un cliente MCP de prueba y probadas con los 3 roles, sin IA | Hecho y probado | [mcp-server-probe.md](evidence/mcp-server-probe.md), [mcp-tools-tests.md](evidence/mcp-tools-tests.md), [MCP-TOOLS.md](MCP-TOOLS.md) |
| Cliente MCP dentro del backend (lo usará el chat), probado con los 3 roles, con el backend apagado y con el token vencido, sin IA | Hecho y probado | [mcp-client-tests.md](evidence/mcp-client-tests.md) |
| Bucle de Function Calling del chat (el modelo propone herramientas; el backend las valida y ejecuta), con proveedor falso, sin IA real | Hecho y probado (commit `9a1c524`; 29 comprobaciones, 0 fallos) | [chat-loop-output.txt](evidence/chat-loop-output.txt), [test-chat-loop.ts](../backend/scripts/test-chat-loop.ts) |
| Primer flujo del chatbot con IA real (Gemini + MCP + MongoDB, con un usuario autenticado) | Hecho y probado: pruebas automatizadas con IA simulada y pruebas manuales con Gemini | [chat-integration-tests.md](evidence/chat-integration-tests.md) |
| Pago en modo de prueba (Stripe): Checkout, webhook con firma verificada y sincronización de `subscriptions` y `payments` | Hecho y probado manualmente en modo de prueba (no se conservó la salida de la terminal del pago, ver el documento). El 2 dic se añadió un script que verifica los rechazos de firma ausente o inválida, evento de modo real y Checkout sin token | [stripe-tests.md](evidence/stripe-tests.md) |
| README | Hecho | [README.md](../README.md) |

---

## 2. Roles y permisos

Todos los permisos se validan en el backend; ni el frontend ni la IA autorizan operaciones. Cada operación valida `organization_id` y el rol.

| Rol | Puede |
|---|---|
| `employee` | Crear tickets, consultar únicamente los propios y comentar *(comentar: pendiente)*. No cambia estados, no cierra ni asigna. |
| `technician` | Consultar únicamente los tickets asignados a él, comentar y actualizar su estado *(comentar y actualizar el estado: pendientes)*. No ve tickets sin asignar ni asigna. |
| `admin` | Consultar todos los tickets de su organización, asignarlos, comentar y cambiar estados *(asignar, comentar y cambiar estados: pendientes)*. |

Estado actual de la implementación: están hechos crear tickets (solo `employee`; admin y técnico reciben 403), listar y consultar el detalle con la visibilidad de la tabla. Comentar, cambiar estado y asignar aún no están implementados.

*Actualización (7 dic 2026): comentar ya está implementado para los tres roles (ver [MCP-TOOLS.md](MCP-TOOLS.md), `add_ticket_comment`). Cambiar el estado y asignar tickets siguen sin implementarse.*

---

## 3. Las dos bases de datos

### 3.1 PostgreSQL (Supabase): fuente de verdad

**Propósito:** datos estructurados y relacionales. **Acceso:** solo el backend, mediante `DATABASE_URL` (rol `postgres`, Session pooler). Todas las tablas tienen RLS activado **sin políticas a propósito**, de modo que la API pública de Supabase no tiene acceso y toda autorización se aplica en el backend.

| Tabla | Propósito | Estado de uso |
|---|---|---|
| `organizations` | Organizaciones (clientes) | En uso |
| `users` | Perfil de la aplicación, enlazado a Supabase Auth por `auth_user_id` (único) | En uso |
| `organization_members` | Relación usuario-organización con rol (`employee`, `technician`, `admin`); PK `(organization_id, user_id)` | En uso |
| `tickets` | Tickets de soporte (estado, prioridad, categoría, reportado por, asignado a) | En uso |
| `ticket_comments` | Comentarios de un ticket | Creada, sin rutas todavía |
| `subscriptions` | Plan de la organización (`free` o `pro`), una por organización | En uso (la escribe el webhook de Stripe y la lee `/billing/status`) |
| `payments` | Eventos de pago; `stripe_event_id` único para evitar procesar un webhook dos veces | En uso (la escribe el webhook de Stripe) |
| `chat_usage_daily` | Mensajes de chat por usuario, organización y día (límites del plan) | Creada; solo se lee (consulta de cuenta), todavía no se escribe |

**Relaciones principales:** una organización tiene muchos miembros y tickets; un ticket pertenece a una organización, lo reporta un usuario (`reported_by`) y puede estar asignado a otro (`assigned_to`); un ticket tiene muchos comentarios; una organización tiene una suscripción y muchos pagos.

**Valores fijos (restricciones `CHECK`):** prioridad `low`, `medium`, `high`, `critical`; estado `open`, `in_progress`, `on_hold`, `resolved`, `closed`; plan `free`, `pro`.

Archivos: `backend/database/schema.sql` (referencia), `backend/database/migrations/001_create_missing_tables.sql` y `backend/database/seed.sql`.

### 3.2 MongoDB Atlas: conversaciones

**Propósito:** datos conversacionales del chatbot, de estructura variable. **Acceso:** solo el backend, mediante `MONGODB_URI`, a través de `backend/src/services/conversations.ts`. Toda consulta filtra por `user_id` y `organization_id`, así que un usuario no puede leer ni escribir en conversaciones ajenas.

| Colección | Campos |
|---|---|
| `conversations` | `_id`, `user_id`, `organization_id`, `title`, `created_at`, `updated_at` |
| `messages` | `_id`, `conversation_id`, `user_id`, `organization_id`, `ticket_id` (opcional), `role` (`user`, `assistant` o `tool`), `content`, `created_at`; campos opcionales para las herramientas: `tool_calls`, `tool_call_id`, `tool_name`, `tool_status`, `provider` y `provider_data` (turno original del proveedor, con sus firmas) |

**Índices** (se crean al arrancar el backend): en `conversations`, `{ user_id, organization_id, updated_at: -1 }`; en `messages`, `{ conversation_id, created_at }` y `{ user_id, created_at: -1 }`.

### 3.3 Relación entre ambas

PostgreSQL es la fuente de verdad y MongoDB referencia sus identificadores (`user_id`, `organization_id`, `ticket_id`). No hay claves foráneas entre motores: el backend valida permisos y consistencia antes de leer o escribir.

---

## 4. Cómo reproducir lo que existe hoy

Requisitos: Node.js 20 o superior (probado con v24.19.0), una cuenta de Supabase y un cluster de MongoDB Atlas. Para el chat con IA hace falta además una clave de la API de Gemini y, para los pagos, una cuenta de Stripe en modo de prueba y Stripe CLI.

**1. Variables de entorno.** Desde la raíz del repo:

```bash
cp .env.example backend/.env
```

Completa en `backend/.env` (nunca se sube al repositorio): `PORT`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `DATABASE_URL`, `FRONTEND_ORIGIN` y `MONGODB_URI` (opcional `MONGODB_DB`, por defecto `nexdesk`). Desde la etapa 2 el backend exige también `MCP_INTERNAL_JWT_SECRET` (mínimo 32 caracteres; se genera con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`). Desde la etapa 6 exige además `MCP_SERVER_URL` (por ejemplo `http://127.0.0.1:4000`: el servidor MCP escucha solo en 127.0.0.1). Pon `MONGODB_URI` entre comillas dobles: el `&` de la URI rompe `source .env` en Bash. Las variables `AI_*` (chat con Gemini) y `STRIPE_*` (pagos) se describen en los pasos 7 y 8 y en el [README](../README.md); sin ellas el backend arranca, pero el chat real y los pagos responden con error.

**2. Esquema y datos de prueba.** Ejecuta `backend/database/schema.sql` en el editor SQL de Supabase y crea los tres usuarios de prueba (`admin@test.com`, `tecnico@test.com`, `empleado@test.com`) con su membresía en "Demo Corp". Luego carga los datos semilla, desde `backend/`:

```bash
node - <<'EOF'
require("dotenv/config");
const fs = require("fs");
const { Pool } = require("pg");
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
(async () => {
  await pool.query(fs.readFileSync("database/seed.sql", "utf8"));
  console.table((await pool.query(`select o.name, count(*)::int as tickets from tickets t join organizations o on o.id = t.organization_id group by o.name order by 1`)).rows);
  await pool.end();
})().catch(e => { console.error("ERROR:", e.message); process.exit(1); });
EOF
```

El seed es idempotente (se puede ejecutar varias veces sin duplicar).

**3. Ejecutar el backend**, desde `backend/`:

```bash
npm install
npm run dev
curl -s http://localhost:3000/health
```

Respuesta esperada: `{"ok":true,"db":"up","mongo":"up"}`.

**4. Pruebas.**
- MongoDB: `npx tsx scripts/mongo-smoke.ts` (desde `backend/`; crea datos y los elimina al terminar).
- Autenticación y tickets: las peticiones `curl`, con sus resultados esperados, están en [auth-tests.md](evidence/auth-tests.md) y [tickets-tests.md](evidence/tickets-tests.md).
- Capa interna: [internal-endpoints-tests.md](evidence/internal-endpoints-tests.md) y [internal-conversations-tests.md](evidence/internal-conversations-tests.md). Usan `backend/scripts/mint-internal-token.ts` (token de 60 s) y `backend/scripts/seed-test-conversations.ts` (crea conversaciones de prueba; ejecutarlo una sola vez).

**5. Servidor MCP y pruebas de herramientas.** Crea `mcp-server/.env` (nunca se sube al repositorio) con `MCP_INTERNAL_JWT_SECRET` (el mismo valor que en `backend/.env`), `PORT=4000` y `BACKEND_URL=http://localhost:3000`. Con el backend corriendo en una terminal, en otra:

```bash
cd mcp-server
npm install
npm run dev
```

En una tercera terminal, desde `mcp-server/` (los tokens duran 60 s, así que se generan y se usan en el mismo bloque):

```bash
TOKEN_EMP=$(cd ../backend && npx tsx scripts/mint-internal-token.ts empleado@test.com)
TOKEN_TEC=$(cd ../backend && npx tsx scripts/mint-internal-token.ts tecnico@test.com)
TOKEN_ADM=$(cd ../backend && npx tsx scripts/mint-internal-token.ts admin@test.com)
npx tsx --env-file=.env scripts/probe-client.ts "$TOKEN_EMP"
npx tsx --env-file=.env scripts/test-tools.ts "$TOKEN_EMP" "$TOKEN_TEC" "$TOKEN_ADM"
```

Al final de `test-tools.ts` se puede añadir `--create` para crear un ticket real como empleado (ejecutarlo una sola vez). Resultado esperado de ambos scripts: `TODAS LAS PRUEBAS PASARON`. Evidencia: [mcp-server-probe.md](evidence/mcp-server-probe.md) y [mcp-tools-tests.md](evidence/mcp-tools-tests.md).

**6. Cliente MCP del backend.** Con el servidor MCP y el backend corriendo (y `MCP_SERVER_URL` en `backend/.env`), desde `backend/`:

```bash
npm run test:mcp
npm run test:mcp -- --create
npm run test:mcp:resilience -- --expiry
```

La segunda línea crea un ticket real como empleado (ejecutarla una sola vez). La prueba `--expiry` tarda unos 70 s. Para `--backend-down`, apaga antes el backend (deja encendido el servidor MCP) y ejecuta `npm run test:mcp:resilience -- --backend-down`. Los scripts toman la identidad de `empleado@test.com`, `tecnico@test.com` y `admin@test.com` desde PostgreSQL; no se pegan tokens. Evidencia: [mcp-client-tests.md](evidence/mcp-client-tests.md).

**7. Chat con IA.** Requiere `AI_PROVIDER=gemini` y `AI_API_KEY` (clave de Gemini) en `backend/.env`. Pruebas, desde `backend/`:

```bash
npx tsx scripts/test-chat-loop.ts
npm run test:chat:integration
```

La primera usa un proveedor falso y no necesita Gemini. La segunda usa IA simulada y verifica el chat completo, incluidos los roles no autorizados. La prueba manual con Gemini consume la cuota gratuita y se describe en [chat-integration-tests.md](evidence/chat-integration-tests.md).

**8. Stripe (modo de prueba).** Requiere `STRIPE_SECRET_KEY` (clave `sk_test_`), `STRIPE_PRO_PRICE_ID` (precio de 199 MXN mensuales), `STRIPE_WEBHOOK_SECRET` (el `whsec_` que muestra Stripe CLI) y Stripe CLI. El procedimiento completo está en [stripe-tests.md](evidence/stripe-tests.md). Las pruebas de rechazo se ejecutan, con el backend en marcha, con `npx tsx scripts/test-stripe-webhook.ts` desde `backend/` (sección 6 de ese documento).

**9. Todo junto.** Crea `frontend/.env` con `VITE_API_URL`, `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (ver el [README](../README.md)). Con las dependencias instaladas en `backend/`, `mcp-server/` y `frontend/`, `npm run dev` desde la raíz del repositorio inicia el backend, el servidor MCP y el frontend.

---

## 5. Herramientas MCP

**Capa interna (hecha y probada).** El servidor MCP no accede a las bases de datos: llama a estos endpoints internos del backend, separados de las rutas públicas.

| Endpoint interno | Herramienta que lo usa | Base | Visibilidad |
|---|---|---|---|
| `GET /internal/account` | `get_my_account` | PostgreSQL | Todos los roles |
| `POST /internal/tickets` | `create_ticket` | PostgreSQL | Solo `employee` (admin y técnico reciben 403) |
| `GET /internal/tickets` | `list_tickets` | PostgreSQL | `employee` los suyos, `technician` los asignados, `admin` todos los de su organización |
| `GET /internal/conversations` y `GET /internal/conversations/:id/messages` | `get_conversation_history` | MongoDB | Cada usuario solo las suyas (404 si es ajena) |

Reglas de seguridad: el token interno es HS256, dura 60 s y lleva `sub`, `org_id`, `iss`, `aud`, `iat` y `exp` (edad máxima aceptada: 90 s). El rol no viaja en el token: se consulta en `organization_members` en cada petición. La identidad sale solo del token; los campos de identidad del cuerpo se descartan. Los endpoints internos rechazan los JWT de Supabase y la ruta pública rechaza el token interno.

**Servidor MCP y herramientas (hechos y probados, sin IA).** El servidor (`mcp-server/`, puerto 4000, Streamable HTTP sin estado, SDK v2 con versiones exactas) valida el token interno, crea un servidor MCP por petición y expone 4 herramientas que llaman a los endpoints de la tabla anterior reenviando el token: `get_my_account`, `create_ticket`, `list_tickets` y `get_conversation_history`. Entradas, salidas, permisos y errores de cada una: [MCP-TOOLS.md](MCP-TOOLS.md). Pruebas: [mcp-server-probe.md](evidence/mcp-server-probe.md) (protocolo y rechazo de tokens inválidos) y [mcp-tools-tests.md](evidence/mcp-tools-tests.md) (herramientas con los 3 roles sobre PostgreSQL y MongoDB).

**Cliente MCP del backend (hecho y probado, sin IA).** `backend/src/mcp/client.ts` exporta `withMcpClient(identidad, fn)`: abre un cliente MCP para un usuario, ejecuta `fn` y lo cierra siempre. Se crea un cliente por usuario y por petición (el token lleva la identidad) y `authProvider.token()` firma un token interno nuevo antes de cada petición HTTP, de modo que una herramienta no se ejecuta con un token vencido. Usa `@modelcontextprotocol/client` 2.4.0 (versión exacta) y requiere `MCP_SERVER_URL` en el backend. Pruebas: [mcp-client-tests.md](evidence/mcp-client-tests.md) (las 4 herramientas con los 3 roles, backend apagado y vencimiento del token).

El chat (`/chat`) ya usa este cliente; ver la sección 6.

## 6. Chatbot con IA

**Estado: funcional de extremo a extremo con Gemini** (pruebas en [chat-integration-tests.md](evidence/chat-integration-tests.md)); faltan los límites de uso por plan. Proveedor elegido: Gemini (API de Google, nivel gratuito, sin costo para el proyecto), llamado desde el backend detrás de una interfaz propia (`AI_PROVIDER` y `AI_API_KEY`; la clave vive solo en el backend). Flujo implementado: el backend valida identidad y rol, genera el token interno, descubre las herramientas con el cliente MCP, las ofrece al modelo, ejecuta las que pida (siempre vía MCP) y guarda la conversación en MongoDB.

**Hecho en el repositorio (etapa 7.3a, commit `9a1c524`, sin IA real):**

- **Contrato neutral de proveedor** (`backend/src/ai/types.ts`): el chat solo conoce `ToolSpec`, `ToolCall`, `ChatMessage` y `AiProvider`; cada proveedor (Gemini, uno falso para pruebas) se traduce a este formato. Los errores del proveedor se clasifican (`rate_limit`, `unavailable`, `auth`, `bad_request`, `invalid_response`) para responder con un mensaje claro sin filtrar detalles.
- **Bucle de Function Calling** (`backend/src/ai/loop.ts`): el modelo solo propone herramientas; el backend decide. Controles: solo se ejecutan herramientas de la lista permitida para el rol; los argumentos deben ser un objeto; máximo 3 llamadas por paso, 4 iteraciones por mensaje del usuario y 30 s por llamada al modelo; los resultados se truncan a 8000 caracteres; una excepción de la herramienta llega al modelo como un error genérico, sin detalles internos; el historial enviado al modelo es una copia. Si el modelo falla después de ejecutar herramientas, se conserva un turno parcial que termina en un mensaje del asistente indicando qué acciones sí se realizaron.
- **Script de prueba** (`backend/scripts/test-chat-loop.ts`, con proveedor y herramientas falsos, sin bases de datos): cubre flujo normal, herramienta no permitida, argumentos inválidos, límite de llamadas por paso, corte por iteraciones, truncado de resultados, fallos del proveedor con y sin turno parcial y respuesta vacía. Se ejecuta desde `backend/` con `npx tsx scripts/test-chat-loop.ts` y debe terminar con `TODAS LAS PRUEBAS PASARON`. Su salida está guardada en [chat-loop-output.txt](evidence/chat-loop-output.txt).

**Hecho después (commits `a586641` y `f967a68`):** adaptador de Gemini (`backend/src/ai/gemini.ts`), servicio `chatService.ts` y ruta `/chat`. El turno original del modelo, con sus firmas de razonamiento, se guarda y se reenvía. Las cuatro herramientas MCP se ofrecen al modelo según el rol (`create_ticket` solo al empleado); el backend revalida cada llamada. Un mensaje del usuario puede tener hasta 10,000 caracteres y el modelo por defecto es `gemini-3.5-flash-lite` (configurable con `AI_MODEL`). El límite de 30 s por llamada se pasa al SDK de Gemini como `abortSignal` (corregido el 2 dic: antes el adaptador ignoraba la señal); no se ha probado con una llamada real que exceda ese límite. **Pendiente:** aplicar los límites de uso (`chat_usage_daily` se lee, pero todavía no se escribe).

## 7. Pagos (Stripe, modo de prueba)

**Estado: implementado y probado manualmente en modo de prueba** (evidencia en [stripe-tests.md](evidence/stripe-tests.md)). Suscripción Pro de 199 MXN mensuales con Stripe Checkout.

| Ruta | Función |
|---|---|
| `GET /billing/status` | Plan y estado de la suscripción de la organización. |
| `POST /billing/checkout` | Crea la sesión de Checkout; solo `admin`. Exige clave `sk_test_` y valida que el precio sea de 199 MXN mensuales. |
| `POST /stripe/webhook` | Verifica la firma con el cuerpo original, rechaza eventos de modo real y sincroniza `subscriptions` y `payments`. |

Eventos procesados: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `updated` y `deleted`, `invoice.paid` e `invoice.payment_failed`. El registro de pagos usa `stripe_event_id` único con `ON CONFLICT DO NOTHING` para no procesar dos veces el mismo evento. El frontend muestra el estado del plan y un botón de pago.

**Probado manualmente (30 nov 2026):** tres eventos (`checkout.session.completed`, `customer.subscription.created` e `invoice.paid`) con HTTP 200; la organización Demo Corp quedó con `pro` y `active`; se registró un pago `succeeded` de 19900 centavos; el frontend mostró «Plan Pro activo». **Probado con script (2 dic 2026):** firma ausente o inválida (400), evento de modo real (400) y Checkout sin token (401). **No probado:** evento repetido, pago fallido, cancelación y Checkout con empleado o técnico (403); las pruebas de evento repetido y del 403 están en el script, pero se omitieron en esa corrida (lista completa en [stripe-tests.md](evidence/stripe-tests.md)). Los límites de los planes todavía no se aplican. *Actualización posterior: las pruebas de evento repetido, 403, pago fallido, cancelación y 409 se completaron después de esta entrega; ver [stripe-tests.md](evidence/stripe-tests.md), secciones 7 y 8.*

---

## 8. Cambios respecto al Avance 1

El Avance 1 ya fue entregado y no se modifica. Diferencias de implementación:

| Tema | Avance 1 | Implementación |
|---|---|---|
| `organization_members` | PK `id` y `UNIQUE (user_id, organization_id)` | PK compuesta `(organization_id, user_id)`, con la misma garantía |
| `tickets` | Sin columna `number` | Se agregó `number` (identidad autoincremental) |
| Rol, prioridad, estado, plan y estado de pago | Texto libre | Restricciones `CHECK` con valores fijos |
| `users` y `subscriptions` | Sin `created_at` ni `updated_at` en el diagrama | Se agregaron; `subscriptions.organization_id` es `UNIQUE` |
| Índices de MongoDB | `conversation_id`, `user_id`, `created_at` | Tres índices compuestos que cubren esos campos |
| Token interno | `sub`, `org_id`, `aud`, `exp` | Se añadieron `iss` e `iat` y una edad máxima aceptada de 90 s; HS256 con `jose` 6.2.15 |
| SDK de MCP | Servidor TypeScript | SDK v2 oficial con versiones exactas (`server` 2.4.0, `client` 2.4.0, `node` 2.1.2, `express` 2.0.2); servidor sin estado, un servidor MCP por petición |
| Cliente MCP | Dentro del backend; invoca las herramientas adjuntando un token interno firmado | Igual, con un cliente por usuario y por petición; `authProvider.token()` firma un token nuevo antes de cada petición HTTP, para no enviar uno vencido |
| Respuesta de tickets a la IA | Sin especificar | Solo campos útiles: sin `reported_by`, `organization_id` ni `assigned_to` (se indica `assigned` verdadero o falso) y descripción recortada a 300 caracteres en listados |
| Mensajes de MongoDB | `role`, `content`, `ticket_id` | Campos opcionales para function calling (`tool_calls`, `tool_call_id`, `tool_name`, `tool_status`) y para reenviar el turno original del proveedor (`provider`, `provider_data`) |
| Proveedor de IA | Gemini llamado desde el backend | Interfaz neutral `AiProvider` (`backend/src/ai/types.ts`); Gemini es un adaptador y el resto del chat no depende de su SDK |
| Herramientas ofrecidas al modelo | Las herramientas MCP | Las cuatro herramientas, filtradas por rol: `create_ticket` solo se ofrece al empleado; el backend revalida cada llamada |
| Pagos | Stripe Checkout y webhooks | Solo modo de prueba: el backend rechaza claves que no sean `sk_test_` y eventos de modo real; el precio se valida (199 MXN mensuales) antes de crear la sesión |

Se agregarán aquí los cambios que surjan al implementar el resto de las herramientas y los límites de uso.

## 9. Limitaciones conocidas

- La autenticación toma la primera organización del usuario (válido para el MVP; no soporta varias).
- Los límites de los planes (tickets al mes y mensajes al día) todavía no se aplican en el backend.
- `ticket_comments` existe pero aún no tiene rutas ni lógica, y `chat_usage_daily` solo se lee. `subscriptions` y `payments` las usa Stripe, pero tener `plan = pro` no cambia hoy ninguna cuota.
- Stripe solo se probó de forma manual y en modo de prueba, y no se conservó la salida de la terminal (ver [stripe-tests.md](evidence/stripe-tests.md)). Firma inválida, evento de modo real y Checkout sin token se probaron después con un script (2 dic). Faltan pruebas de evento repetido, pago fallido, cancelación y del 403 de Checkout para empleado y técnico. No hay pagos reales. *Actualización posterior: esas pruebas pendientes se completaron; ver [stripe-tests.md](evidence/stripe-tests.md), secciones 7 y 8.*
- El backend solo tiene el script `dev`; faltan `build` y `start` para el despliegue.
- No hay despliegue (el Avance 2 no lo exige).
- El token interno no es de un solo uso (sin `jti`) y usa HS256 con un secreto compartido. Mejoras para producción: `jti` de un solo uso y clave asimétrica (EdDSA o RS256).
- El chat con Gemini real solo se probó de forma manual: no hay pruebas automatizadas contra Gemini para no gastar la cuota gratuita.
- La cuota gratuita de Gemini (60 solicitudes al día en este proyecto) es compartida por todos los usuarios, y cada vuelta de herramientas consume una solicitud; el límite de mensajes por plan aún no se aplica.
- El frontend (React + TypeScript + Vite) tiene inicio de sesión, chat y el estado del plan con el botón de pago; aún no tiene vista de tickets.
- El backend apagado y el vencimiento del token se probaron con una sola herramienta (`get_my_account`) y un solo usuario; el comportamiento con varias herramientas encadenadas en una conversación se probará con el chat.
- El servidor MCP escucha solo en `127.0.0.1` y tiene únicamente scripts de desarrollo; para el despliegue faltan `build`, `start` y la configuración de host.

## 10. Bitácora

| Fecha | Qué se hizo | Evidencia |
|---|---|---|
| 24 nov 2026 | Entrega del Avance 1 (propuesta) | [AVANCE-1.md](AVANCE-1.md) |
| Hasta 26 nov 2026 | Autenticación y roles; PostgreSQL con 8 tablas; tickets (crear, listar y detalle) con aislamiento; MongoDB con conversaciones y mensajes | [auth](evidence/auth-tests.md), [tickets](evidence/tickets-tests.md), [mongodb](evidence/mongodb-tests.md) |
| 28 nov 2026 | Planeación de MCP (SDK oficial v2, servidor separado en el puerto 4000, token interno de corta duración). Aún sin código de MCP en el repositorio | |
| 29 nov 2026 | Etapa 2: token interno HS256 de 60 s, middleware que revalida el rol y endpoints internos de cuenta y tickets (commit `976aa69`). Etapa 2b: endpoints internos de conversaciones sobre MongoDB (commit `fd0a496`) | [internal-endpoints](evidence/internal-endpoints-tests.md), [internal-conversations](evidence/internal-conversations-tests.md) |
| 29 nov 2026 | Etapa 3: servidor MCP mínimo en el puerto 4000 con SDK v2, validación del token interno y cliente de prueba (commit `1a3971a`) | [mcp-server-probe](evidence/mcp-server-probe.md) |
| 29 nov 2026 | Etapa 5: 4 herramientas MCP (`get_my_account`, `create_ticket`, `list_tickets`, `get_conversation_history`) probadas con los 3 roles sin IA, y documentación de herramientas (commit `5b8e3b5`) | [mcp-tools-tests](evidence/mcp-tools-tests.md), [MCP-TOOLS](MCP-TOOLS.md) |
| 29 nov 2026 | Etapa 6: cliente MCP dentro del backend (`withMcpClient`, token interno firmado antes de cada petición) y pruebas sin IA: 4 herramientas con los 3 roles, backend apagado y token vencido (commits `0487b27`, `c016567`, `615aa4a`, `2e88b00` y evidencia `d0dd0d8`) | [mcp-client-tests](evidence/mcp-client-tests.md) |
| 30 nov 2026 | Etapa 7.3a: contrato neutral de proveedor de IA y bucle de Function Calling con límites, validación y turno parcial, con script de prueba sin IA real (commit `9a1c524`). Se inicializó el frontend con Vite (React + TypeScript) | [test-chat-loop.ts](../backend/scripts/test-chat-loop.ts), [chat-loop-output.txt](evidence/chat-loop-output.txt) |
| 30 nov 2026 | Etapa 7.4: chat con Gemini y las 4 herramientas MCP; `get_conversation_history` se ofrece al modelo; prueba automatizada de roles no autorizados | [chat-integration-tests](evidence/chat-integration-tests.md) |
| 30 nov 2026 | Lanzador único: `npm run dev` desde la raíz inicia backend, servidor MCP y frontend (commit `e853781`) | [README.md](../README.md) |
| 30 nov 2026 | Integración de Stripe en modo de prueba: Checkout para administradores, webhook con firma verificada, sincronización de `subscriptions` y `payments` y estado del plan en el frontend (commit `84aa0f9`). Probado manualmente con Stripe CLI | [stripe-tests.md](evidence/stripe-tests.md) |
| 1 dic 2026 | README completo del proyecto (commit `e8e655a`) y actualización de este documento | [README.md](../README.md) |
| 2 dic 2026 | Evidencia complementaria (posterior a la fecha de entrega): script de pruebas de rechazo de Stripe (firma ausente o inválida, evento de modo real y Checkout sin token). Las pruebas de repetición de evento y del 403 quedaron omitidas en la corrida | [stripe-tests.md](evidence/stripe-tests.md), [stripe-negative-output.txt](evidence/stripe-negative-output.txt) |
