/**
 * Semilla de datos para la demo: ~28 tickets realistas en la organización de admin@test.com.
 *
 *   npx tsx scripts/seed-demo.ts                 inserta los que falten (no duplica por título)
 *   npx tsx scripts/seed-demo.ts --reset         borra SOLO los tickets de esta semilla y los vuelve a crear
 *                                                (úsalo el día de la demo para que el SLA quede "fresco")
 *   npx tsx scripts/seed-demo.ts --borrar-pruebas  además borra los tickets cuyo título contiene "prueba"
 *
 * Los tickets activos se crean con horas relativas a "ahora" para que el SLA se vea variado
 * (en tiempo, en riesgo y algunos vencidos). Los resueltos se crean casi todos en el mes anterior
 * para no consumir el límite mensual de tickets del plan Free.
 */
import { pool } from "../src/database/pg.js";

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@test.com";
const RESET = process.argv.includes("--reset");
const BORRAR_PRUEBAS = process.argv.includes("--borrar-pruebas");

type Status = "open" | "in_progress" | "on_hold" | "resolved" | "closed";
type Priority = "low" | "medium" | "high" | "critical";

interface Seed {
  title: string;
  description: string;
  category: string;
  priority: Priority;
  status: Status;
  /** Activos: horas antes de ahora. */
  hoursAgo?: number;
  /** Resueltos: días antes del inicio del mes (prev) o días después del inicio del mes (cur). */
  prevMonthDays?: number;
  curMonthDays?: number;
  /** Horas desde la creación hasta resolverse. */
  resolveHours?: number;
  assigned?: boolean;
  viaChat?: boolean;
  comments?: string[];
}

