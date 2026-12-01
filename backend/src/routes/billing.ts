import { Router } from "express";
import { env } from "../config/env.js";
import { pool } from "../database/pg.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { getStripeClient } from "../lib/stripe.js";

const router = Router();

router.use(requireAuth);

router.get("/status", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT plan, status, current_period_end
       FROM subscriptions
       WHERE organization_id = $1
       LIMIT 1`,
      [req.auth!.organizationId],
    );

    const subscription = rows[0];

    res.json({
      plan: subscription?.plan ?? "free",
      status: subscription?.status ?? "inactive",
      active: subscription?.plan === "pro" &&
        subscription?.status === "active",
      currentPeriodEnd: subscription?.current_period_end ?? null,
    });
  } catch (error) {
    console.error("Error consultando suscripción:", error);
    res.status(500).json({
      error: "No se pudo consultar el plan.",
    });
  }
});

router.post("/checkout", requireRole("admin"), async (req, res) => {
  try {
    if (
      !env.STRIPE_SECRET_KEY?.startsWith("sk_test_") ||
      !env.STRIPE_PRO_PRICE_ID
    ) {
      return res.status(503).json({
        error: "Stripe no está configurado en modo de prueba.",
      });
    }

    const stripe = getStripeClient();
    const auth = req.auth!;

    const { rows } = await pool.query(
      `SELECT plan, status, stripe_customer_id
       FROM subscriptions
       WHERE organization_id = $1
       LIMIT 1`,
      [auth.organizationId],
    );

    const current = rows[0];

    if (current?.plan === "pro" && current.status === "active") {
      return res.status(409).json({
        error: "Esta organización ya tiene Pro activo.",
      });
    }

    const price = await stripe.prices.retrieve(
      env.STRIPE_PRO_PRICE_ID,
    );

    if (
      !price.active ||
      price.unit_amount !== 19900 ||
      price.currency !== "mxn" ||
      price.recurring?.interval !== "month" ||
      price.recurring?.interval_count !== 1
    ) {
      return res.status(400).json({
        error: "El precio debe ser de $199 MXN mensuales.",
      });
    }

    const frontend = env.FRONTEND_ORIGIN.replace(/\/+$/, "");

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",

      line_items: [
        {
          price: env.STRIPE_PRO_PRICE_ID,
          quantity: 1,
        },
      ],

      success_url:
        `${frontend}/?billing=success&session_id={CHECKOUT_SESSION_ID}`,

      cancel_url: `${frontend}/?billing=cancelled`,

      client_reference_id: auth.organizationId,

      ...(current?.stripe_customer_id
        ? { customer: current.stripe_customer_id }
        : { customer_email: auth.email }),

      metadata: {
        organizationId: auth.organizationId,
        userId: auth.userId,
      },

      subscription_data: {
        metadata: {
          organizationId: auth.organizationId,
          userId: auth.userId,
        },
      },
    });

    if (!session.url) {
      return res.status(502).json({
        error: "Stripe no devolvió una URL de Checkout.",
      });
    }

    res.json({ url: session.url });
  } catch (error) {
    console.error("Error creando Checkout:", error);
    res.status(502).json({
      error: "No se pudo iniciar el pago de prueba.",
    });
  }
});

export default router;
