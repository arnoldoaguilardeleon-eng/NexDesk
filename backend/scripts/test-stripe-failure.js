require("dotenv").config({ quiet: true });
const Stripe = require("stripe");
const { Pool } = require("pg");
const ORG = "26b1d842-7217-4caf-b478-ec4d9cea71ce"; // Otra Corp
const DEMO = "7e923dea-a92a-49f3-85c3-d4e762c93dd6";
const key = process.env.STRIPE_SECRET_KEY || "";
if (!key.startsWith("sk_test_")) { console.log("ABORTADO: se requiere clave sk_test_"); process.exit(1); }
const stripe = new (Stripe.default || Stripe)(key);
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
let failures = 0;
const check = (label, ok, detail) => { console.log(`${ok ? "OK    " : "FALLA "} ${label}: ${detail}`); if (!ok) failures++; };
const row = async (org) => (await pool.query("select plan, status, stripe_subscription_id from subscriptions where organization_id = $1", [org])).rows[0];
const failed = async () => (await pool.query("select count(*)::int as n from payments where organization_id = $1 and status = 'failed'", [ORG])).rows[0].n;
async function waitFor(fn) {
  for (let i = 0; i < 60; i++) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 2000)); }
  return false;
}
(async () => {
  console.log("Fecha:", new Date().toISOString());
  const current = await row(ORG);
  if (current && current.status !== "canceled") throw new Error("Otra Corp ya tiene una suscripción sin cancelar; no se crea otra");
  const demoBefore = JSON.stringify(await row(DEMO));
  const failedBefore = await failed();
  const now = Math.floor(Date.now() / 1000);
  const clock = await stripe.testHelpers.testClocks.create({ frozen_time: now });
  const customer = await stripe.customers.create({ email: "prueba-fallo@example.com", test_clock: clock.id, metadata: { organizationId: ORG } });
  const good = await stripe.paymentMethods.attach("pm_card_visa", { customer: customer.id });
  const sub = await stripe.subscriptions.create({
    customer: customer.id, items: [{ price: process.env.STRIPE_PRO_PRICE_ID }],
    default_payment_method: good.id, metadata: { organizationId: ORG },
  });
  console.log("Suscripción de prueba:", sub.id);
  try {
    const is = (plan, status) => async () => { const r = await row(ORG); return r?.stripe_subscription_id === sub.id && r.plan === plan && r.status === status; };
    check("alta: Otra Corp queda pro/active", await waitFor(is("pro", "active")), JSON.stringify(await row(ORG)));
    if (failures) return;
    const bad = await stripe.paymentMethods.attach("pm_card_chargeCustomerFail", { customer: customer.id });
    await stripe.customers.update(customer.id, { invoice_settings: { default_payment_method: bad.id } });
    await stripe.subscriptions.update(sub.id, { default_payment_method: bad.id });
    console.log("Adelantando el reloj de prueba 32 días para forzar la renovación...");
    await stripe.testHelpers.testClocks.advance(clock.id, { frozen_time: now + 32 * 86400 });
    const ready = await waitFor(async () => (await stripe.testHelpers.testClocks.retrieve(clock.id)).status === "ready");
    check("reloj de prueba adelantado", ready, ready ? "ready" : "no terminó a tiempo");
    check("pago fallido: queda un pago 'failed' nuevo", await waitFor(async () => (await failed()) > failedBefore), `antes ${failedBefore}, después ${await failed()}`);
    check("pago fallido: Otra Corp queda free/past_due", await waitFor(is("free", "past_due")), JSON.stringify(await row(ORG)));
  } finally {
    await stripe.subscriptions.cancel(sub.id);
    const ok = await waitFor(async () => { const r = await row(ORG); return r?.status === "canceled" && r.plan === "free"; });
    check("cancelación: Otra Corp queda free/canceled", ok, JSON.stringify(await row(ORG)));
    check("Demo Corp no cambió", JSON.stringify(await row(DEMO)) === demoBefore, demoBefore);
  }
})().catch((e) => { console.log("ERROR:", e.message); failures++; })
  .finally(async () => { await pool.end(); console.log(failures ? `${failures} PRUEBA(S) FALLARON` : "TODAS LAS PRUEBAS PASARON"); });
