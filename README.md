# NexDesk

**IT Service Management Platform** — plataforma de mesa de ayuda con tickets y asistente de inteligencia artificial.

NexDesk centraliza las solicitudes de soporte de una organización mediante una aplicación web. Integra un chatbot con Google Gemini y Model Context Protocol (MCP), que permite consultar y ejecutar operaciones autorizadas sobre la información de la organización.

## Enlaces del despliegue

| Componente | URL |
| --- | --- |
| Frontend | https://nex-desk-wmce.vercel.app |
| Backend (estado) | https://nexdesk-backend-facr.onrender.com/health |
| Servidor MCP (estado) | https://nexdesk-mcp.onrender.com/health |
| Repositorio | https://github.com/arnoldoaguilardeleon-eng/NexDesk |

NexDesk está desplegado en producción (Vercel y Render) con Stripe en modo de prueba, por lo que no se realizan cobros reales. Render Free puede suspender los servicios después de un periodo sin tráfico; abre los dos endpoints `/health` unos minutos antes de revisar. Cuentas de prueba: `admin@test.com`, `tecnico@test.com` y `empleado@test.com` (la contraseña se entrega por correo). Los detalles del despliegue y las verificaciones realizadas se encuentran en [docs/AVANCE-3.md](docs/AVANCE-3.md).

## 1. Tecnologías utilizadas

| Componente                      | Tecnología                    |
| ------------------------------- | ----------------------------- |
| Frontend                        | React, TypeScript y Vite      |
| Backend                         | Node.js, TypeScript y Express |
| Autenticación                   | Supabase Auth                 |
| Base de datos relacional        | PostgreSQL en Supabase        |
| Base de datos de conversaciones | MongoDB Atlas                 |
| Integración de herramientas     | Model Context Protocol (MCP)  |
| Inteligencia artificial         | Google Gemini                 |
| Pagos                           | Stripe Checkout y Webhooks    |

## 2. Funcionalidades implementadas

- Autenticación de usuarios mediante Supabase.
- Control de acceso por roles: `admin`, `technician` y `employee`.
- Separación de información por organización.
- Creación y consulta de tickets según los permisos del usuario.
- Almacenamiento de conversaciones y mensajes en MongoDB.
- Chatbot conectado con Google Gemini.
- Servidor MCP independiente y cliente MCP integrado en el backend.
- Ejecución de herramientas MCP desde el chatbot.
- Suscripción Pro de $199 MXN mensuales mediante Stripe Checkout en modo de prueba.
- Verificación de firmas de webhooks y sincronización de suscripciones y pagos.
- Registro de organizaciones nuevas: quien se registra crea su organización con plan Free y queda como administrador.
- Gestión de miembros por el administrador (alta y baja de empleados y técnicos) con límite de usuarios según el plan.
- Límites por plan (usuarios, tickets al mes y mensajes de chat al día).
- Gestión de tickets: cambio de estado, asignación a técnicos, comentarios y reapertura controlada (solo un administrador reabre un ticket cerrado).
- Historial de actividad de cada ticket (creación, cambios de estado y asignaciones), con quién lo hizo y si fue desde la interfaz o desde el asistente.
- Seguimiento de SLA por prioridad (en tiempo, en riesgo, vencido, cumplido e incumplido).
- Panel de soporte con métricas, gráficas y tickets que requieren atención, según el rol del usuario.
- Tablero Kanban de tickets con arrastrar y soltar.
- Administración de la organización (renombrarla y cambiar el rol de empleados y técnicos) y perfil de usuario (nombre y contraseña).
- Chat con respuestas con formato, enlaces a tickets (`#16`) y preguntas de ejemplo según el rol.
- Límite de peticiones en el registro y en el envío de mensajes del chat.
- Frontend en React con inicio de sesión, registro, barra superior con pestañas (Asistente, Tickets, Tablero, Panel y Miembros), tema claro y oscuro, y pantallas de perfil y miembros.

### Herramientas MCP

Actualmente se encuentran implementadas diez herramientas. El asistente solo recibe las que el rol del usuario puede usar, y el backend vuelve a validar el permiso en cada llamada:

| Herramienta                | Descripción                                                   |
| -------------------------- | ------------------------------------------------------------- |
| `get_my_account`           | Consulta la información de la cuenta del usuario autenticado. |
| `create_ticket`            | Permite crear un ticket de soporte.                           |
| `list_tickets`             | Consulta tickets de acuerdo con los permisos del usuario.     |
| `get_conversation_history` | Recupera el historial de conversaciones.                      |
| `get_ticket_details`       | Detalle de un ticket con sus comentarios, según los permisos del usuario. |
| `add_ticket_comment`       | Agrega un comentario a un ticket visible para el usuario.                 |
| `update_ticket_status`     | Cambia el estado de un ticket. Administrador (cualquiera) y técnico (los asignados a él); solo un administrador reabre un ticket cerrado. |
| `assign_ticket`            | Asigna un ticket a un técnico o quita la asignación. Solo administrador. |
| `list_technicians`         | Lista los técnicos de la organización para poder asignarles tickets. Solo administrador. |
| `get_ticket_stats`         | Métricas de soporte y de SLA de los tickets que el usuario puede ver.     |

