# Evidencia: pruebas de Stripe (modo de prueba)

**Fecha de las pruebas:** 30 de noviembre de 2026
**Alcance:** prueba manual de un flujo completo de suscripción Pro con Stripe Checkout y webhooks, solo en modo de prueba (`sk_test_`). No hay pagos reales ni pruebas automatizadas.

## 1. Cómo se obtuvo esta evidencia

Los resultados de la sección 4 los reportó el integrante que ejecutó la prueba. **No se conservó la salida de la terminal** (se cerró la sesión de PowerShell), así que este documento no incluye registros copiados. La sección 3 describe el procedimiento para repetirla y, si se repite, guardar la salida real en este archivo.

## 2. Qué implementa el backend

| Pieza | Archivo | Comportamiento |
|---|---|---|
| Estado del plan | `backend/src/routes/billing.ts` (`GET /billing/status`) | Devuelve `plan`, `status`, `active` (verdadero si es `pro` y `active`) y `currentPeriodEnd`; sin suscripción devuelve `free` e `inactive`. |
| Checkout | `backend/src/routes/billing.ts` (`POST /billing/checkout`) | Solo `admin`. Exige clave `sk_test_`. Rechaza con 409 si ya hay Pro activo. Verifica que el precio sea de 199 MXN mensuales antes de crear la sesión. Guarda `organizationId` y `userId` en los metadatos. |
| Webhook | `backend/src/routes/stripeWebhook.ts` (`POST /stripe/webhook`) | Usa el cuerpo original (`express.raw`) para verificar la firma con `STRIPE_WEBHOOK_SECRET`. Rechaza con 400 una firma inválida y los eventos que no sean de modo de prueba. |
| Sincronización | misma ruta | `checkout.session.completed`, `customer.subscription.created/updated/deleted` actualizan `subscriptions` (un `INSERT ... ON CONFLICT (organization_id) DO UPDATE`). `invoice.paid` e `invoice.payment_failed` registran el pago en `payments`. |
| Idempotencia | misma ruta | `payments.stripe_event_id` es único y el registro usa `ON CONFLICT (stripe_event_id) DO NOTHING`, de modo que un mismo evento no se registra dos veces. |

Nota: la tabla `payments` guarda el monto en centavos y el estado, pero no la moneda. La moneda MXN la garantiza la validación del precio en `/billing/checkout`.

## 3. Procedimiento para reproducir

Requisitos: backend y frontend en ejecución (`npm run dev` desde la raíz), `STRIPE_SECRET_KEY` de prueba, `STRIPE_PRO_PRICE_ID` de un precio de 199 MXN mensuales y Stripe CLI.

1. En una terminal, reenviar los webhooks al backend:

```bash
stripe listen --forward-to localhost:3000/stripe/webhook
```

2. Copiar el secreto `whsec_...` que muestra Stripe CLI en `STRIPE_WEBHOOK_SECRET` de `backend/.env` y reiniciar el backend.
3. Iniciar sesión en el frontend como administrador (`admin@test.com`, organización Demo Corp) y usar el botón para activar el plan Pro.
4. Pagar en la página de Stripe con la tarjeta de prueba `4242 4242 4242 4242`, cualquier fecha futura y cualquier CVC.
5. Observar en la terminal de Stripe CLI los eventos recibidos y el código HTTP de cada uno.
6. Consultar en Supabase las tablas `subscriptions` y `payments` para la organización.
7. Volver al frontend y comprobar el estado del plan.

Nota: `stripe trigger` no sirve para esta prueba, porque sus eventos no llevan `organizationId` en los metadatos y el backend no puede asociarlos a una organización.

## 4. Resultados reportados

| Comprobación | Resultado reportado |
|---|---|
| Eventos recibidos por el webhook | `checkout.session.completed`, `customer.subscription.created` e `invoice.paid` |
| Respuesta del backend a esos eventos | HTTP 200 en los tres |
| Tabla `subscriptions` (Demo Corp) | `plan = pro`, `status = active` |
| Tabla `payments` | Un pago de 19900 (centavos, es decir 199 MXN) con estado `succeeded` |
| Frontend | Aparece el mensaje «Plan Pro activo» |

