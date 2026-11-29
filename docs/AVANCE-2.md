# NexDesk: Avance 2 (documento de trabajo)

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
| MongoDB conectado y usado | Hecho y probado (con script y por los endpoints internos; aún no desde el chat) | [mongodb-tests.md](evidence/mongodb-tests.md), [internal-conversations-tests.md](evidence/internal-conversations-tests.md) |
| Tickets con reglas por rol y aislamiento por organización | Hecho y probado | [tickets-tests.md](evidence/tickets-tests.md) |
| Capa interna para MCP: token interno firmado y endpoints internos (cuenta, tickets, conversaciones) | Hecho y probado (11 pruebas de token y tickets, 11 de conversaciones) | [internal-endpoints-tests.md](evidence/internal-endpoints-tests.md), [internal-conversations-tests.md](evidence/internal-conversations-tests.md) |
| Servidor MCP, cliente MCP y al menos 3 herramientas | Pendiente | |
| Primer flujo del chatbot con IA | Pendiente | |
| Pago en modo de prueba (Stripe) | Pendiente | |
| README inicial | Pendiente | |

---

## 2. Roles y permisos

Todos los permisos se validan en el backend; ni el frontend ni la IA autorizan operaciones. Cada operación valida `organization_id` y el rol.

| Rol | Puede |
|---|---|
| `employee` | Crear tickets, consultar únicamente los propios y comentar. No cambia estados, no cierra ni asigna. |
| `technician` | Consultar únicamente los tickets asignados a él, comentar y actualizar su estado. No ve tickets sin asignar ni asigna. |
| `admin` | Consultar todos los tickets de su organización, asignarlos, comentar y cambiar estados. |

Estado actual de la implementación: están hechos crear tickets (solo `employee`; admin y técnico reciben 403), listar y consultar el detalle con la visibilidad de la tabla. Comentar, cambiar estado y asignar aún no están implementados.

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
| `subscriptions` | Plan de la organización (`free` o `pro`), una por organización | Creada; la usará Stripe |
| `payments` | Eventos de pago; `stripe_event_id` único para evitar procesar un webhook dos veces | Creada; la usará Stripe |
| `chat_usage_daily` | Mensajes de chat por usuario, organización y día (límites del plan) | Creada, sin uso todavía |

**Relaciones principales:** una organización tiene muchos miembros y tickets; un ticket pertenece a una organización, lo reporta un usuario (`reported_by`) y puede estar asignado a otro (`assigned_to`); un ticket tiene muchos comentarios; una organización tiene una suscripción y muchos pagos.

**Valores fijos (restricciones `CHECK`):** prioridad `low`, `medium`, `high`, `critical`; estado `open`, `in_progress`, `on_hold`, `resolved`, `closed`; plan `free`, `pro`.

Archivos: `backend/database/schema.sql` (referencia), `backend/database/migrations/001_create_missing_tables.sql` y `backend/database/seed.sql`.

### 3.2 MongoDB Atlas: conversaciones

**Propósito:** datos conversacionales del chatbot, de estructura variable. **Acceso:** solo el backend, mediante `MONGODB_URI`, a través de `backend/src/services/conversations.ts`. Toda consulta filtra por `user_id` y `organization_id`, así que un usuario no puede leer ni escribir en conversaciones ajenas.

| Colección | Campos |
|---|---|
| `conversations` | `_id`, `user_id`, `organization_id`, `title`, `created_at`, `updated_at` |
| `messages` | `_id`, `conversation_id`, `user_id`, `organization_id`, `ticket_id` (opcional), `role` (`user`, `assistant` o `tool`), `content`, `created_at` |

**Índices** (se crean al arrancar el backend): en `conversations`, `{ user_id, organization_id, updated_at: -1 }`; en `messages`, `{ conversation_id, created_at }` y `{ user_id, created_at: -1 }`.

### 3.3 Relación entre ambas

PostgreSQL es la fuente de verdad y MongoDB referencia sus identificadores (`user_id`, `organization_id`, `ticket_id`). No hay claves foráneas entre motores: el backend valida permisos y consistencia antes de leer o escribir.

---

## 4. Cómo reproducir lo que existe hoy

Requisitos: Node.js 20 o superior (probado con v24.19.0), una cuenta de Supabase y un cluster de MongoDB Atlas.

**1. Variables de entorno.** Desde la raíz del repo:

```bash
cp .env.example backend/.env
```

Completa en `backend/.env` (nunca se sube al repositorio): `PORT`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `DATABASE_URL`, `FRONTEND_ORIGIN` y `MONGODB_URI` (opcional `MONGODB_DB`, por defecto `nexdesk`). Desde la etapa 2 el backend exige también `MCP_INTERNAL_JWT_SECRET` (mínimo 32 caracteres; se genera con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`). Pon `MONGODB_URI` entre comillas dobles: el `&` de la URI rompe `source .env` en Bash. Las demás variables de `.env.example` se usarán en etapas posteriores.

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

---

## 5. Herramientas MCP

**Capa interna (hecha y probada).** El servidor MCP no accederá a las bases de datos: llamará a estos endpoints internos del backend, separados de las rutas públicas.

| Endpoint interno | Herramienta que lo usará | Base | Visibilidad |
|---|---|---|---|
| `GET /internal/account` | `get_my_account` | PostgreSQL | Todos los roles |
| `POST /internal/tickets` | `create_ticket` | PostgreSQL | Solo `employee` (admin y técnico reciben 403) |
| `GET /internal/tickets` | `list_tickets` | PostgreSQL | `employee` los suyos, `technician` los asignados, `admin` todos los de su organización |
| `GET /internal/conversations` y `GET /internal/conversations/:id/messages` | `get_conversation_history` | MongoDB | Cada usuario solo las suyas (404 si es ajena) |

Reglas de seguridad: el token interno es HS256, dura 60 s y lleva `sub`, `org_id`, `iss`, `aud`, `iat` y `exp` (edad máxima aceptada: 90 s). El rol no viaja en el token: se consulta en `organization_members` en cada petición. La identidad sale solo del token; los campos de identidad del cuerpo se descartan. Los endpoints internos rechazan los JWT de Supabase y la ruta pública rechaza el token interno.

**Pendiente:** el servidor MCP, el cliente MCP y las herramientas. Se documentarán con entradas, salidas, permisos y errores en `docs/MCP-TOOLS.md`. Previstas para el Avance 2: `get_my_account`, `create_ticket`, `list_tickets` y `get_conversation_history`.

## 6. Chatbot con IA

**Pendiente.** El proveedor de IA aún no está elegido.

## 7. Pagos (Stripe, modo de prueba)

**Pendiente.** Flujo previsto: Checkout Session, webhook con firma verificada y actualización de `subscriptions`.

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

Se agregarán aquí los cambios que surjan al implementar MCP.

## 9. Limitaciones conocidas

- La autenticación toma la primera organización del usuario (válido para el MVP; no soporta varias).
- Los límites de los planes (tickets al mes y mensajes al día) todavía no se aplican en el backend.
- `ticket_comments`, `subscriptions`, `payments` y `chat_usage_daily` existen pero aún no tienen rutas ni lógica.
- El backend solo tiene el script `dev`; faltan `build` y `start` para el despliegue.
- No hay despliegue (el Avance 2 no lo exige).
- El token interno no es de un solo uso (sin `jti`) y usa HS256 con un secreto compartido. Mejoras para producción: `jti` de un solo uso y clave asimétrica (EdDSA o RS256).
- Ningún servidor MCP llama todavía a los endpoints internos.

## 10. Bitácora

| Fecha | Qué se hizo | Evidencia |
|---|---|---|
| 24 nov 2026 | Entrega del Avance 1 (propuesta) | [AVANCE-1.md](AVANCE-1.md) |
| Hasta 26 nov 2026 | Autenticación y roles; PostgreSQL con 8 tablas; tickets (crear, listar y detalle) con aislamiento; MongoDB con conversaciones y mensajes | [auth](evidence/auth-tests.md), [tickets](evidence/tickets-tests.md), [mongodb](evidence/mongodb-tests.md) |
| 28 nov 2026 | Planeación de MCP (SDK oficial v2, servidor separado en el puerto 4000, token interno de corta duración). Aún sin código de MCP en el repositorio | |
| 29 nov 2026 | Etapa 2: token interno HS256 de 60 s, middleware que revalida el rol y endpoints internos de cuenta y tickets (commit `976aa69`). Etapa 2b: endpoints internos de conversaciones sobre MongoDB (commit `fd0a496`) | [internal-endpoints](evidence/internal-endpoints-tests.md), [internal-conversations](evidence/internal-conversations-tests.md) |