La documentación de estas herramientas está disponible en [docs/MCP-TOOLS.md](docs/MCP-TOOLS.md).

### Roles y permisos

NexDesk define tres roles por organización: `employee`, `technician` y `admin`. Todos los permisos los valida el backend a partir del usuario autenticado y de su organización; ni el frontend, ni el servidor MCP, ni la IA autorizan operaciones. Un usuario pertenece a una sola organización.

| Operación | `employee` | `technician` | `admin` |
| --- | --- | --- | --- |
| Crear un ticket | Sí | No (403) | No (403) |
| Ver tickets | Los que reportó | Los asignados a él | Todos los de su organización |
| Comentar un ticket | En los que reportó | En los asignados a él | En los de su organización |
| Ver su historial de chat | Solo el propio | Solo el propio | Solo el propio |
| Agregar o quitar miembros | No (403) | No (403) | Sí (no puede quitar administradores) |
| Cambiar el rol de un miembro o renombrar la organización | No (403) | No (403) | Sí |
| Cambiar el estado de un ticket | No (403) | Solo los asignados a él | Todos los de su organización |
| Reabrir un ticket cerrado | No (403) | No (403) | Sí |
| Asignar un ticket a un técnico | No (403) | No (403) | Sí |
| Ver el panel de métricas y SLA | De sus tickets | De los asignados a él | De toda la organización |
| Editar su nombre y su contraseña | Sí | Sí | Sí |
| Activar el plan Pro (Stripe Checkout) | No (403) | No (403) | Sí |

Un ticket que no existe o que el usuario no puede ver responde «no encontrado», también si pertenece a otra organización. El rol de un administrador no se puede cambiar, y un técnico con tickets activos asignados no puede pasar a empleado hasta que esos tickets se reasignen (409).

Altas de usuarios: cualquier persona puede registrarse y crear su propia organización (queda como `admin` de esa organización; el rol nunca lo decide el cliente). Después, el administrador agrega empleados y técnicos desde la pantalla de miembros (`/members`, solo `admin`); el límite de usuarios del plan se valida en el servidor.

### Tickets, historial y SLA

**Ciclo de vida.** Un ticket nace `open` y puede pasar por `in_progress`, `on_hold`, `resolved` y `closed`. El administrador cambia el estado de cualquier ticket de su organización y el técnico solo el de los que tiene asignados; el empleado no puede. Un ticket cerrado solo lo reabre un administrador (un técnico recibe 403). Un trigger de la base de datos mantiene `tickets.resolved_at` cuando cambia el estado.

**Asignación.** Solo un administrador asigna tickets. El técnico debe pertenecer a la misma organización y la asignación puede quitarse.

**Historial de actividad.** La tabla `ticket_events` es de solo anexar (un trigger rechaza los `UPDATE`) y registra `created`, `status_changed`, `assigned` y `unassigned` (el tipo `priority_changed` está previsto en la tabla, pero ninguna operación lo genera todavía). Cada evento guarda quién lo hizo, su rol, el origen (`api` desde la interfaz o `mcp` desde el asistente) y los valores anterior y nuevo. Se escribe en la misma transacción que el cambio y se muestra en la actividad del ticket junto con los comentarios.

**SLA.** El objetivo de resolución depende de la prioridad y se cuenta desde que se crea el ticket:

| Prioridad | Crítica | Alta | Media | Baja |
| --- | --- | --- | --- | --- |
| Objetivo de resolución | 4 h | 8 h | 24 h | 72 h |

Un ticket activo está **en tiempo**, **en riesgo** (consumió más del 75 % del plazo) o **vencido**. Un ticket resuelto o cerrado queda **cumplido** o **incumplido** según su fecha de resolución, o **sin dato** si no tiene `resolved_at` (los resueltos antes de aplicar la migración 002). Los objetivos están en `backend/src/services/sla.ts`.

**Panel y tablero.** `GET /stats` calcula las métricas con la misma visibilidad que el listado de tickets: totales, tickets por estado y prioridad, tiempo medio de resolución (solo con tickets que tienen fecha de resolución), carga activa por técnico (solo administrador), cumplimiento de SLA con los tickets que requieren atención y actividad de los últimos 30 días. El tablero Kanban muestra los tickets por estado y permite cambiarlo arrastrando la tarjeta o con el selector de cada una; el servidor valida cada cambio con las mismas reglas.

## 3. Arquitectura

```
                         USUARIO
                            |
                            v
                 FRONTEND REACT + TYPESCRIPT
                            |
                    SUPABASE AUTH (JWT)
                            |
                            v
                  BACKEND NODE.JS + EXPRESS
        /          /           |            \
       v          v            v             v
 POSTGRESQL    MONGODB     GOOGLE GEMINI    STRIPE
 SUPABASE      ATLAS                        CHECKOUT
                                            WEBHOOKS
       ^
       |
 ENDPOINTS INTERNOS  <----  SERVIDOR MCP  <----  CLIENTE MCP
 DEL BACKEND                                     (en el backend)
```

