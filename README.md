# NexDesk

**IT Service Management Platform** — plataforma de mesa de ayuda con tickets y asistente de inteligencia artificial.

NexDesk centraliza las solicitudes de soporte de una organización mediante una aplicación web. Integra un chatbot con Google Gemini y Model Context Protocol (MCP), que permite consultar y ejecutar operaciones autorizadas sobre la información de la organización.

## Enlaces (staging)

| Componente | URL |
| --- | --- |
| Frontend | https://nex-desk-wmce.vercel.app |
| Backend (estado) | https://nexdesk-backend-facr.onrender.com/health |
| Servidor MCP (estado) | https://nexdesk-mcp.onrender.com/health |
| Repositorio | https://github.com/arnoldoaguilardeleon-eng/NexDesk |

Entorno de staging con Stripe en modo de prueba. Render Free se duerme tras unos 15 minutos sin tráfico: abre los dos `/health` unos minutos antes de revisar. Cuentas de prueba: `admin@test.com`, `tecnico@test.com` y `empleado@test.com` (la contraseña se entrega por correo). Detalles y guion de demostración en [docs/AVANCE-3.md](docs/AVANCE-3.md).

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
- Frontend inicial en React con inicio de sesión y chat.

### Herramientas MCP

Actualmente se encuentran implementadas seis herramientas:

| Herramienta                | Descripción                                                   |
| -------------------------- | ------------------------------------------------------------- |
| `get_my_account`           | Consulta la información de la cuenta del usuario autenticado. |
| `create_ticket`            | Permite crear un ticket de soporte.                           |
| `list_tickets`             | Consulta tickets de acuerdo con los permisos del usuario.     |
| `get_conversation_history` | Recupera el historial de conversaciones.                      |
| `get_ticket_details`       | Detalle de un ticket con sus comentarios, según los permisos del usuario. |
| `add_ticket_comment`       | Agrega un comentario a un ticket visible para el usuario.                 |

La documentación de estas herramientas está disponible en [docs/MCP-TOOLS.md](docs/MCP-TOOLS.md).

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

## 4. Estructura del repositorio

```
NexDesk/
├── backend/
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
| `DATABASE_URL`            | Cadena de conexión PostgreSQL.                                           |
| `MONGODB_URI`             | Cadena de conexión de MongoDB Atlas.                                     |
| `MONGODB_DB`              | Nombre de la base MongoDB (opcional). Por defecto, `nexdesk`.            |
| `MCP_INTERNAL_JWT_SECRET` | Secreto para autenticar comunicaciones internas (mínimo 32 caracteres).  |
| `MCP_SERVER_URL`          | Dirección del servidor MCP.                                              |
| `AI_PROVIDER`             | Proveedor de IA. Por defecto, `gemini`.                                  |
| `AI_API_KEY`              | API key de Google Gemini.                                                |
| `AI_MODEL`                | Modelo de Gemini (opcional). Por defecto, `gemini-3.5-flash-lite`.       |
| `STRIPE_SECRET_KEY`       | Clave secreta de Stripe en modo de prueba.                               |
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

### Guía rápida de revisión

Quien revise el proyecto necesita sus propias claves de Supabase, MongoDB Atlas, Gemini y Stripe: el repositorio no incluye credenciales ni contraseñas.

1. Completa los archivos `.env` (sección 6) y ejecuta `npm run dev` desde la raíz. `GET /health` debe responder `{"ok":true,"db":"up","mongo":"up"}`.
2. Crea el esquema y los tres usuarios de prueba (`admin@test.com`, `tecnico@test.com` y `empleado@test.com`, con la contraseña que definas en Supabase Auth) siguiendo el paso 2 de la sección 4 de [docs/AVANCE-2.md](docs/AVANCE-2.md).
3. Abre `http://localhost:5173` e inicia sesión con cada usuario.
4. En el chat prueba «¿Quién soy y cuál es mi rol?» (usa `get_my_account`) y «Muéstrame mis tickets» (usa `list_tickets`). Como empleado, pedir crear un ticket usa `create_ticket` y crea un ticket real; a administradores y técnicos esa herramienta no se les ofrece.
5. Pruebas automatizadas, desde `backend/`: `npm run test:chat:integration` y `npx tsx scripts/test-chat-loop.ts`. Las demás pruebas y sus salidas están en la tabla de la sección 10.
6. Pagos: inicia sesión como administrador y activa el plan Pro con la tarjeta de prueba `4242 4242 4242 4242` (requiere Stripe CLI, sección 9).

