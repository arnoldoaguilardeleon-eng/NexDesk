import Stripe from "stripe";
import { env } from "../config/env.js";

let stripe: Stripe | null = null;

export function getStripeClient(): Stripe {
  if (!env.STRIPE_SECRET_KEY?.startsWith("sk_test_")) {
    throw new Error("Stripe debe usar una clave secreta de prueba.");
  }

  if (!stripe) {
    stripe = new Stripe(env.STRIPE_SECRET_KEY, {
      maxNetworkRetries: 2,
    });
  }

  return stripe;
}