Conclusión: el flujo Checkout, webhook y sincronización con PostgreSQL funcionó en modo de prueba con un pago de la tarjeta de prueba.

## 5. Lo que NO está probado

Estos comportamientos están en el código, pero no cuentan con evidencia de pruebas todavía:

- Rechazo de una firma de webhook inválida (400). *Probado con script el 2 dic 2026: ver la sección 6.*
- Idempotencia con un evento repetido. *Probado con script (4 dic 2026): ver la sección 7.*
- `invoice.payment_failed` y el estado `past_due`. *Probado (5 dic 2026): ver la sección 8.*
- Cancelación de la suscripción (`customer.subscription.deleted`). *Probado (5 dic 2026): ver la sección 8.*
- Rechazo de `/billing/checkout` a usuarios que no son administradores y respuesta 409 cuando ya hay Pro activo. *Sin token se rechaza con 401 (probado con script el 2 dic 2026, sección 6); el 403 para empleado y técnico y el 409 siguen sin probar.* *Actualización: el 403 se probó el 4 dic (sección 7) y el 409 el 5 dic (sección 8).*
- Rechazo de eventos de modo real (`livemode`). *Probado con script el 2 dic 2026: ver la sección 6.*
- Pruebas automatizadas de extremo a extremo y pagos reales.

Además, los límites de los planes todavía no se aplican en el backend: tener `plan = pro` no cambia hoy ninguna cuota.

## 6. Pruebas de rechazo con script (2 de diciembre de 2026)

Evidencia **posterior** a las pruebas manuales de la sección 4, que no se modifican. Script: `backend/scripts/test-stripe-webhook.ts`. Salida guardada de la corrida: [stripe-negative-output.txt](stripe-negative-output.txt) (2026-12-03T02:28Z, es decir, 2 de diciembre a las 20:28, hora de México).

Con el backend en marcha (con `STRIPE_WEBHOOK_SECRET` y una clave `sk_test_` en `backend/.env`), desde `backend/`:

```bash
TEST_PASSWORD='contraseña de los usuarios de prueba' npx tsx scripts/test-stripe-webhook.ts [evt_de_un_invoice.paid]
```

Las comprobaciones que se ejecutaron no escriben en la base de datos ni modifican la suscripción. Los eventos son sintéticos y se firman localmente con el secreto del webhook.

| Comprobación | Resultado |
|---|---|
| Sin cabecera de firma | HTTP 400: «Falta la firma o el cuerpo original.» |
| Firma inválida | HTTP 400: «Firma de Stripe inválida.» |
| Evento de modo real con firma válida | HTTP 400: «Este endpoint solo acepta eventos de prueba.» |
| Control: evento de prueba con firma válida | HTTP 200 (el rechazo anterior se debe a la firma, no a un endpoint roto) |
| `POST /billing/checkout` sin token | HTTP 401 |

**Omitidas en esa corrida (no cuentan como probadas):**

- `POST /billing/checkout` con `empleado@test.com` y `tecnico@test.com` (se espera 403): el script las omite si no recibe la contraseña de los usuarios de prueba.
- Idempotencia con un evento repetido: el script la omite si no recibe como argumento el id de un `invoice.paid` real.

Siguen sin probar el pago fallido (`invoice.payment_failed`), la cancelación de la suscripción y la respuesta 409 cuando ya hay Pro activo.

## 7. Corrida completa del script (4 de diciembre de 2026, hora de México)

Salida guardada: [stripe-idempotency-output.txt](stripe-idempotency-output.txt). Sin pruebas omitidas. Esta sección actualiza los pendientes de las secciones 5 y 6.