const SEEDS: Seed[] = [
  // ---------- Activos (SLA: critical 4h, high 8h, medium 24h, low 72h) ----------
  { title: "Caída del sistema de facturación", description: "Nadie en contabilidad puede generar facturas desde las 9:00. Aparece 'Error 500' al timbrar.", category: "software", priority: "critical", status: "in_progress", hoursAgo: 1.5, assigned: true, comments: ["Revisando logs del servidor de facturación.", "Se identificó el certificado del PAC vencido, renovando."] },
  { title: "Servidor de correo no envía mensajes", description: "Los correos salientes se quedan en la bandeja de salida para todo el piso 2.", category: "red", priority: "critical", status: "open", hoursAgo: 3.3, viaChat: true },
  { title: "VPN se desconecta cada 10 minutos", description: "Trabajo remoto: la VPN se cae constantemente y pierdo las sesiones del ERP.", category: "red", priority: "high", status: "in_progress", hoursAgo: 3, assigned: true, comments: ["¿Desde qué red te conectas? ¿Casa u hotspot?", "Desde casa, con fibra."] },
  { title: "Sin acceso al ERP después del cambio de contraseña", description: "Cambié mi contraseña ayer y el ERP dice 'usuario bloqueado'.", category: "accesos", priority: "high", status: "open", hoursAgo: 7, viaChat: true },
  { title: "Licencia de Adobe Acrobat vencida", description: "Acrobat Pro pide activar licencia en 4 equipos de Jurídico.", category: "software", priority: "high", status: "on_hold", hoursAgo: 11, assigned: true, comments: ["En espera de la renovación por parte de Compras."] },
  { title: "Impresora del piso 3 atasca papel", description: "La HP del piso 3 atasca cada 5 o 6 hojas.", category: "hardware", priority: "medium", status: "open", hoursAgo: 5 },
  { title: "Configurar correo corporativo en celular nuevo", description: "Me entregaron un celular nuevo y necesito el correo y el calendario.", category: "software", priority: "medium", status: "in_progress", hoursAgo: 20, assigned: true },
  { title: "Acceso a carpeta compartida de Finanzas", description: "Necesito permisos de lectura en \\\\files\\Finanzas para el cierre de mes.", category: "accesos", priority: "medium", status: "open", hoursAgo: 2, viaChat: true },
  { title: "Teams se congela en videollamadas", description: "En llamadas de más de 20 minutos Teams deja de responder.", category: "software", priority: "medium", status: "in_progress", hoursAgo: 9, assigned: true, comments: ["Se limpió la caché de Teams, favor de confirmar en la siguiente reunión."] },
  { title: "Solicitud de mouse ergonómico", description: "Por recomendación médica de la empresa, solicito un mouse vertical.", category: "hardware", priority: "low", status: "open", hoursAgo: 30 },
  { title: "Actualizar Windows en laptop de ventas", description: "La laptop de ventas tiene 3 actualizaciones pendientes que fallan.", category: "software", priority: "low", status: "on_hold", hoursAgo: 50, assigned: true, comments: ["Se programa para el viernes fuera de horario."] },
  { title: "Alta de usuario para practicante nuevo", description: "Ingresa un practicante el lunes en Recursos Humanos: correo y acceso al portal.", category: "accesos", priority: "low", status: "open", hoursAgo: 0.5, viaChat: true },

  // ---------- Resueltos / cerrados del mes en curso ----------
  { title: "Proyector de sala de juntas sin señal", description: "El proyector no detecta la laptop por HDMI.", category: "hardware", priority: "high", status: "resolved", curMonthDays: 1, resolveHours: 3, assigned: true, comments: ["Se cambió el cable HDMI, quedó funcionando."] },
  { title: "Outlook no sincroniza calendario", description: "Las reuniones nuevas no aparecen en Outlook de escritorio.", category: "software", priority: "medium", status: "closed", curMonthDays: 2, resolveHours: 6, assigned: true },
  { title: "Wi-Fi lento en recepción", description: "La red de invitados en recepción tarda mucho en cargar.", category: "red", priority: "medium", status: "resolved", curMonthDays: 3, resolveHours: 30, assigned: true, comments: ["Se reubicó el access point, la señal mejoró."] },
  { title: "Restablecer contraseña de correo", description: "Olvidé la contraseña del correo después de vacaciones.", category: "accesos", priority: "high", status: "closed", curMonthDays: 4, resolveHours: 1, assigned: true, viaChat: true },

  // ---------- Resueltos / cerrados del mes anterior ----------
  { title: "Monitor no enciende", description: "El monitor secundario no enciende, el LED parpadea en ámbar.", category: "hardware", priority: "medium", status: "closed", prevMonthDays: 2, resolveHours: 20, assigned: true },
  { title: "Instalar AutoCAD en equipo de diseño", description: "Se requiere AutoCAD 2026 para el nuevo diseñador.", category: "software", priority: "low", status: "closed", prevMonthDays: 4, resolveHours: 40, assigned: true },
  { title: "Caída de internet en almacén", description: "El almacén se quedó sin internet, no se pueden registrar entradas.", category: "red", priority: "critical", status: "closed", prevMonthDays: 5, resolveHours: 2.5, assigned: true, comments: ["Se reinició el switch del almacén.", "Confirmado, ya hay conexión."] },
  { title: "Error al abrir archivos de Excel compartidos", description: "Excel indica que el archivo está bloqueado por otro usuario.", category: "software", priority: "medium", status: "resolved", prevMonthDays: 7, resolveHours: 28, assigned: true },
  { title: "Teclado con teclas pegadas", description: "Las teclas A y S se quedan presionadas.", category: "hardware", priority: "low", status: "closed", prevMonthDays: 9, resolveHours: 24, assigned: true },
  { title: "Cuenta bloqueada por intentos fallidos", description: "Mi cuenta de dominio se bloqueó.", category: "accesos", priority: "high", status: "closed", prevMonthDays: 11, resolveHours: 0.8, assigned: true, viaChat: true },
  { title: "Antivirus detecta amenaza en USB", description: "Al conectar una USB el antivirus muestra una alerta.", category: "software", priority: "high", status: "closed", prevMonthDays: 13, resolveHours: 12, assigned: true, comments: ["Se puso la USB en cuarentena y se hizo análisis completo del equipo."] },
  { title: "Teléfono IP sin tono", description: "La extensión 214 no tiene tono de marcado.", category: "red", priority: "medium", status: "closed", prevMonthDays: 15, resolveHours: 5, assigned: true },
  { title: "Solicitud de segundo monitor", description: "Solicito un segundo monitor para conciliaciones.", category: "hardware", priority: "low", status: "closed", prevMonthDays: 18, resolveHours: 60, assigned: true },
  { title: "No funciona el escáner de recepción", description: "El escáner marca error de controlador.", category: "hardware", priority: "medium", status: "closed", prevMonthDays: 21, resolveHours: 8, assigned: true },
  { title: "Acceso al portal de proveedores", description: "Necesito usuario para el portal de proveedores.", category: "accesos", priority: "low", status: "closed", prevMonthDays: 24, resolveHours: 30, assigned: true, viaChat: true },
  { title: "Actualización de navegador corporativo", description: "Chrome muestra que la versión está desactualizada y bloquea un sitio.", category: "software", priority: "low", status: "resolved", prevMonthDays: 26, resolveHours: 20, assigned: true },
];