El backend funciona como punto central de comunicación entre los componentes. Gemini propone el uso de herramientas; el backend valida y las ejecuta mediante el cliente MCP. El servidor MCP no accede a las bases de datos: utiliza endpoints internos del backend, que mantienen la validación de identidad, organización y permisos.

### Persistencia de datos

NexDesk utiliza dos bases de datos con responsabilidades diferentes:

| Base de datos | Responsabilidad | Información almacenada |
| --- | --- | --- |
| PostgreSQL (Supabase) | Persistencia relacional principal y fuente de verdad de la aplicación. | Organizaciones, usuarios, membresías, tickets, comentarios, historial de actividad de los tickets, suscripciones, pagos y consumo diario del chat. |
| MongoDB Atlas | Persistencia del historial conversacional. | Conversaciones y mensajes asociados a los identificadores del usuario y de la organización. |

Las tablas principales de PostgreSQL son `organizations`, `users`, `organization_members`, `tickets`, `ticket_comments`, `ticket_events`, `subscriptions`, `payments` y `chat_usage_daily`.

MongoDB almacena las conversaciones y sus mensajes. El backend valida la identidad del usuario, la organización y los permisos antes de consultar o modificar información. La separación de identificadores permite relacionar el historial con el usuario y la organización correspondientes.

PostgreSQL conserva los datos operativos y de negocio; MongoDB se utiliza para el historial del asistente. El servidor MCP no consulta directamente ninguna de estas bases de datos.

### Despliegue, justificación de plataformas y seguridad

| Componente | Plataforma | Por qué se eligió |
| --- | --- | --- |
| Frontend (React y Vite) | Vercel | Es la opción que sugieren los requisitos para frontend web y sirve la aplicación por HTTPS. |
| Backend (Node.js y Express) | Render | Necesita un proceso de servidor siempre disponible para la API y para recibir los webhooks de Stripe, algo que no encaja en un alojamiento estático. Tiene plan gratuito. |
| Servidor MCP | Render, servicio aparte | El servidor MCP no accede a las bases de datos: usa endpoints internos del backend, por lo que se despliega como un servicio independiente. |
| PostgreSQL y autenticación | Supabase | Ofrece PostgreSQL gestionado y Supabase Auth en un solo servicio. |
| Historial de conversaciones | MongoDB Atlas | Base documental gestionada, adecuada para conversaciones con mensajes de estructura flexible. |

La contrapartida de usar los planes gratuitos es que Render suspende los servicios tras unos 15 minutos sin tráfico (ver la sección 12).

**HTTPS.** Las URLs públicas de la aplicación, del backend y del servidor MCP usan HTTPS, que proporcionan las propias plataformas. El webhook de Stripe también apunta a una URL HTTPS.

**Medidas de seguridad implementadas.**

- Autorización por rol y organización en el backend, sin confiar en el cliente.
- Validación de entradas con `zod` en la configuración, las rutas del chat y de tickets y el token interno.
- CORS restringido al origen del frontend y cabeceras de seguridad con `helmet`.
- Límite de peticiones en memoria: 10 registros por hora y por IP (`/register`) y 10 mensajes por minuto y por usuario en el chat, con respuesta 429 y cabecera `Retry-After`. Asume una sola instancia del backend, como en Render Free; con varias habría que moverlo a Redis o a la base de datos.
- Contraseña mínima de 8 caracteres en el formulario de registro, al agregar miembros (validado en el servidor) y al cambiarla desde el perfil.
- Secretos solo en variables de entorno: los `.env` están en `.gitignore` y el repositorio solo versiona los `.env.example`. El historial de Git no contiene claves ni contraseñas.
- Token interno de corta duración (60 s) entre el backend y el servidor MCP, que el servidor verifica en cada petición.
- Verificación de la firma de cada webhook de Stripe sobre el cuerpo original.
- Protecciones que impiden usar claves o eventos del modo real de Stripe (ver la sección 9).

## 4. Estructura del repositorio