| Comprobación | Resultado |
|---|---|
| `POST /billing/checkout` con empleado y con técnico | HTTP 403 en ambos |
| El mismo evento `invoice.paid` firmado y enviado dos veces | HTTP 200 y 200; un solo registro en `payments` |
| Firma ausente o inválida y evento de modo real | HTTP 400 |
| `POST /billing/checkout` sin token | HTTP 401 |

Siguen sin probar: pago fallido, cancelación de la suscripción y la respuesta 409 con Pro activo. *Actualizado: probados el 5 dic 2026, ver la sección 8.*

## 8. Pruebas de checkout con Pro activo, pago fallido y cancelación (5 de diciembre de 2026, UTC)

Evidencia **posterior** a las secciones anteriores, que no se modifican. Las fechas son las que registran los archivos de salida (UTC). Según [docs/AVANCE-3.md](../AVANCE-3.md), sección 2, estas pruebas se ejecutaron en local con Stripe CLI; los archivos de salida no registran el entorno.

| Comprobación | Resultado | Salida |
|---|---|---|
| `POST /billing/checkout` con una organización que ya tiene Pro activo | HTTP 409: «Esta organización ya tiene Pro activo.» | [stripe-409-output.txt](stripe-409-output.txt) |
| Alta de la suscripción de prueba de «Otra Corp» | Queda `pro` / `active` | [stripe-failure-cancel-output.txt](stripe-failure-cancel-output.txt) |
| Reloj de prueba adelantado 32 días para forzar la renovación | Reloj en estado `ready` | idem |
| Pago fallido | Se crea un pago `failed` (antes 0, después 1) y la organización queda `free` / `past_due` | idem |
| Cancelación de la suscripción | La organización queda `free` / `canceled` | idem |
| Aislamiento entre organizaciones | «Demo Corp» no cambió: sigue `pro` / `active` | idem |

## 9. Estado actual

| Comportamiento | Estado | Dónde |
|---|---|---|
| Checkout completo, webhooks y sincronización (local, modo de prueba) | Probado manualmente el 30 nov; salida no conservada | Secciones 3 y 4 |
| Firma ausente o inválida, evento de modo real, 401 sin token | Probado | Secciones 6 y 7 |
| 403 para empleado y técnico; idempotencia de un evento repetido | Probado | Sección 7 |
| 409 con Pro activo; pago fallido (`past_due`); cancelación | Probado | Sección 8 |
| Entrega del webhook en la nube (400 con firma inválida, 200 con evento sintético) | Verificado; sin archivo de salida | [AVANCE-3.md](../AVANCE-3.md), sección 2 |
| Checkout completo con webhook real en la nube | Verificado el 8 dic 2026 (UTC); transcripción manual de pantalla y SQL | Sección 10 |
| Pagos reales y modo real de Stripe | No probado ni habilitado: el código lo rechaza por diseño | README, sección 9 |

## 10. Checkout completo en la nube (8 de diciembre de 2026, UTC)

Prueba manual en el despliegue (Vercel y Render) con el entorno de prueba de Stripe, usando una organización creada solo para esto («Prueba Pagos») para no tocar Demo Corp. Evidencia: [stripe-cloud-checkout-output.txt](stripe-cloud-checkout-output.txt), que es una **transcripción manual** de la pantalla de NexDesk, del Dashboard de Stripe y del editor SQL, no la salida de un script.

| Comprobación | Resultado |
|---|---|
| Estado inicial de «Prueba Pagos» | `free` / `active`, sin customer ni suscripción |
| Pago con la tarjeta de prueba `4242 4242 4242 4242` | NexDesk muestra «Plan Pro activo» |
| Entrega del webhook a Render | `checkout.session.completed`, `customer.subscription.created` e `invoice.paid`, los tres con 200 OK a las 05:07:10 UTC |
| Estado final de «Prueba Pagos» | `pro` / `active`, con customer y suscripción |
| Tabla `payments` | Un pago `succeeded` por 19900 |
| Aislamiento | Demo Corp sin cambios: `pro` / `active` |
