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

- Rechazo de una firma de webhook inválida (400).
- Idempotencia con un evento repetido.
- `invoice.payment_failed` y el estado `past_due`.
- Cancelación de la suscripción (`customer.subscription.deleted`).
- Rechazo de `/billing/checkout` a usuarios que no son administradores y respuesta 409 cuando ya hay Pro activo.
- Rechazo de eventos de modo real (`livemode`).
- Pruebas automatizadas de extremo a extremo y pagos reales.

Además, los límites de los planes todavía no se aplican en el backend: tener `plan = pro` no cambia hoy ninguna cuota.