```
NexDesk/
├── backend/
│   ├── database/        (esquema y migraciones SQL)
│   ├── scripts/
│   └── src/
│       ├── ai/
│       ├── config/
│       ├── database/
│       ├── internal/
│       ├── lib/
│       ├── mcp/
│       ├── middleware/
│       ├── routes/
│       ├── services/
│       └── types/
│
├── frontend/
│   └── src/
│       ├── components/
│       └── lib/
│
├── mcp-server/
│   ├── scripts/
│   └── src/
│
├── docs/
│   ├── evidence/
│   ├── AVANCE-1.md
│   ├── AVANCE-2.md
│   ├── AVANCE-3.md
│   └── MCP-TOOLS.md
│
├── scripts/
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

## 5. Requisitos

Para ejecutar el proyecto localmente se necesita:

- Node.js y npm.
- Git.
- Un proyecto de Supabase con Auth y PostgreSQL.
- Una instancia de MongoDB Atlas.
- Una API key de Google Gemini.
- Una cuenta de Stripe para probar Checkout.
- Stripe CLI para reenviar webhooks al entorno local.

## 6. Configuración del entorno

### Backend

Crea el archivo de entorno del backend a partir del ejemplo:

```
cp .env.example backend/.env
```

Configura las variables necesarias:

| Variable                  | Descripción                                                              |
| ------------------------- | ------------------------------------------------------------------------ |
| `PORT`                    | Puerto del backend. Por defecto, 3000.                                   |
| `FRONTEND_ORIGIN`         | Dirección del frontend.                                                  |
| `SUPABASE_URL`            | URL del proyecto Supabase.                                               |
| `SUPABASE_ANON_KEY`       | Clave pública anon de Supabase.                                          |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave service_role de Supabase (opcional). Solo la usa el backend para crear las cuentas de los miembros; sin ella, `POST /members` responde 503. Nunca en el frontend. |
| `DATABASE_URL`            | Cadena de conexión PostgreSQL.                                           |
| `MONGODB_URI`             | Cadena de conexión de MongoDB Atlas.                                     |
| `MONGODB_DB`              | Nombre de la base MongoDB (opcional). Por defecto, `nexdesk`.            |
| `MCP_INTERNAL_JWT_SECRET` | Secreto para autenticar comunicaciones internas (mínimo 32 caracteres).  |
| `MCP_SERVER_URL`          | Dirección del servidor MCP.                                              |
| `AI_PROVIDER`             | Proveedor de IA. Por defecto, `gemini`.                                  |
| `AI_API_KEY`              | API key de Google Gemini.                                                |
| `AI_MODEL`                | Modelo de Gemini (opcional). Por defecto, `gemini-3.5-flash-lite`.       |
| `STRIPE_SECRET_KEY`       | Clave secreta de Stripe en modo de prueba (`sk_test_`; el backend rechaza cualquier otra).                               |
| `STRIPE_WEBHOOK_SECRET`   | Secreto de firma del webhook.                                            |
| `STRIPE_PRO_PRICE_ID`     | Identificador del precio mensual Pro.                                    |

El valor de `MCP_INTERNAL_JWT_SECRET` debe coincidir con el utilizado por el servidor MCP.

Puedes generar un secreto aleatorio con:

```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Frontend

Crea `frontend/.env` con las siguientes variables:

```
VITE_API_URL=http://localhost:3000
VITE_SUPABASE_URL=URL_DE_TU_PROYECTO
VITE_SUPABASE_ANON_KEY=CLAVE_PUBLICA_ANON
```

Las variables que comienzan con `VITE_` se utilizan en el navegador. No coloques claves privadas o secretos en ellas.

### Servidor MCP

El servidor MCP utiliza su propio archivo `mcp-server/.env`:

| Variable                  | Descripción                                                   |
| ------------------------- | ------------------------------------------------------------- |
| `BACKEND_URL`             | Dirección del backend, a cuyos endpoints internos se conecta. |
| `MCP_INTERNAL_JWT_SECRET` | El mismo secreto que utiliza el backend.                      |
| `PORT`                    | Puerto del servidor MCP.                                      |

### Proveedor de inteligencia artificial

La integración implementada utiliza Google Gemini. La configuración se realiza mediante las variables del backend:

| Variable | Descripción |
| --- | --- |
| `AI_PROVIDER` | Proveedor de IA. En esta versión se utiliza `gemini`. |
| `AI_API_KEY` | Clave de API de Google Gemini. |
| `AI_MODEL` | Modelo de Gemini. Si no se especifica, se utiliza `gemini-3.5-flash-lite`. |

Para configurar Gemini se necesita una API key válida y establecer `AI_PROVIDER=gemini`. El modelo puede seleccionarse mediante `AI_MODEL`, siempre que esté disponible para la cuenta y la API utilizada.

La variable de proveedor no implica que existan integraciones terminadas con otros proveedores: la integración documentada e implementada en esta versión es Google Gemini.

**Importante:** no publiques archivos `.env`, claves API, secretos de Stripe ni credenciales de bases de datos.

## 7. Instalación y ejecución

Desde la raíz del repositorio, instala las dependencias:

```
cd backend && npm install
cd ../mcp-server && npm install
cd ../frontend && npm install
cd ..
```

Una vez configuradas las variables de entorno, ejecuta los servicios desde la raíz:

```
npm run dev
```

Este comando inicia los tres servicios en modo de desarrollo: backend, servidor MCP y frontend.

El backend dispone de `GET /health` para comprobar el estado de sus conexiones.

### Migraciones

El esquema base está en `backend/database/schema.sql`. La migración `backend/database/migrations/002_ticket_events_and_resolved_at.sql` agrega `tickets.resolved_at`, el trigger que lo mantiene y la tabla `ticket_events`; es necesaria para el cambio de estado, la asignación, el historial y el panel. Se aplica una sola vez, desde `backend/`:

```
npx tsx scripts/apply-migration.ts database/migrations/002_ticket_events_and_resolved_at.sql
```

Corre dentro de una transacción (si algo falla se revierte) y se detiene si la migración ya estaba aplicada. `002_rollback.sql` la revierte.

### Datos de demostración

Para que el panel, el tablero y el SLA tengan información, desde `backend/`:

```
npx tsx scripts/seed-demo.ts           # inserta unos 28 tickets en la organización de admin@test.com (no duplica por título)
npx tsx scripts/seed-demo.ts --reset   # borra solo los tickets de la semilla y los vuelve a crear
```

Los tickets activos se crean con horas relativas a «ahora» para que el SLA se vea variado; con `--reset` el día de la demo quedan «frescos». La opción `--borrar-pruebas` elimina además los tickets cuyo título contiene «prueba».

### Guía rápida de revisión

Quien revise el proyecto necesita sus propias claves de Supabase, MongoDB Atlas, Gemini y Stripe: el repositorio no incluye credenciales ni contraseñas.

1. Completa los archivos `.env` (sección 6) y ejecuta `npm run dev` desde la raíz. `GET /health` debe responder `{"ok":true,"db":"up","mongo":"up"}`.
2. Crea el esquema y los tres usuarios de prueba (`admin@test.com`, `tecnico@test.com` y `empleado@test.com`, con la contraseña que definas en Supabase Auth) siguiendo el paso 2 de la sección 4 de [docs/AVANCE-2.md](docs/AVANCE-2.md).
3. Abre `http://localhost:5173` e inicia sesión con cada usuario.
4. En el chat prueba «¿Quién soy y cuál es mi rol?» (usa `get_my_account`) y «Muéstrame mis tickets» (usa `list_tickets`). Como empleado, pedir crear un ticket usa `create_ticket` y crea un ticket real; a administradores y técnicos esa herramienta no se les ofrece.
5. Pruebas automatizadas, desde `backend/`: `npm run test:chat:integration` y `npx tsx scripts/test-chat-loop.ts`. Las demás pruebas y sus salidas están en la tabla de la sección 10.
6. Pagos: inicia sesión como administrador y activa el plan Pro con la tarjeta de prueba `4242 4242 4242 4242` (requiere Stripe CLI, sección 9).
7. Tickets, tablero, panel y SLA: aplica la migración 002 y carga los datos de demostración (sección 7); después abre las pestañas Tickets, Tablero y Panel como administrador, técnico y empleado, y en el chat pregunta «¿Cómo va el soporte?» como administrador.

## 8. API del chat

Rutas autenticadas del chatbot:

| Método | Ruta                               | Función                                    |
| ------ | ---------------------------------- | ------------------------------------------ |
| DELETE | `/chat/conversations/:id`          | Borra una conversación del usuario.        |
| GET    | `/chat/conversations`              | Lista las conversaciones del usuario.      |
| POST   | `/chat/conversations`              | Crea una conversación.                     |
| GET    | `/chat/conversations/:id/messages` | Consulta los mensajes de una conversación. |
| POST   | `/chat/conversations/:id/messages` | Envía un mensaje al asistente.             |

### Tickets, estadísticas, organización y perfil

| Método | Ruta | Función |
| --- | --- | --- |
| POST | `/tickets` | Crea un ticket (solo `employee`; 403 al alcanzar el tope mensual del plan). |
| GET | `/tickets` | Lista los tickets visibles para el usuario, con su SLA. Parámetros opcionales: `status`, `priority` y `limit` (1 a 100; por defecto 20). |
| GET | `/tickets/:id` | Detalle con comentarios, historial de actividad y SLA. 404 si no existe o no es visible. |
| PATCH | `/tickets/:id/status` | Cambia el estado (administrador, o técnico en un ticket asignado a él). Solo un administrador reabre un ticket cerrado. |
| PUT | `/tickets/:id/assignee` | Asigna un técnico o, con `assigneeId: null`, quita la asignación (solo `admin`). |
| POST | `/tickets/:id/comments` | Agrega un comentario a un ticket visible para el usuario. |
| GET | `/stats` | Métricas y SLA con la visibilidad del rol. |
| GET | `/organization` | Nombre y plan de la organización del usuario. |
| PATCH | `/organization` | Renombra la organización (solo `admin`). |
| GET | `/me` | Perfil del usuario autenticado. |
| PATCH | `/me` | Cambia el nombre del propio usuario. |

### Registro y miembros