const H = 3_600_000;

interface Member { id: string; role: string; name: string }

(async () => {
  const client = await pool.connect();
  try {
    const org = await client.query<{ organization_id: string; org_name: string; admin_id: string }>(
      `select om.organization_id, o.name as org_name, u.id as admin_id
         from users u
         join organization_members om on om.user_id = u.id and om.role = 'admin'
         join organizations o on o.id = om.organization_id
        where u.email = $1
        order by o.created_at limit 1`,
      [ADMIN_EMAIL],
    );
    if (!org.rows[0]) throw new Error(`No encontré una organización donde ${ADMIN_EMAIL} sea admin`);
    const { organization_id: orgId, org_name: orgName, admin_id: adminId } = org.rows[0];

    const members = (
      await client.query<Member>(
        `select u.id, om.role, u.full_name as name
           from organization_members om join users u on u.id = om.user_id
          where om.organization_id = $1 order by u.created_at`,
        [orgId],
      )
    ).rows;
    const employees = members.filter((m) => m.role === "employee");
    const techs = members.filter((m) => m.role === "technician");
    if (employees.length === 0) throw new Error("La organización no tiene empleados");
    if (techs.length === 0) throw new Error("La organización no tiene técnicos");

    console.log(`Organización: ${orgName} (${orgId})`);
    console.log(`Empleados: ${employees.map((e) => e.name).join(", ")} | Técnicos: ${techs.map((t) => t.name).join(", ")}`);

    await client.query("begin");

    if (BORRAR_PRUEBAS) {
      const del = await client.query<{ number: string; title: string }>(
        `delete from tickets where organization_id = $1 and title ilike '%prueba%' returning number, title`,
        [orgId],
      );
      console.log(`Tickets de prueba borrados: ${del.rowCount}`);
      for (const r of del.rows) console.log(`  #${r.number} ${r.title}`);
    }

    const titles = SEEDS.map((s) => s.title);
    if (RESET) {
      const del = await client.query(`delete from tickets where organization_id = $1 and title = any($2::text[])`, [orgId, titles]);
      console.log(`Tickets de la semilla borrados para recrearlos: ${del.rowCount}`);
    }

    const existing = new Set(
      (await client.query<{ title: string }>(`select title from tickets where organization_id = $1 and title = any($2::text[])`, [orgId, titles])).rows.map((r) => r.title),
    );

    const now = Date.now();
    const d = new Date();
    const monthStart = new Date(d.getFullYear(), d.getMonth(), 1).getTime();

    let inserted = 0;
    for (const [i, s] of SEEDS.entries()) {
      if (existing.has(s.title)) continue;

      const reporter = employees[i % employees.length]!;
      const tech = s.assigned ? techs[i % techs.length]! : null;

      let created: number;
      if (s.hoursAgo !== undefined) created = now - s.hoursAgo * H;
      else if (s.curMonthDays !== undefined) created = Math.min(monthStart + s.curMonthDays * 24 * H + 9 * H, now - 3 * 24 * H);
      else created = monthStart - (s.prevMonthDays ?? 1) * 24 * H + 10 * H;

      const final = s.status === "resolved" || s.status === "closed";
      let resolved = final ? created + (s.resolveHours ?? 4) * H : null;
      if (resolved !== null && resolved > now - H) resolved = now - H;
      let closed = s.status === "closed" && resolved !== null ? Math.min(resolved + 24 * H, now - 0.5 * H) : null;
      if (closed !== null && resolved !== null && closed < resolved) closed = resolved;

      const actives: Record<string, number> = { open: 0, in_progress: 0.45, on_hold: 0.7 };
      const lastChange = closed ?? resolved ?? created + (actives[s.status] ?? 0) * (now - created);
      const ts = (ms: number) => new Date(ms).toISOString();

      const { rows } = await client.query<{ id: string }>(
        `insert into tickets (organization_id, reported_by, assigned_to, title, description, category, priority, status, created_at, updated_at, resolved_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
        [orgId, reporter.id, tech?.id ?? null, s.title, s.description, s.category, s.priority, s.status,
         ts(created), ts(lastChange), resolved ? ts(resolved) : null],
      );
      const ticketId = rows[0]!.id;

      const ev = (actor: Member | { id: string; role: string }, source: string, type: string, from: string | null, to: string | null, at: number) =>
        client.query(
          `insert into ticket_events (ticket_id, organization_id, actor_id, actor_role, source, type, from_value, to_value, created_at)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [ticketId, orgId, actor.id, actor.role, source, type, from, to, ts(at)],
        );
      const admin = { id: adminId, role: "admin" };

      await ev(reporter, s.viaChat ? "mcp" : "api", "created", null, null, created);

      if (tech) {
        const span = (resolved ?? now) - created;
        const tAssign = created + span * 0.1;
        const tProgress = created + span * 0.2;
        await ev(admin, "api", "assigned", null, tech.id, tAssign);
        if (s.status !== "open") await ev(tech, "api", "status_changed", "open", "in_progress", tProgress);
        if (s.status === "on_hold") await ev(tech, "api", "status_changed", "in_progress", "on_hold", lastChange);
        if (final) await ev(tech, "api", "status_changed", "in_progress", "resolved", resolved!);
        if (s.status === "closed") await ev(admin, "api", "status_changed", "resolved", "closed", closed!);

        for (const [k, body] of (s.comments ?? []).entries()) {
          const author = k % 2 === 0 ? tech : reporter;
          const at = tProgress + ((k + 1) / ((s.comments?.length ?? 0) + 1)) * ((resolved ?? now) - tProgress);
          await client.query(
            `insert into ticket_comments (ticket_id, author_id, body, created_at) values ($1,$2,$3,$4)`,
            [ticketId, author.id, body, ts(at)],
          );
        }
      }
      inserted++;
    }

    await client.query("commit");

    const summary = await client.query<{ total: number; this_month: number; plan: string | null; sub_status: string | null }>(
      `select (select count(*)::int from tickets where organization_id = $1) as total,
              (select count(*)::int from tickets where organization_id = $1 and created_at >= date_trunc('month', now())) as this_month,
              (select plan from subscriptions where organization_id = $1) as plan,
              (select status from subscriptions where organization_id = $1) as sub_status`,
      [orgId],
    );
    const sm = summary.rows[0]!;
    const limit = sm.plan === "pro" && sm.sub_status === "active" ? 200 : 30;
    console.log(`Insertados: ${inserted} (ya existían: ${existing.size}${RESET ? ", recreados" : ""})`);
    console.log(`Tickets en la organización: ${sm.total} | creados este mes: ${sm.this_month}/${limit} (plan ${sm.plan ?? "free"} ${sm.sub_status ?? ""})`);
    if (sm.this_month >= limit - 5) {
      console.log("AVISO: quedan menos de 5 tickets en el límite mensual; crear tickets en la demo puede fallar. Usa --borrar-pruebas o una org Pro.");
    }
  } catch (err) {
    await client.query("rollback").catch(() => {});
    console.error("La semilla falló (no se guardó nada):", (err as Error).message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
})();
