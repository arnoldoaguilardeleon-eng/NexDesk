<div align="center">

<img src="docs/assets/banner.svg" alt="NexDesk: mesa de ayuda con asistente de IA y MCP" width="100%">

<br>

**Plataforma de mesa de ayuda (IT Service Management) con un asistente de IA que consulta y opera sobre los tickets de tu organización mediante Model Context Protocol.**

![Estado](https://img.shields.io/badge/estado-en%20producci%C3%B3n-22c55e?style=flat-square)
![Stripe](https://img.shields.io/badge/Stripe-modo%20de%20prueba-635BFF?style=flat-square)
![Herramientas MCP](https://img.shields.io/badge/herramientas%20MCP-10-000000?style=flat-square)
![Roles](https://img.shields.io/badge/roles-admin%20%C2%B7%20t%C3%A9cnico%20%C2%B7%20empleado-0ea5e9?style=flat-square)

[![Abrir NexDesk](https://img.shields.io/badge/Abrir_NexDesk-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://nex-desk-wmce.vercel.app)
[![Estado del backend](https://img.shields.io/badge/Backend-health-46E3B7?style=for-the-badge&logo=render&logoColor=black)](https://nexdesk-backend-facr.onrender.com/health)
[![Estado del servidor MCP](https://img.shields.io/badge/Servidor_MCP-health-000000?style=for-the-badge&logo=modelcontextprotocol&logoColor=white)](https://nexdesk-mcp.onrender.com/health)
[![Repositorio](https://img.shields.io/badge/Repositorio-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/arnoldoaguilardeleon-eng/NexDesk)

</div>

> [!NOTE]
> NexDesk está desplegado en producción (Vercel y Render) con Stripe en **modo de prueba**: no se realizan cobros reales. Render Free suspende los servicios tras un periodo sin tráfico; abre los dos enlaces de estado unos minutos antes de revisar. Cuentas de prueba: `admin@test.com`, `tecnico@test.com` y `empleado@test.com` (la contraseña se entrega por correo).

**Contenido:**
[Qué ofrece](#qué-ofrece) ·
[Tecnologías](#tecnologías) ·
[Arquitectura](#arquitectura) ·
[Herramientas MCP](#herramientas-mcp) ·
[Roles](#roles-y-permisos) ·
[Tickets y SLA](#tickets-historial-y-sla) ·
[Planes](#planes) ·
[Seguridad](#seguridad) ·
[Despliegue](#despliegue) ·
[Primeros pasos](#primeros-pasos) ·
[API](#api) ·
[Pagos](#pagos-con-stripe) ·
[Pruebas](#pruebas-y-evidencias) ·
[Limitaciones](#limitaciones) ·
[Estructura](#estructura-del-repositorio) ·
[Documentación](#documentación-académica)

<!--
Capturas de pantalla: guárdalas en docs/assets/ y agrégalas aquí, por ejemplo:
![Panel de soporte](docs/assets/panel.png)
-->

## Qué ofrece

NexDesk centraliza las solicitudes de soporte de una organización en una aplicación web. Su interfaz principal es un chatbot con Google Gemini que, mediante MCP, consulta y ejecuta solo las operaciones que el rol del usuario autoriza.

| | | |
| --- | --- | --- |
| 🤖 **Asistente con IA** | 🎫 **Tickets con SLA** | 📊 **Panel y tablero** |
| Chat con Gemini que consulta tu cuenta y opera tickets con 10 herramientas MCP, según tu rol. Responde con formato y enlaces a los tickets. | Cambio de estado, asignación, comentarios, historial de actividad y plazos de resolución por prioridad. | Métricas, gráficas y tickets en riesgo, además de un tablero Kanban con arrastrar y soltar. |
| 🔐 **Roles y organizaciones** | 💳 **Planes con Stripe** | 🗄️ **Dos bases de datos** |
| Cada organización es independiente, con roles de administrador, técnico y empleado validados siempre en el servidor. | Plan Free y plan Pro de $199 MXN al mes con Stripe Checkout y webhooks firmados, en modo de prueba. | PostgreSQL para los datos del negocio y MongoDB para el historial de conversaciones. |

Además: registro de organizaciones nuevas, administración de miembros y roles, perfil de usuario, límites por plan, límite de peticiones, tema claro y oscuro y datos de demostración.

## Tecnologías

| Capa | Tecnologías |
| --- | --- |
| **Frontend** | ![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB) ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white) ![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white) ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white) |
| **Backend** | ![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white) ![Express](https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white) ![Zod](https://img.shields.io/badge/Zod-408AFF?style=for-the-badge&logo=zod&logoColor=white) |
| **Autenticación y datos** | ![Supabase](https://img.shields.io/badge/Supabase_Auth-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white) ![MongoDB](https://img.shields.io/badge/MongoDB_Atlas-47A248?style=for-the-badge&logo=mongodb&logoColor=white) |
| **IA e integración** | ![Google Gemini](https://img.shields.io/badge/Google_Gemini-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white) ![MCP](https://img.shields.io/badge/Model_Context_Protocol-000000?style=for-the-badge&logo=modelcontextprotocol&logoColor=white) |
| **Pagos** | ![Stripe](https://img.shields.io/badge/Stripe_Checkout_y_Webhooks-635BFF?style=for-the-badge&logo=stripe&logoColor=white) |
| **Despliegue** | ![Vercel](https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white) ![Render](https://img.shields.io/badge/Render-46E3B7?style=for-the-badge&logo=render&logoColor=black) ![GitHub](https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white) |

## Arquitectura

```mermaid
flowchart TB
    user(["👤 Usuario"]) --> fe["<b>Frontend</b><br/>React · TypeScript · Vite"]
    fe -->|"inicio de sesión"| auth["<b>Supabase Auth</b><br/>JWT"]
    fe -->|"API + JWT"| be["<b>Backend</b><br/>Node.js · Express"]
    be --> pg[("<b>PostgreSQL</b><br/>Supabase")]
    be --> mongo[("<b>MongoDB Atlas</b>")]
    be --> gem["<b>Google Gemini</b>"]
    be --> stripe["<b>Stripe</b><br/>Checkout · Webhooks"]
    be <-->|"cliente MCP"| mcp["<b>Servidor MCP</b>"]
```

El backend es el punto central: valida la identidad, la organización y los permisos antes de cada operación. Gemini propone el uso de herramientas; el backend las ejecuta mediante el cliente MCP. El servidor MCP **no accede a las bases de datos**: llama a endpoints internos del backend con un token de 60 segundos, que conservan la validación de identidad, organización y rol.

### Cómo trabaja el asistente

```mermaid
sequenceDiagram
    actor U as Usuario
    participant F as Frontend
    participant B as Backend
    participant G as Gemini
    participant M as Servidor MCP
    U->>F: «¿Qué tickets están vencidos?»
    F->>B: POST /chat/conversations/:id/messages (JWT)
    B->>G: mensaje + herramientas que el rol puede usar
    G-->>B: propone usar get_ticket_stats
    B->>M: ejecuta la herramienta (cliente MCP, token interno)
    M->>B: GET /internal/stats (token de 60 s)
    B-->>M: datos filtrados por organización y rol
    M-->>B: resultado
    B->>G: resultado de la herramienta
    G-->>B: respuesta final
    B-->>F: respuesta y herramientas usadas
```

### Persistencia de datos

| Base de datos | Responsabilidad | Información almacenada |
| --- | --- | --- |
| **PostgreSQL** (Supabase) | Fuente de verdad de la aplicación. | Organizaciones, usuarios, membresías, tickets, comentarios, historial de actividad de los tickets, suscripciones, pagos y consumo diario del chat. |
| **MongoDB Atlas** | Historial conversacional. | Conversaciones y mensajes asociados a los identificadores del usuario y de la organización. |

```mermaid
erDiagram
    organizations ||--o{ organization_members : tiene
    users ||--o{ organization_members : pertenece
    organizations ||--o{ tickets : contiene
    users ||--o{ tickets : "reporta y atiende"
    tickets ||--o{ ticket_comments : recibe
    tickets ||--o{ ticket_events : "historial"
    organizations ||--o{ subscriptions : contrata
    organizations ||--o{ payments : registra
    users ||--o{ chat_usage_daily : "consumo del chat"
    tickets {
        uuid id
        bigint number
        text priority
        text status
        timestamptz created_at
        timestamptz resolved_at
    }
```

PostgreSQL conserva los datos operativos y de negocio; MongoDB, el historial del asistente. El backend valida la identidad, la organización y los permisos antes de consultar o modificar cualquiera de las dos.

## Herramientas MCP

El servidor MCP expone diez herramientas. El asistente solo recibe las que el rol del usuario puede usar, y el backend vuelve a validar el permiso en cada llamada. La referencia completa (entradas, salidas, permisos y errores) está en [docs/MCP-TOOLS.md](docs/MCP-TOOLS.md).

| Herramienta | Qué hace | Quién la usa |
| --- | --- | --- |
| `get_my_account` | Cuenta, rol, organización, plan y consumo del usuario. | Todos |
| `list_tickets` | Lista los tickets visibles, con su SLA. | Todos |
| `get_ticket_details` | Detalle de un ticket con sus comentarios. | Todos |
| `add_ticket_comment` | Agrega un comentario a un ticket visible. | Todos |
| `get_conversation_history` | Recupera el historial de conversaciones propio (MongoDB). | Todos |
| `get_ticket_stats` | Métricas de soporte y de SLA según el alcance del rol. | Todos |
| `create_ticket` | Crea un ticket de soporte. | Empleado |
| `update_ticket_status` | Cambia el estado; solo un administrador reabre un ticket cerrado. | Administrador y técnico (los asignados) |
| `assign_ticket` | Asigna un ticket a un técnico o quita la asignación. | Administrador |
| `list_technicians` | Lista los técnicos para poder asignarles tickets. | Administrador |

## Roles y permisos

Cada usuario pertenece a una organización con un rol: `employee`, `technician` o `admin`. Todos los permisos los valida el backend a partir del usuario autenticado y de su organización; ni el frontend, ni el servidor MCP, ni la IA autorizan operaciones. Una operación no permitida responde 403, y un ticket inexistente o ajeno responde «no encontrado».

| Operación | Empleado | Técnico | Administrador |
| --- | :---: | :---: | :---: |
| Crear un ticket | ✅ | ❌ | ❌ |
| Ver tickets | Los que reportó | Los asignados a él | Todos los de la organización |
| Comentar un ticket | En los que reportó | En los asignados | En todos los de la organización |
| Cambiar el estado de un ticket | ❌ | Solo los asignados | Todos |
| Reabrir un ticket cerrado | ❌ | ❌ | ✅ |
| Asignar un ticket a un técnico | ❌ | ❌ | ✅ |
| Ver el panel de métricas y SLA | De sus tickets | De los asignados | De toda la organización |
| Historial de chat | Solo el propio | Solo el propio | Solo el propio |
| Agregar, quitar o cambiar el rol de miembros; renombrar la organización | ❌ | ❌ | ✅ |
| Activar el plan Pro | ❌ | ❌ | ✅ |
| Editar su nombre y su contraseña | ✅ | ✅ | ✅ |

- Cualquier persona puede registrarse y crear su propia organización; queda como administrador (el rol nunca lo decide el cliente).
- El administrador agrega empleados y técnicos desde la pestaña Miembros; el límite de usuarios del plan se valida en el servidor.
- El rol de un administrador no se puede cambiar, y un técnico con tickets activos asignados no puede pasar a empleado hasta reasignarlos (409).
- Un usuario pertenece a una sola organización.

## Tickets, historial y SLA

**Ciclo de vida.** Un ticket nace `open` y puede pasar por `in_progress`, `on_hold`, `resolved` y `closed`. Un trigger de la base de datos mantiene `tickets.resolved_at` cuando cambia el estado. El administrador cambia el estado de cualquier ticket de su organización y el técnico solo el de los que tiene asignados; un ticket cerrado solo lo reabre un administrador.

**Asignación.** Solo un administrador asigna tickets. El técnico debe pertenecer a la misma organización y la asignación puede quitarse.

**Historial de actividad.** La tabla `ticket_events` es de solo anexar (un trigger rechaza los `UPDATE`) y registra `created`, `status_changed`, `assigned` y `unassigned`; el tipo `priority_changed` está previsto en la tabla, pero ninguna operación lo genera todavía. Cada evento guarda quién lo hizo, su rol, el origen (`api` desde la interfaz o `mcp` desde el asistente) y los valores anterior y nuevo. Se escribe en la misma transacción que el cambio.

**SLA.** El objetivo de resolución depende de la prioridad y se cuenta desde que se crea el ticket:

| Prioridad | Crítica | Alta | Media | Baja |
| --- | :---: | :---: | :---: | :---: |
| Objetivo de resolución | 4 h | 8 h | 24 h | 72 h |

| Estado del SLA | Se aplica a | Significado |
| --- | --- | --- |
| 🟢 En tiempo | Tickets activos | Consumió menos del 75 % del plazo. |
| 🟡 En riesgo | Tickets activos | Consumió más del 75 % del plazo. |
| 🔴 Vencido | Tickets activos | Superó el plazo. |
| ✅ Cumplido | Resueltos o cerrados | Se resolvió dentro del plazo. |
| ❌ Incumplido | Resueltos o cerrados | Se resolvió fuera del plazo. |
| ⚪ Sin dato | Resueltos o cerrados | No tiene `resolved_at` (resueltos antes de la migración 002). |

Los objetivos están en `backend/src/services/sla.ts`.

**Panel y tablero.** `GET /stats` calcula las métricas con la misma visibilidad que el listado de tickets: totales, tickets por estado y prioridad, tiempo medio de resolución (solo con tickets que tienen fecha de resolución), carga activa por técnico (solo administrador), cumplimiento de SLA con los tickets que requieren atención y actividad de los últimos 30 días. El tablero Kanban cambia el estado arrastrando la tarjeta o con el selector de cada una; el servidor valida cada cambio con las mismas reglas.

## Planes

| Característica | Free | Pro |
| --- | :---: | :---: |
| Precio | $0 MXN | $199 MXN al mes |
| Usuarios | 3 | 10 |
| Tickets al mes (por organización) | 30 | 200 |
| Mensajes de chatbot por día y usuario | 20 | 100 |

El backend aplica el tope de tickets al crear un ticket (403), el de mensajes diarios al enviar un mensaje al chat (429) y el de usuarios al agregar un miembro (403). Solo una suscripción Pro activa recibe los límites Pro.

## Seguridad

- **Autorización en el servidor** por rol y organización, sin confiar en el cliente.
- **Validación de entradas** con `zod` en la configuración, las rutas y el token interno.
- **CORS** restringido al origen del frontend y cabeceras de seguridad con `helmet`.
- **Límite de peticiones** en memoria: 10 registros por hora y por IP y 10 mensajes por minuto y por usuario en el chat, con respuesta 429 y `Retry-After`. Asume una sola instancia del backend; con varias habría que moverlo a Redis o a la base de datos.
- **Contraseña mínima de 8 caracteres** en el registro, al agregar miembros (validado en el servidor) y al cambiarla desde el perfil.
- **Secretos solo en variables de entorno:** los `.env` están en `.gitignore` y el repositorio solo versiona los `.env.example`. El historial de Git no contiene claves ni contraseñas.
- **Token interno de 60 segundos** entre el backend y el servidor MCP, verificado en cada petición. Los textos de usuarios se tratan como datos, no como instrucciones, en las respuestas de las herramientas.
- **Webhooks de Stripe** con verificación de la firma sobre el cuerpo original, y protecciones que impiden usar claves o eventos del modo real (ver [Pagos con Stripe](#pagos-con-stripe)).
- **HTTPS** en la aplicación, el backend, el servidor MCP y el webhook, proporcionado por las plataformas.

## Despliegue

| Componente | Plataforma | Por qué se eligió |
| --- | --- | --- |
| Frontend (React y Vite) | **Vercel** | Es la opción que sugieren los requisitos para frontend web y sirve la aplicación por HTTPS. |
| Backend (Node.js y Express) | **Render** | Necesita un proceso de servidor siempre disponible para la API y para recibir los webhooks de Stripe, algo que no encaja en un alojamiento estático. Tiene plan gratuito. |
| Servidor MCP | **Render**, servicio aparte | No accede a las bases de datos: usa endpoints internos del backend, por lo que se despliega como un servicio independiente. |
| PostgreSQL y autenticación | **Supabase** | PostgreSQL gestionado y Supabase Auth en un solo servicio. |
| Historial de conversaciones | **MongoDB Atlas** | Base documental gestionada, adecuada para conversaciones con mensajes de estructura flexible. |

| Componente | URL |
| --- | --- |
| Frontend | https://nex-desk-wmce.vercel.app |
| Backend (estado) | https://nexdesk-backend-facr.onrender.com/health |
| Servidor MCP (estado) | https://nexdesk-mcp.onrender.com/health |
| Repositorio | https://github.com/arnoldoaguilardeleon-eng/NexDesk |

> [!WARNING]
> Con los planes gratuitos, Render suspende los servicios tras unos 15 minutos sin tráfico y la primera petición puede tardar cerca de un minuto. Los detalles y verificaciones del despliegue están en [docs/AVANCE-3.md](docs/AVANCE-3.md).

## Primeros pasos

### Requisitos

- Node.js y npm, y Git.
- Un proyecto de Supabase con Auth y PostgreSQL.
- Una instancia de MongoDB Atlas.
- Una API key de Google Gemini.
- Una cuenta de Stripe (modo de prueba) y Stripe CLI para reenviar webhooks al entorno local.

### Instalación y ejecución

```bash
cd backend && npm install
cd ../mcp-server && npm install
cd ../frontend && npm install
cd ..
```

Después de configurar las variables de entorno (sección siguiente), desde la raíz:

```bash
npm run dev
```

Inicia los tres servicios en modo de desarrollo: backend, servidor MCP y frontend (`http://localhost:5173`). El backend dispone de `GET /health` para comprobar el estado de sus conexiones.

### Variables de entorno

No se publica ningún valor secreto: el repositorio solo incluye `.env.example`. Crea `backend/.env` con `cp .env.example backend/.env`.

<details>
<summary><b>Backend</b> (<code>backend/.env</code>)</summary>

| Variable | Descripción |
| --- | --- |
| `PORT` | Puerto del backend. Por defecto, 3000. |
| `FRONTEND_ORIGIN` | Dirección del frontend. |
| `SUPABASE_URL` | URL del proyecto Supabase. |
| `SUPABASE_ANON_KEY` | Clave pública anon de Supabase. |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave service_role de Supabase (opcional). Solo la usa el backend para crear las cuentas de los miembros; sin ella, `POST /members` responde 503. Nunca en el frontend. |
| `DATABASE_URL` | Cadena de conexión PostgreSQL. |
| `MONGODB_URI` | Cadena de conexión de MongoDB Atlas. |
| `MONGODB_DB` | Nombre de la base MongoDB (opcional). Por defecto, `nexdesk`. |
| `MCP_INTERNAL_JWT_SECRET` | Secreto para autenticar comunicaciones internas (mínimo 32 caracteres). |
| `MCP_SERVER_URL` | Dirección del servidor MCP. |
| `AI_PROVIDER` | Proveedor de IA. Por defecto, `gemini`. |
| `AI_API_KEY` | API key de Google Gemini. |
| `AI_MODEL` | Modelo de Gemini (opcional). Por defecto, `gemini-3.5-flash-lite`. |
| `STRIPE_SECRET_KEY` | Clave secreta de Stripe en modo de prueba (`sk_test_`; el backend rechaza cualquier otra). |
| `STRIPE_WEBHOOK_SECRET` | Secreto de firma del webhook. |
| `STRIPE_PRO_PRICE_ID` | Identificador del precio mensual Pro. |

El valor de `MCP_INTERNAL_JWT_SECRET` debe coincidir con el del servidor MCP. Para generar un secreto aleatorio:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

</details>

<details>
<summary><b>Frontend</b> (<code>frontend/.env</code>)</summary>

```
VITE_API_URL=http://localhost:3000
VITE_SUPABASE_URL=URL_DE_TU_PROYECTO
VITE_SUPABASE_ANON_KEY=CLAVE_PUBLICA_ANON
```

Las variables que comienzan con `VITE_` se utilizan en el navegador. No coloques claves privadas o secretos en ellas.

</details>

<details>
<summary><b>Servidor MCP</b> (<code>mcp-server/.env</code>)</summary>

| Variable | Descripción |
| --- | --- |
| `BACKEND_URL` | Dirección del backend, a cuyos endpoints internos se conecta. |
| `MCP_INTERNAL_JWT_SECRET` | El mismo secreto que utiliza el backend. |
| `PORT` | Puerto del servidor MCP. |

</details>

<details>
<summary><b>Proveedor de inteligencia artificial</b></summary>

La integración implementada utiliza **Google Gemini**. Para configurarla se necesita una API key válida y `AI_PROVIDER=gemini`; el modelo puede cambiarse con `AI_MODEL`, siempre que esté disponible para la cuenta y la API utilizada. La variable de proveedor no implica que existan integraciones terminadas con otros proveedores.

</details>

> [!IMPORTANT]
> No publiques archivos `.env`, claves API, secretos de Stripe ni credenciales de bases de datos.

### Migraciones

El esquema base está en `backend/database/schema.sql`. La migración `002_ticket_events_and_resolved_at.sql` agrega `tickets.resolved_at`, el trigger que lo mantiene y la tabla `ticket_events`; es necesaria para el cambio de estado, la asignación, el historial y el panel. Se aplica una sola vez, desde `backend/`:

```bash
npx tsx scripts/apply-migration.ts database/migrations/002_ticket_events_and_resolved_at.sql
```

Corre dentro de una transacción (si algo falla se revierte) y se detiene si la migración ya estaba aplicada. `002_rollback.sql` la revierte.

### Datos de demostración

Para que el panel, el tablero y el SLA tengan información, desde `backend/`:

```bash
npx tsx scripts/seed-demo.ts           # inserta unos 28 tickets en la organización de admin@test.com (no duplica por título)
npx tsx scripts/seed-demo.ts --reset   # borra solo los tickets de la semilla y los vuelve a crear
```

Los tickets activos se crean con horas relativas a «ahora» para que el SLA se vea variado; con `--reset` el día de la demo quedan «frescos». La opción `--borrar-pruebas` elimina además los tickets cuyo título contiene «prueba».

### Guía rápida de revisión

Quien revise el proyecto necesita sus propias claves de Supabase, MongoDB Atlas, Gemini y Stripe: el repositorio no incluye credenciales ni contraseñas.

1. Completa los archivos `.env` y ejecuta `npm run dev` desde la raíz. `GET /health` debe responder `{"ok":true,"db":"up","mongo":"up"}`.
2. Crea el esquema y los tres usuarios de prueba (`admin@test.com`, `tecnico@test.com` y `empleado@test.com`, con la contraseña que definas en Supabase Auth) siguiendo el paso 2 de la sección 4 de [docs/AVANCE-2.md](docs/AVANCE-2.md).
3. Abre `http://localhost:5173` e inicia sesión con cada usuario.
4. En el chat prueba «¿Quién soy y cuál es mi rol?» (usa `get_my_account`) y «Muéstrame mis tickets» (usa `list_tickets`). Como empleado, pedir crear un ticket usa `create_ticket` y crea un ticket real; a administradores y técnicos esa herramienta no se les ofrece.
5. Pruebas automatizadas, desde `backend/`: `npm run test:chat:integration` y `npx tsx scripts/test-chat-loop.ts`. Las demás están en [Pruebas y evidencias](#pruebas-y-evidencias).
6. Pagos: como administrador, activa el plan Pro con la tarjeta de prueba `4242 4242 4242 4242` (requiere Stripe CLI).
7. Tickets, tablero, panel y SLA: aplica la migración 002 y carga los datos de demostración; después abre las pestañas Tickets, Tablero y Panel como administrador, técnico y empleado, y en el chat pregunta «¿Cómo va el soporte?» como administrador.

## API

Rutas autenticadas con el JWT de Supabase. Los permisos de cada una los valida el backend.

<details>
<summary><b>Chat</b></summary>

| Método | Ruta | Función |
| --- | --- | --- |
| GET | `/chat/conversations` | Lista las conversaciones del usuario. |
| POST | `/chat/conversations` | Crea una conversación. |
| DELETE | `/chat/conversations/:id` | Borra una conversación del usuario. |
| GET | `/chat/conversations/:id/messages` | Consulta los mensajes de una conversación. |
| POST | `/chat/conversations/:id/messages` | Envía un mensaje al asistente. |

</details>

<details>
<summary><b>Tickets, estadísticas, organización y perfil</b></summary>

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

</details>

<details>
<summary><b>Registro y miembros</b></summary>

| Método | Ruta | Función |
| --- | --- | --- |
| POST | `/register` | Crea organización, usuario, membresía `admin` y suscripción Free en una transacción. Exige sesión válida de Supabase. 409 si la cuenta ya tiene organización. |
| GET | `/members` | Lista los miembros de la organización y el límite del plan (solo `admin`). |
| POST | `/members` | Crea la cuenta y agrega un `employee` o `technician`. 403 si se alcanza el límite del plan, 409 si el correo ya existe (solo `admin`). |
| PATCH | `/members/:userId` | Cambia el rol entre `employee` y `technician`. 403 si el miembro es administrador; 409 si es un técnico con tickets activos asignados (solo `admin`). |
| DELETE | `/members/:userId` | Quita a un miembro de la organización; no permite quitar administradores (solo `admin`). |

</details>

<details>
<summary><b>Facturación</b></summary>

| Método | Ruta | Función |
| --- | --- | --- |
| GET | `/billing/status` | Consulta el estado de la suscripción. |
| POST | `/billing/checkout` | Crea una sesión de Checkout (solo administradores). |
| POST | `/stripe/webhook` | Recibe y verifica eventos de Stripe. |

</details>

## Pagos con Stripe

NexDesk incorpora una suscripción Pro de **$199 MXN mensuales** mediante Stripe Checkout en modo de prueba. El pago se prueba con tarjetas de prueba, como `4242 4242 4242 4242`; no se procesan cobros reales ni se usan datos reales de tarjetas.

```mermaid
sequenceDiagram
    actor A as Administrador
    participant F as Frontend
    participant B as Backend
    participant S as Stripe
    A->>F: Activar plan Pro
    F->>B: POST /billing/checkout
    B->>S: crea la sesión de Checkout (metadatos: organización y usuario)
    B-->>F: URL de pago
    F->>S: pago con tarjeta en la página alojada por Stripe
    S->>B: POST /stripe/webhook (evento firmado)
    B->>B: verifica la firma y sincroniza subscriptions y payments
    F->>B: GET /billing/status
    B-->>F: plan Pro activo
```

Los datos de la tarjeta nunca pasan por NexDesk. Antes de crear la sesión, el backend valida el rol `admin`, responde 409 si la organización ya tiene Pro activo y comprueba que el precio sea de 199 MXN mensuales. Para probar webhooks en local:

```bash
stripe listen --forward-to localhost:3000/stripe/webhook
```

En local, `STRIPE_WEBHOOK_SECRET` lleva el secreto que imprime Stripe CLI; en Render, el del destino de webhook configurado en el Dashboard de Stripe. Son valores distintos.

**Eventos que procesa el webhook** (los siete que se configuran en el destino de Stripe):

| Evento | Efecto |
| --- | --- |
| `checkout.session.completed`, `checkout.session.async_payment_succeeded` | Sincronizan la suscripción de la organización. |
| `customer.subscription.created`, `.updated`, `.deleted` | Actualizan plan y estado en `subscriptions`. |
| `invoice.paid`, `invoice.payment_failed` | Registran el pago en `payments`; un evento repetido no se duplica (`stripe_event_id` único). |

**Protecciones del modo de prueba.** Son intencionales y no deben quitarse mientras NexDesk opere en modo de prueba:

| Ubicación | Protección |
| --- | --- |
| `backend/src/lib/stripe.ts` | `getStripeClient()` lanza un error si la clave no empieza con `sk_test_`. |
| `POST /billing/checkout` | Responde 503 si la clave no es `sk_test_` o falta `STRIPE_PRO_PRICE_ID`. |
| `POST /stripe/webhook` | Responde 503 si la clave no es `sk_test_` o falta el secreto del webhook, y 400 a cualquier evento con `livemode` verdadero. |

<details>
<summary><b>Evidencia de pruebas de Stripe</b></summary>

| Entorno | Comprobación | Estado | Evidencia |
| --- | --- | --- | --- |
| Local (Stripe CLI) | Checkout completo con tarjeta de prueba, webhooks y sincronización de `subscriptions` y `payments` | Probado manualmente el 30 nov 2026; la salida de la terminal no se conservó | [stripe-tests.md](docs/evidence/stripe-tests.md), secciones 3 y 4 |
| Local (scripts) | Firma ausente o inválida (400), evento de modo real (400), Checkout sin token (401), con empleado y técnico (403) e idempotencia de un evento repetido | Probado | [stripe-idempotency-output.txt](docs/evidence/stripe-idempotency-output.txt) |
| Local (script) | Checkout con Pro activo (409) | Probado | [stripe-409-output.txt](docs/evidence/stripe-409-output.txt) |
| Local (script, reloj de prueba) | Pago fallido (`past_due`) y cancelación de la suscripción | Probado | [stripe-failure-cancel-output.txt](docs/evidence/stripe-failure-cancel-output.txt) |
| Nube (Render) | Entrega del webhook: firma inválida devuelve 400 y un `invoice.paid` sintético de `stripe trigger` devuelve 200 | Verificado; sin archivo de salida | [docs/AVANCE-3.md](docs/AVANCE-3.md), sección 2 |
| Nube (Render + Vercel) | Checkout completo con tarjeta de prueba y webhook real: plan Pro activo, tres eventos con 200 y un pago `succeeded` por 19900 | Verificado el 8 dic 2026 (UTC); transcripción manual de pantalla y SQL | [stripe-cloud-checkout-output.txt](docs/evidence/stripe-cloud-checkout-output.txt) |

Ninguna de estas pruebas involucra pagos reales.

</details>

<details>
<summary><b>Configuración del proveedor real (no habilitada)</b></summary>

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

- Realizar una revisión de seguridad y de configuración, y probar el flujo antes de habilitar cualquier cobro.
- Definir el tratamiento de impuestos y facturación según la normativa aplicable, además de términos del servicio y aviso de privacidad.
- Hacer una primera compra real controlada y reembolsarla desde el Dashboard para confirmar que el flujo completo funciona.

</details>

## Pruebas y evidencias

Las pruebas realizadas y sus resultados documentados están en [`docs/evidence/`](docs/evidence/).

| Directorio | Scripts disponibles |
| --- | --- |
| `backend` | `test:mcp`, `test:mcp:resilience`, `test:chat:integration`, `test:plan-limits` |
| `mcp-server` | `test`, `test:tools`, `typecheck`, `probe` |

`test:mcp` comprueba que el cliente descubra las diez herramientas. `test:plan-limits` verifica los límites del plan contra la base real (uso en el encabezado del script). Los resultados deben interpretarse de acuerdo con el alcance de cada prueba: las pruebas manuales contra servicios externos no representan pruebas automatizadas de esos proveedores.

<details>
<summary><b>Archivos de evidencia</b></summary>

| Archivo | Contenido |
| --- | --- |
| `auth-tests.md` | Pruebas de autenticación y autorización. |
| `tickets-tests.md` | Pruebas de operaciones con tickets. |
| `mongodb-tests.md` | Pruebas de persistencia en MongoDB. |
| `internal-endpoints-tests.md` | Pruebas de endpoints internos. |
| `internal-conversations-tests.md` | Pruebas de endpoints internos de conversaciones. |
| `mcp-server-probe.md` | Sondeo del servidor MCP. |
| `mcp-tools-tests.md` | Pruebas de herramientas MCP. |
| `mcp-client-tests.md` | Pruebas del cliente MCP. |
| `mcp-resilience-expiry-output.txt` | Renovación del token MCP en sesión abierta (`--expiry`). |
| `mcp-resilience-expiry-intento1-fallido.txt` | Corrida previa fallida tras inactividad de Render (ver AVANCE-3). |
| `stripe-tests.md` | Pruebas manuales de Stripe en modo de prueba. |
| `stripe-negative-output.txt` | Salida del script de rechazos de Stripe. |
| `stripe-idempotency-output.txt` | Evento repetido (idempotencia) de Stripe. |
| `stripe-409-output.txt` | Checkout con Pro activo (409). |
| `stripe-failure-cancel-output.txt` | Pago fallido y cancelación. |
| `stripe-cloud-checkout-output.txt` | Checkout completo en la nube (transcripción manual). |
| `chat-integration-tests.md` | Pruebas de integración del chat. |

</details>

## Limitaciones

- Desplegado con planes gratuitos de Vercel y Render y Stripe en modo de prueba; no se procesan cobros reales. El modo real está bloqueado por diseño (ver [Pagos con Stripe](#pagos-con-stripe)).
- Render Free se duerme tras unos 15 minutos sin tráfico; la primera petición puede tardar cerca de un minuto.
- No se soportan usuarios con múltiples organizaciones.
- No hay invitaciones por correo: el administrador crea la cuenta del miembro con una contraseña inicial.
- Los objetivos de SLA son fijos (4, 8, 24 y 72 h según la prioridad), iguales para todas las organizaciones, y no se pausan cuando un ticket está en espera. Los tickets resueltos antes de aplicar la migración 002 no tienen fecha de resolución y se muestran como «Sin dato».
- La lista y el tablero cargan como máximo los 100 tickets más recientes. Arrastrar tarjetas no funciona en pantallas táctiles; cada tarjeta ofrece un selector para cambiar el estado.
- El límite de peticiones vive en la memoria del proceso y asume una sola instancia del backend.
- Las funciones posteriores al Avance 3 (cambio de estado y asignación, historial, SLA, panel, tablero, perfil, administración de la organización y las cuatro herramientas MCP nuevas) no tienen pruebas automatizadas ni evidencia archivada en `docs/evidence/`.
- La integración de Gemini se probó manualmente, no con una batería automatizada.
- Stripe: en la nube se verificaron la entrega del webhook y un checkout completo con tarjeta de prueba. El pago fallido, la cancelación y el 409 solo se probaron en local.
- Pendiente de verificar en la nube: el técnico asignado que comenta su ticket, `add_ticket_comment` desde el chat desplegado y el login como técnico.

## Estructura del repositorio

```
NexDesk/
├── backend/
│   ├── database/        esquema y migraciones SQL
│   ├── scripts/         pruebas, semilla de datos y utilidades
│   └── src/
│       ├── ai/          integración con Gemini y bucle del chat
│       ├── config/      validación de variables de entorno
│       ├── database/    conexiones a PostgreSQL y MongoDB
│       ├── internal/    autenticación interna con el servidor MCP
│       ├── lib/         cliente de Stripe
│       ├── mcp/         cliente MCP
│       ├── middleware/  autenticación, roles y límite de peticiones
│       ├── routes/      rutas de la API
│       ├── services/    lógica de tickets, SLA, estadísticas y planes
│       └── types/
├── frontend/
│   └── src/
│       ├── components/  chat, tickets, tablero, panel, miembros y perfil
│       └── lib/         cliente de la API y de Supabase
├── mcp-server/
│   ├── scripts/
│   └── src/             servidor MCP y sus diez herramientas
├── docs/
│   ├── assets/
│   ├── evidence/
│   ├── AVANCE-1.md
│   ├── AVANCE-2.md
│   ├── AVANCE-3.md
│   └── MCP-TOOLS.md
├── scripts/             arranque conjunto de los tres servicios
├── .env.example
└── README.md
```

## Documentación académica

- [Avance 1: propuesta y diseño](docs/AVANCE-1.md)
- [Avance 2: implementación y evidencias](docs/AVANCE-2.md)
- [Avance 3: despliegue y verificación](docs/AVANCE-3.md)
- [Herramientas MCP](docs/MCP-TOOLS.md)
- [Evidencias de pruebas](docs/evidence/)
- [Restaurar el proyecto desde cero](docs/RESTAURAR.md)

Los documentos de avance describen el estado del proyecto en la fecha de cada entrega (por ejemplo, el Avance 3 documenta seis herramientas MCP); el estado actual está en este README y en [docs/MCP-TOOLS.md](docs/MCP-TOOLS.md).

<div align="center">

**Programación Lógica y Funcional, Unidad 4** · Tecnológico Nacional de México, Campus Nuevo León

Equipo 04 · Grupo 8AA · Integrante: Arnoldo

<sub>Este README describe el estado actual del proyecto: una aplicación desplegada en producción, en Vercel y Render, con Stripe en modo de prueba. No afirma que NexDesk procese cobros reales.</sub>

</div>