| Método | Ruta | Función |
| --- | --- | --- |
| POST | `/register` | Crea organización, usuario, membresía `admin` y suscripción Free en una transacción. Exige sesión válida de Supabase. 409 si la cuenta ya tiene organización. |
| GET | `/members` | Lista los miembros de la organización y el límite del plan (solo `admin`). |
| POST | `/members` | Crea la cuenta y agrega un `employee` o `technician`. 403 si se alcanza el límite del plan, 409 si el correo ya existe (solo `admin`). |
| PATCH | `/members/:userId` | Cambia el rol entre `employee` y `technician`. 403 si el miembro es administrador; 409 si es un técnico con tickets activos asignados (solo `admin`). |
| DELETE | `/members/:userId` | Quita a un miembro de la organización; no permite quitar administradores (solo `admin`). |

## 9. Integración de Stripe

NexDesk incorpora una suscripción Pro de **$199 MXN mensuales**, mediante Stripe Checkout en modo de prueba.

Las rutas implementadas son:

| Método | Ruta                | Función                                           |
| ------ | ------------------- | ------------------------------------------------- |
| GET    | `/billing/status`   | Consulta el estado de la suscripción.             |
| POST   | `/billing/checkout` | Crea una sesión de Checkout para administradores. |
| POST   | `/stripe/webhook`   | Recibe y verifica eventos de Stripe.              |

El webhook verifica la firma de Stripe utilizando el cuerpo original de la petición antes de procesar los eventos.

Para probar los webhooks localmente se utiliza Stripe CLI:

```
stripe listen --forward-to localhost:3000/stripe/webhook
```

En local, `STRIPE_WEBHOOK_SECRET` lleva el secreto que imprime Stripe CLI. En el despliegue (Render) lleva el secreto de firma del destino de webhook configurado en el Dashboard de Stripe; son valores distintos.

**Estado:** NexDesk está desplegado en producción con Stripe en **modo de prueba**. No se procesan cobros reales ni se usan datos reales de tarjetas: el pago se prueba con tarjetas de prueba de Stripe, como `4242 4242 4242 4242`. El backend lo exige (ver «Protecciones del modo de prueba»).

### Flujo de suscripción

1. Un administrador pulsa el botón para activar el plan Pro y el frontend llama a `POST /billing/checkout`.
2. El backend valida el rol `admin`, responde 409 si la organización ya tiene Pro activo, comprueba que el precio sea de 199 MXN mensuales y crea una sesión de Stripe Checkout con `organizationId` y `userId` en los metadatos.
3. El usuario paga en la página alojada por Stripe: los datos de la tarjeta nunca pasan por NexDesk.
4. Stripe envía eventos a `POST /stripe/webhook`. El backend verifica la firma con el cuerpo original y sincroniza las tablas `subscriptions` y `payments` en PostgreSQL.
5. `GET /billing/status` refleja el plan y el frontend muestra «Plan Pro activo».

Eventos que procesa el webhook (los siete que se configuran en el destino de Stripe):

| Evento | Efecto |
| --- | --- |
| `checkout.session.completed`, `checkout.session.async_payment_succeeded` | Sincronizan la suscripción de la organización. |
| `customer.subscription.created`, `.updated`, `.deleted` | Actualizan plan y estado en `subscriptions`. |
| `invoice.paid`, `invoice.payment_failed` | Registran el pago en `payments`; un evento repetido no se duplica (`stripe_event_id` único). |

### Protecciones del modo de prueba

Estas protecciones son intencionales y **no deben quitarse** mientras NexDesk opere en modo de prueba:

| Ubicación | Protección |
| --- | --- |
| `backend/src/lib/stripe.ts` | `getStripeClient()` lanza un error si la clave no empieza con `sk_test_`. |
| `POST /billing/checkout` | Responde 503 si la clave no es `sk_test_` o falta `STRIPE_PRO_PRICE_ID`. |
| `POST /stripe/webhook` | Responde 503 si la clave no es `sk_test_` o falta el secreto del webhook, y 400 a cualquier evento con `livemode` verdadero. |

### Evidencia de pruebas de Stripe

| Entorno | Comprobación | Estado | Evidencia |
| --- | --- | --- | --- |
| Local (Stripe CLI) | Checkout completo con tarjeta de prueba, webhooks y sincronización de `subscriptions` y `payments` | Probado manualmente el 30 nov 2026; la salida de la terminal no se conservó | [stripe-tests.md](docs/evidence/stripe-tests.md), secciones 3 y 4 |
| Local (scripts) | Firma ausente o inválida (400), evento de modo real (400), Checkout sin token (401), con empleado y técnico (403) e idempotencia de un evento repetido | Probado | [stripe-idempotency-output.txt](docs/evidence/stripe-idempotency-output.txt) |
| Local (script) | Checkout con Pro activo (409) | Probado | [stripe-409-output.txt](docs/evidence/stripe-409-output.txt) |
| Local (script, reloj de prueba) | Pago fallido (`past_due`) y cancelación de la suscripción | Probado | [stripe-failure-cancel-output.txt](docs/evidence/stripe-failure-cancel-output.txt) |
| Nube (Render) | Entrega del webhook: firma inválida devuelve 400 y un `invoice.paid` sintético de `stripe trigger` devuelve 200 | Verificado; sin archivo de salida | [docs/AVANCE-3.md](docs/AVANCE-3.md), sección 2 |
| Nube (Render + Vercel) | Checkout completo con tarjeta de prueba y webhook real: plan Pro activo, tres eventos con 200 y un pago `succeeded` por 19900 | Verificado el 8 dic 2026 (UTC); transcripción manual de pantalla y SQL | [stripe-cloud-checkout-output.txt](docs/evidence/stripe-cloud-checkout-output.txt) |