## 8. API del chat

Rutas autenticadas del chatbot:

| Método | Ruta                               | Función                                    |
| ------ | ---------------------------------- | ------------------------------------------ |
| GET    | `/chat/conversations`              | Lista las conversaciones del usuario.      |
| POST   | `/chat/conversations`              | Crea una conversación.                     |
| GET    | `/chat/conversations/:id/messages` | Consulta los mensajes de una conversación. |
| POST   | `/chat/conversations/:id/messages` | Envía un mensaje al asistente.             |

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

**Nota:** esta integración corresponde exclusivamente al entorno de pruebas de Stripe. No representa cobros reales ni un despliegue productivo.

Las pruebas manuales se documentan en [docs/evidence/stripe-tests.md](docs/evidence/stripe-tests.md); no incluyen pagos reales. El flujo de pago se probó a mano. Los rechazos de firma ausente o inválida, de eventos de modo real y de Checkout sin sesión se verifican con `backend/scripts/test-stripe-webhook.ts` (salida en [docs/evidence/stripe-negative-output.txt](docs/evidence/stripe-negative-output.txt)).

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
| `stripe-tests.md`                 | Pruebas manuales de Stripe en modo de prueba.    |
| `stripe-negative-output.txt`      | Salida del script de rechazos de Stripe.         |
| `stripe-idempotency-output.txt`   | Evento repetido (idempotencia) de Stripe.        |
| `stripe-409-output.txt`           | Checkout con Pro activo (409).                   |
| `stripe-failure-cancel-output.txt`| Pago fallido y cancelación.                      |
| `chat-integration-tests.md`       | Pruebas de integración del chat.                 |

Scripts de prueba disponibles:

| Directorio   | Scripts                                                    |
| ------------ | ---------------------------------------------------------- |
| `backend`    | `test:mcp`, `test:mcp:resilience`, `test:chat:integration` |
| `mcp-server` | `test`, `test:tools`, `typecheck`, `probe`                 |

Los resultados deben interpretarse de acuerdo con el alcance de cada prueba. Las pruebas manuales contra servicios externos no representan pruebas automatizadas de esos proveedores.

## 11. Planes de suscripción

| Plan | Precio       | Descripción                                   |
| ---- | ------------ | --------------------------------------------- |
| Free | $0 MXN       | Plan base de la plataforma.                   |
| Pro  | $199 MXN/mes | Suscripción de pago mediante Stripe Checkout. |

La integración de Stripe permite crear y sincronizar suscripciones. Los límites de uso y las cuotas de los planes todavía no están completamente aplicados en el backend.

## 12. Limitaciones actuales

- Hay un despliegue de staging (Vercel y Render, plan gratuito, Stripe en modo de prueba); no existe despliegue productivo con cobros reales. Detalles en [docs/AVANCE-3.md](docs/AVANCE-3.md).
- Render Free se duerme tras unos 15 minutos sin tráfico; la primera petición puede tardar cerca de un minuto.
- Los límites de consumo de los planes Free y Pro no están completamente implementados.
- No se soportan usuarios con múltiples organizaciones.
- La integración de Gemini se probó manualmente, no con una batería automatizada.
- Stripe: en la nube solo se verificó la entrega del webhook (400 con firma inválida y 200 con un evento sintético); el cambio de plan de una organización se probó en local.
- Pendiente de verificar en la nube: el técnico asignado que comenta su ticket, `add_ticket_comment` desde el chat desplegado, el login como técnico y un checkout completo con webhook real.

## 13. Documentación académica

- [Avance 1 — Propuesta y diseño](docs/AVANCE-1.md)
- [Avance 2 — Implementación y evidencias](docs/AVANCE-2.md)
- [Avance 3 — Despliegue y verificación](docs/AVANCE-3.md)
- [Herramientas MCP](docs/MCP-TOOLS.md)
- Evidencias de pruebas en [docs/evidence/](docs/evidence/).

**Materia:** Programación Lógica y Funcional, Unidad 4.  
**Institución:** Tecnológico Nacional de México, Campus Nuevo León.  
**Equipo:** 04.  
**Grupo:** 8AA.

**Importante:** este README describe el estado actual del proyecto: un despliegue de staging con Stripe en modo de prueba. No afirma que NexDesk esté en producción con cobros reales ni que los límites de suscripción estén completamente implementados.
