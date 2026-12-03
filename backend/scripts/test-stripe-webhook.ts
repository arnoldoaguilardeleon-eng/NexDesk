import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";
import { env } from "../src/config/env.js";
import { pool } from "../src/database/pg.js";

/**
 * Pruebas de Stripe que faltaban en la evidencia: firma ausente o inválida, evento de modo real,
 * /billing/checkout sin ser administrador y repetición de un evento firmado (idempotencia).
 *
 * Requiere el backend en marcha (npm run dev) con STRIPE_WEBHOOK_SECRET y una clave sk_test_ en backend/.env.
 * Uso, desde backend/:
 *   TEST_PASSWORD='...' npx tsx scripts/test-stripe-webhook.ts [evt_de_un_invoice.paid]
 * TEST_PASSWORD es la contraseña de los usuarios de prueba (empleado@ y tecnico@); sin ella se omiten esas pruebas.
 * Sin id de evento se omite la prueba de repetición. No imprime claves ni tokens.
 */
const BASE = `http://localhost:${env.PORT}`;
const secret = env.STRIPE_WEBHOOK_SECRET;
if (!secret || !env.STRIPE_SECRET_KEY?.startsWith("sk_test_")) {
  console.error("Faltan STRIPE_WEBHOOK_SECRET o una clave sk_test_ en backend/.env");
  process.exit(1);
}
const stripe = new Stripe(env.STRIPE_SECRET_KEY);
const webhookSecret: string = secret;

let failures = 0;
function check(label: string, passed: boolean, detail = "") {
  console.log(`${passed ? "OK    " : "FALLA "} ${label}${detail ? ": " + detail : ""}`);
  if (!passed) failures++;
}
const skip = (label: string, why: string) => console.log(`OMITIDA ${label}: ${why}`);

async function postWebhook(payload: string, signature?: string) {
  const res = await fetch(`${BASE}/stripe/webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(signature ? { "Stripe-Signature": signature } : {}) },
    body: payload,
  });
  const body = (await res.json().catch(() => null)) as { error?: string; received?: boolean } | null;
  return { status: res.status, body };
}
const sign = (payload: string) => stripe.webhooks.generateTestHeaderString({ payload, secret: webhookSecret });
const fakeEvent = (type: string, livemode: boolean) =>
  JSON.stringify({ id: `evt_prueba_${Date.now()}`, object: "event", type, livemode, data: { object: {} } });

async function checkoutAs(email: string, password: string) {
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.session) return null;
  const res = await fetch(`${BASE}/billing/checkout`, {
    method: "POST",
    headers: { Authorization: `Bearer ${data.session.access_token}` },
  });
  return { status: res.status, body: (await res.json().catch(() => null)) as { error?: string } | null };
}

(async () => {
  console.log(`Fecha de la prueba: ${new Date().toISOString()}\n`);

  console.log("== webhook: firma y modo ==");
  {
    const r = await postWebhook("{}");
    check("sin cabecera de firma se rechaza (400)", r.status === 400, `HTTP ${r.status}: ${r.body?.error}`);
  }
  {
    const r = await postWebhook(fakeEvent("customer.created", false), "t=1700000000,v1=firmafalsa");
    check("firma inválida se rechaza (400)", r.status === 400 && /inválida/.test(r.body?.error ?? ""), `HTTP ${r.status}: ${r.body?.error}`);
  }
  {
    const payload = fakeEvent("invoice.paid", true);
    const r = await postWebhook(payload, sign(payload));
    check("evento de modo real con firma válida se rechaza (400)", r.status === 400 && /prueba/.test(r.body?.error ?? ""), `HTTP ${r.status}: ${r.body?.error}`);
  }
  {
    const payload = fakeEvent("customer.created", false);
    const r = await postWebhook(payload, sign(payload));
    check("control: evento de prueba con firma válida se acepta (200)", r.status === 200 && r.body?.received === true, `HTTP ${r.status}`);
  }

  console.log("\n== /billing/checkout solo para administradores ==");
  {
    const res = await fetch(`${BASE}/billing/checkout`, { method: "POST" });
    check("sin token se rechaza (401)", res.status === 401, `HTTP ${res.status}`);
  }
  const password = process.env.TEST_PASSWORD;
  for (const email of ["empleado@test.com", "tecnico@test.com"]) {
    if (!password) {
      skip(email, "falta TEST_PASSWORD");
      continue;
    }
    const r = await checkoutAs(email, password);
    if (!r) {
      check(`${email}: inicio de sesión`, false, "no se pudo iniciar sesión con TEST_PASSWORD");
      continue;
    }
    check(`${email} no puede crear el Checkout (403)`, r.status === 403, `HTTP ${r.status}: ${r.body?.error}`);
  }

  console.log("\n== idempotencia: el mismo evento firmado dos veces ==");
  const eventId = process.argv[2];
  if (!eventId) {
    skip("repetición de evento", "pasa el id de un evento invoice.paid (evt_...) como argumento");
  } else {
    const event = await stripe.events.retrieve(eventId);
    if (event.type !== "invoice.paid" || event.livemode) {
      check("el evento es un invoice.paid de modo de prueba", false, `tipo ${event.type}, livemode ${event.livemode}`);
    } else {
      const payload = JSON.stringify(event);
      const count = async () =>
        (await pool.query("select count(*)::int as n from payments where stripe_event_id = $1", [event.id])).rows[0].n as number;
      const before = await count();
      const first = await postWebhook(payload, sign(payload));
      const second = await postWebhook(payload, sign(payload));
      const after = await count();
      check("el evento se procesa las dos veces sin error (200 y 200)", first.status === 200 && second.status === 200, `HTTP ${first.status} y ${second.status}`);
      check("en payments queda exactamente un registro de ese evento", after === 1, `antes ${before}, después ${after}`);
    }
  }

  await pool.end();
  console.log(failures === 0 ? "\nTODAS LAS PRUEBAS PASARON" : `\n${failures} PRUEBA(S) FALLARON`);
  process.exitCode = failures === 0 ? 0 : 1;
})().catch(async (e) => {
  console.error("Error inesperado:", e instanceof Error ? e.message : e);
  await pool.end().catch(() => {});
  process.exit(1);
});
