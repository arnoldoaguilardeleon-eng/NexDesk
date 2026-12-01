import express, { Router } from "express";
import type Stripe from "stripe";
import { env } from "../config/env.js";
import { pool } from "../database/pg.js";
import { getStripeClient } from "../lib/stripe.js";

const router = Router();

function getId(value: unknown): string | null {
  if (typeof value === "string") return value;

  if (typeof value === "object" && value !== null && "id" in value) {
    const id = (value as { id?: unknown }).id;
    return typeof id === "string" ? id : null;
  }

  return null;
}

function mapStatus(
  status: string,
): "active" | "inactive" | "past_due" | "canceled" {
  if (status === "active" || status === "trialing") return "active";
  if (status === "past_due" || status === "unpaid") return "past_due";
  if (status === "canceled") return "canceled";
  return "inactive";
}

async function syncSubscription(
  subscription: Stripe.Subscription,
  knownOrganizationId?: string,
): Promise<string | null> {
  const customerId = getId(subscription.customer);

  let organizationId =
    knownOrganizationId ||
    subscription.metadata?.organizationId ||
    null;

  if (!organizationId) {
    const { rows } = await pool.query(
      `SELECT organization_id
       FROM subscriptions
       WHERE stripe_subscription_id = $1
          OR ($2::text IS NOT NULL AND stripe_customer_id = $2)
       LIMIT 1`,
      [subscription.id, customerId],
    );

    organizationId = rows[0]?.organization_id ?? null;
  }

  if (!organizationId) {
    console.error(
      "No se pudo asociar la suscripción:",
      subscription.id,
    );
    return null;
  }

  const item = subscription.items.data[0];
  const status = mapStatus(subscription.status);
  const plan = status === "active" ? "pro" : "free";

  const periodStart = item?.current_period_start
    ? new Date(item.current_period_start * 1000)
    : null;

  const periodEnd = item?.current_period_end
    ? new Date(item.current_period_end * 1000)
    : null;

  await pool.query(
    `INSERT INTO subscriptions (
       organization_id,
       plan,
       status,
       stripe_customer_id,
       stripe_subscription_id,
       current_period_start,
       current_period_end
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (organization_id)
     DO UPDATE SET
       plan = EXCLUDED.plan,
       status = EXCLUDED.status,
       stripe_customer_id = EXCLUDED.stripe_customer_id,
       stripe_subscription_id = EXCLUDED.stripe_subscription_id,
       current_period_start = EXCLUDED.current_period_start,
       current_period_end = EXCLUDED.current_period_end,
       updated_at = now()`,
    [
      organizationId,
      plan,
      status,
      customerId,
      subscription.id,
      periodStart,
      periodEnd,
    ],
  );

  console.log(
    `Suscripción sincronizada: ${organizationId}, ${plan}, ${status}`,
  );

  return organizationId;
}

type InvoiceEventObject = {
  amount_paid?: number | null;
  amount_due?: number | null;
  subscription?: unknown;
  parent?: {
    subscription_details?: {
      subscription?: unknown;
    } | null;
  } | null;
};

async function recordInvoicePayment(event: Stripe.Event) {
  const invoice = event.data.object as unknown as InvoiceEventObject;

  const subscriptionId =
    getId(invoice.parent?.subscription_details?.subscription) ??
    getId(invoice.subscription);

  if (!subscriptionId) {
    console.warn("Factura sin referencia a suscripción:", event.id);
    return;
  }

  const stripe = getStripeClient();
  const subscription =
    await stripe.subscriptions.retrieve(subscriptionId);

  const organizationId = await syncSubscription(subscription);
  if (!organizationId) return;

  const succeeded = event.type === "invoice.paid";

  const amount = Math.max(
    0,
    Math.round(
      succeeded
        ? invoice.amount_paid ?? 0
        : invoice.amount_due ?? 0,
    ),
  );

  await pool.query(
    `INSERT INTO payments (
       organization_id,
       stripe_event_id,
       amount,
       status
     )
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (stripe_event_id) DO NOTHING`,
    [
      organizationId,
      event.id,
      amount,
      succeeded ? "succeeded" : "failed",
    ],
  );

  console.log(
    `Pago ${succeeded ? "registrado" : "fallido"}: ${event.id}`,
  );
}

async function processStripeEvent(event: Stripe.Event) {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session =
        event.data.object as Stripe.Checkout.Session;

      if (session.mode !== "subscription") return;

      const subscriptionId = getId(session.subscription);
      const organizationId = session.metadata?.organizationId;

      if (!subscriptionId || !organizationId) {
        console.error("Checkout sin organización o suscripción.");
        return;
      }

      const stripe = getStripeClient();
      const subscription =
        await stripe.subscriptions.retrieve(subscriptionId);

      await syncSubscription(subscription, organizationId);
      break;
    }

    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const subscription =
        event.data.object as Stripe.Subscription;

      await syncSubscription(subscription);
      break;
    }

    case "invoice.paid":
    case "invoice.payment_failed": {
      await recordInvoicePayment(event);
      break;
    }

    default:
      break;
  }
}

router.post(
  "/",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    if (
      !env.STRIPE_SECRET_KEY?.startsWith("sk_test_") ||
      !env.STRIPE_WEBHOOK_SECRET
    ) {
      return res.status(503).json({
        error: "Webhook de Stripe no configurado en pruebas.",
      });
    }

    const signature = req.headers["stripe-signature"];

    if (
      typeof signature !== "string" ||
      !Buffer.isBuffer(req.body)
    ) {
      return res.status(400).json({
        error: "Falta la firma o el cuerpo original.",
      });
    }

    let event: Stripe.Event;

    try {
      event = getStripeClient().webhooks.constructEvent(
        req.body,
        signature,
        env.STRIPE_WEBHOOK_SECRET,
      );
    } catch (error) {
      console.error("Firma de webhook inválida:", error);
      return res.status(400).json({
        error: "Firma de Stripe inválida.",
      });
    }

    if (event.livemode) {
      return res.status(400).json({
        error: "Este endpoint solo acepta eventos de prueba.",
      });
    }

    try {
      await processStripeEvent(event);
      return res.json({ received: true });
    } catch (error) {
      console.error("Error procesando webhook:", error);
      return res.status(500).json({
        error: "No se pudo procesar el evento de Stripe.",
      });
    }
  },
);

export default router;