Ninguna de estas pruebas involucra pagos reales.

### Configuración del proveedor real (no habilitada)

NexDesk **no** puede operar hoy en modo real: las protecciones anteriores lo impiden, y cambiar únicamente las variables de entorno no habilita pagos reales. No se deben retirar esas protecciones como parte de esta entrega académica. Esta sección describe lo que haría falta en una futura migración controlada; nada de lo siguiente está implementado ni se ha probado.

**Configuración en Stripe**

1. **Activar la cuenta.** Completar en el Dashboard de Stripe los datos del negocio, la verificación de identidad y la cuenta bancaria donde se recibirán los pagos. Stripe indica los requisitos exactos según el país.
2. **Crear producto y precio en modo real.** El modo de prueba y el modo real son entornos separados: los productos, precios y claves no se copian. Crear «NexDesk Pro» con un precio recurrente de **199 MXN mensuales**. Su identificador `price_...` será el nuevo `STRIPE_PRO_PRICE_ID`. El backend rechaza precios que no sean de 199 MXN al mes.
3. **Obtener la clave secreta real** (`sk_live_...`, o una clave restringida `rk_live_...` con los permisos mínimos). Guardarla solo como variable de entorno en Render, administrada exclusivamente en el backend; nunca en el repositorio ni en variables `VITE_`.
4. **Crear el webhook en modo real.** Registrar un destino apuntando a `https://<backend>/stripe/webhook` con los siete eventos de la tabla anterior. Su secreto de firma `whsec_...` es distinto al del destino de pruebas y va en `STRIPE_WEBHOOK_SECRET`.
5. **Actualizar las variables del backend en Render:** `STRIPE_SECRET_KEY`, `STRIPE_PRO_PRICE_ID` y `STRIPE_WEBHOOK_SECRET` con los valores reales, y comprobar que `FRONTEND_ORIGIN` sea la URL pública de producción (se usa en las URL de éxito y cancelación).

**Cambios de código necesarios (no aplicados)**

| Archivo | Cambio requerido |
| --- | --- |
| `backend/src/lib/stripe.ts` | Hoy exige `sk_test_`. Debería aceptar `sk_live_` solo cuando se active el modo real de forma explícita (por ejemplo, una variable de entorno de modo que hoy no existe), manteniendo el rechazo por defecto. |
| `backend/src/routes/billing.ts` | La misma condición en `POST /checkout`, que hoy responde 503 si la clave no es `sk_test_`. |
| `backend/src/routes/stripeWebhook.ts` | Hoy rechaza todo evento `livemode`. Debería aceptar únicamente eventos cuyo `livemode` coincida con el modo configurado y rechazar los demás, para no mezclar eventos de prueba y reales. |
| `backend/scripts/test-stripe-webhook.ts` | Hoy comprueba que un evento de modo real se rechaza con 400; habría que ajustarlo a la nueva regla. |
| README y `docs/` | Retirar las referencias a «solo modo de prueba». |

**Antes de cobrar a clientes reales**

- Completar en la nube el checkout con webhook real en modo de prueba (pendiente, ver la tabla de evidencia).
- Realizar una revisión de seguridad y de configuración, y probar el flujo antes de habilitar cualquier cobro.
- Definir el tratamiento de impuestos y facturación según la normativa aplicable, además de términos del servicio y aviso de privacidad.
- Hacer una primera compra real controlada y reembolsarla desde el Dashboard para confirmar que el flujo completo funciona.

## 10. Pruebas y evidencias

Las pruebas realizadas y sus resultados documentados se encuentran en `docs/evidence/`.

| Archivo                           | Contenido                                        |
| --------------------------------- | ------------------------------------------------ |
| `auth-tests.md`                   | Pruebas de autenticación y autorización.         |
| `tickets-tests.md`                | Pruebas de operaciones con tickets.              |
| `mongodb-tests.md`                | Pruebas de persistencia en MongoDB.              |
| `internal-endpoints-tests.md`     | Pruebas de endpoints internos.                   |
| `internal-conversations-tests.md` | Pruebas de endpoints internos de conversaciones. |
| `mcp-server-probe.md`             | Sondeo del servidor MCP.                         |
| `mcp-tools-tests.md`              | Pruebas de herramientas MCP.                     |
| `mcp-client-tests.md`             | Pruebas del cliente MCP.                         |
| `mcp-resilience-expiry-output.txt` | Renovación del token MCP en sesión abierta (`--expiry`). |
| `mcp-resilience-expiry-intento1-fallido.txt` | Corrida previa fallida tras inactividad de Render (ver AVANCE-3). |
| `stripe-tests.md`                 | Pruebas manuales de Stripe en modo de prueba.    |
| `stripe-negative-output.txt`      | Salida del script de rechazos de Stripe.         |
| `stripe-idempotency-output.txt`   | Evento repetido (idempotencia) de Stripe.        |
| `stripe-409-output.txt`           | Checkout con Pro activo (409).                   |
| `stripe-failure-cancel-output.txt`| Pago fallido y cancelación.                      |
| `stripe-cloud-checkout-output.txt` | Checkout completo en la nube (transcripción manual). |
| `chat-integration-tests.md`       | Pruebas de integración del chat.                 |

