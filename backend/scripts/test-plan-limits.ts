/**
 * Prueba de límites de plan contra la base real.
 * Uso: npx tsx scripts/test-plan-limits.ts <correo-de-un-empleado> [--tickets]
 *
 * Mensajes: deja el contador del usuario en (tope - 1), consume uno (debe pasar), consume otro
 * (debe rechazarse) y restaura el valor original.
 * --tickets: crea tickets "[plan-test]" hasta el tope mensual, comprueba el rechazo y los borra.
 * Úsalo solo con una organización de pruebas.
 */
import { pool } from "../src/database/pg.js";
import { consumeChatMessage, limitsForOrganization } from "../src/services/planLimits.js";
import { ServiceError, createTicket } from "../src/services/tickets.js";
import type { AuthContext, Role } from "../src/types/auth.js";

let failures = 0;
function check(label: string, passed: boolean, detail = "") {
  console.log(`${passed ? "OK    " : "FALLA "} ${label}${detail ? ": " + detail : ""}`);
  if (!passed) failures++;
}

async function authOf(email: string): Promise<AuthContext> {
  const { rows } = await pool.query(
    `select u.id as user_id, u.auth_user_id, u.email, u.full_name, om.organization_id, om.role
       from users u join organization_members om on om.user_id = u.id
      where u.email = $1 order by om.organization_id limit 1`,
    [email],
  );
  const r = rows[0];
  if (!r) throw new Error(`No se encontró el usuario ${email}`);
  return {
    userId: r.user_id,
    authUserId: r.auth_user_id,
    email: r.email,
    fullName: r.full_name,
    organizationId: r.organization_id,
    role: r.role as Role,
  };
}

async function testMessages(auth: AuthContext) {
  const { plan, limits } = await limitsForOrganization(pool, auth.organizationId);
  console.log(`Plan efectivo: ${plan} (${limits.messagesPerDay} mensajes/día)`);

  const prev = await pool.query(
    `select messages_count from chat_usage_daily
      where user_id = $1 and organization_id = $2 and day = current_date`,
    [auth.userId, auth.organizationId],
  );
  const original: number | null = prev.rows[0]?.messages_count ?? null;

  try {
    await pool.query(
      `insert into chat_usage_daily (user_id, organization_id, day, messages_count)
       values ($1, $2, current_date, $3)
       on conflict (user_id, organization_id, day) do update set messages_count = $3`,
      [auth.userId, auth.organizationId, limits.messagesPerDay - 1],
    );

    const last = await consumeChatMessage(auth);
    check("el último mensaje permitido pasa", last.allowed);
    const over = await consumeChatMessage(auth);
    check("el mensaje siguiente se rechaza", !over.allowed, `tope ${over.limit}`);

    const stored = await pool.query(
      `select messages_count from chat_usage_daily
        where user_id = $1 and organization_id = $2 and day = current_date`,
      [auth.userId, auth.organizationId],
    );
    check("el contador no pasa del tope", stored.rows[0].messages_count === limits.messagesPerDay);
  } finally {
    if (original === null) {
      await pool.query(
        `delete from chat_usage_daily where user_id = $1 and organization_id = $2 and day = current_date`,
        [auth.userId, auth.organizationId],
      );
    } else {
      await pool.query(
        `update chat_usage_daily set messages_count = $3
          where user_id = $1 and organization_id = $2 and day = current_date`,
        [auth.userId, auth.organizationId, original],
      );
    }
  }
}

async function testTickets(auth: AuthContext) {
  if (auth.role !== "employee") throw new Error("--tickets requiere un usuario con rol employee");
  const { limits } = await limitsForOrganization(pool, auth.organizationId);

  const used = await pool.query(
    `select count(*)::int as n from tickets
      where organization_id = $1 and created_at >= date_trunc('month', now())`,
    [auth.organizationId],
  );
  const missing = limits.ticketsPerMonth - used.rows[0].n;
  console.log(`Tickets del mes: ${used.rows[0].n}/${limits.ticketsPerMonth}`);

  try {
    for (let i = 0; i < missing; i++) {
      await createTicket(auth, { title: `[plan-test] ${i + 1}`, description: "prueba de límite de plan" });
    }
    check("se llena la cuota mensual sin error", true, `${Math.max(missing, 0)} tickets creados`);

    let status = 0;
    try {
      await createTicket(auth, { title: "[plan-test] excedente", description: "debe rechazarse" });
    } catch (error) {
      if (error instanceof ServiceError) status = error.status;
    }
    check("el ticket excedente se rechaza con 403", status === 403, `status ${status}`);
  } finally {
    await pool.query(
      `delete from tickets where organization_id = $1 and title like '[plan-test]%'`,
      [auth.organizationId],
    );
  }
}

async function main() {
  const email = process.argv[2];
  if (!email) throw new Error("Uso: npx tsx scripts/test-plan-limits.ts <correo-empleado> [--tickets]");
  const auth = await authOf(email);

  await testMessages(auth);
  if (process.argv.includes("--tickets")) await testTickets(auth);

  console.log(failures === 0 ? "\nTodas las pruebas pasaron." : `\n${failures} prueba(s) fallaron.`);
}

main()
  .catch((error) => {
    console.error("Error en la prueba:", error.message);
    failures++;
  })
  .finally(async () => {
    await pool.end();
    process.exit(failures === 0 ? 0 : 1);
  });