Scripts de prueba disponibles:

| Directorio   | Scripts                                                    |
| ------------ | ---------------------------------------------------------- |
| `backend`    | `test:mcp`, `test:mcp:resilience`, `test:chat:integration`, `test:plan-limits` |
| `mcp-server` | `test`, `test:tools`, `typecheck`, `probe`                 |

`test:mcp` comprueba que el cliente descubra las diez herramientas. `test:plan-limits` verifica los límites del plan contra la base real (uso en el encabezado del script).

Los resultados deben interpretarse de acuerdo con el alcance de cada prueba. Las pruebas manuales contra servicios externos no representan pruebas automatizadas de esos proveedores.

## 11. Planes de suscripción

| Característica                         | Free   | Pro          |
| -------------------------------------- | ------ | ------------ |
| Precio                                 | $0 MXN | $199 MXN/mes |
| Usuarios                               | 3      | 10           |
| Tickets mensuales (por organización)   | 30     | 200          |
| Mensajes de chatbot por día y usuario  | 20     | 100          |

El backend aplica el tope de tickets al crear un ticket (403), el de mensajes diarios al enviar un mensaje al chat (429) y el de usuarios al agregar un miembro (403). Solo una suscripción Pro activa recibe los límites Pro.

## 12. Limitaciones actuales

- NexDesk está desplegado en producción en Vercel y Render mediante sus planes gratuitos, con Stripe en modo de prueba; no se procesan cobros reales. El modo real está bloqueado por diseño y su configuración futura se describe en la sección 9. Los detalles y verificaciones del despliegue se describen en [docs/AVANCE-3.md](docs/AVANCE-3.md).
- Render Free se duerme tras unos 15 minutos sin tráfico; la primera petición puede tardar cerca de un minuto.
- No se soportan usuarios con múltiples organizaciones.
- No hay invitaciones por correo: el administrador crea la cuenta del miembro con una contraseña inicial.
- Los objetivos de SLA son fijos (4, 8, 24 y 72 h según la prioridad), iguales para todas las organizaciones, y no se pausan cuando un ticket está en espera. Los tickets resueltos antes de aplicar la migración 002 no tienen fecha de resolución y se muestran como «Sin dato».
- La lista y el tablero cargan como máximo los 100 tickets más recientes. Arrastrar tarjetas no funciona en pantallas táctiles; cada tarjeta ofrece un selector para cambiar el estado.
- El límite de peticiones vive en memoria del proceso y asume una sola instancia del backend.
- Las funciones posteriores al Avance 3 (cambio de estado y asignación, historial, SLA, panel, tablero, perfil, administración de la organización y las cuatro herramientas MCP nuevas) no tienen pruebas automatizadas ni evidencia archivada en `docs/evidence/`.
- La integración de Gemini se probó manualmente, no con una batería automatizada.
- Stripe: en la nube se verificaron la entrega del webhook (400 con firma inválida y 200 con un evento sintético) y un checkout completo con tarjeta de prueba que cambió el plan de una organización a Pro. El pago fallido, la cancelación y el 409 solo se probaron en local.
- Pendiente de verificar en la nube: el técnico asignado que comenta su ticket, `add_ticket_comment` desde el chat desplegado y el login como técnico.

## 13. Documentación académica

- [Avance 1 — Propuesta y diseño](docs/AVANCE-1.md)
- [Avance 2 — Implementación y evidencias](docs/AVANCE-2.md)
- [Avance 3 — Despliegue y verificación](docs/AVANCE-3.md)
- [Herramientas MCP](docs/MCP-TOOLS.md)
- Evidencias de pruebas en [docs/evidence/](docs/evidence/).

Los documentos de avance describen el estado del proyecto en la fecha de cada entrega (por ejemplo, el Avance 3 documenta seis herramientas MCP); el estado actual está en este README y en [docs/MCP-TOOLS.md](docs/MCP-TOOLS.md).

**Materia:** Programación Lógica y Funcional, Unidad 4.
**Institución:** Tecnológico Nacional de México, Campus Nuevo León.
**Equipo:** 04.
**Grupo:** 8AA.
**Integrante:** Arnoldo.

**Importante:** este README describe el estado actual del proyecto: una aplicación desplegada en producción, en Vercel y Render, con Stripe en modo de prueba. No afirma que NexDesk procese cobros reales.
