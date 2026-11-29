import { pool } from "../src/database/pg.js";
import { closeMongo, connectMongo } from "../src/database/mongo.js";
import { addMessage, createConversation } from "../src/services/conversations.js";
import type { AuthContext } from "../src/types/auth.js";

/** Solo para pruebas locales: crea 1 conversación con 2 mensajes por usuario de prueba e imprime sus ids. */
const USERS: Array<[string, string]> = [
  ["CONV_EMP", "empleado@test.com"],
  ["CONV_TEC", "tecnico@test.com"],
  ["CONV_ADM", "admin@test.com"],
];

(async () => {
  await connectMongo();
  for (const [label, email] of USERS) {
    const { rows } = await pool.query(
      `select u.id as user_id, u.auth_user_id, u.full_name, u.email, om.organization_id, om.role
         from users u join organization_members om on om.user_id = u.id
        where u.email = $1 order by om.organization_id limit 1`,
      [email],
    );
    if (rows.length === 0) throw new Error(`Usuario no encontrado: ${email}`);
    const r = rows[0];
    const auth: AuthContext = {
      userId: r.user_id,
      authUserId: r.auth_user_id,
      email: r.email,
      fullName: r.full_name,
      organizationId: r.organization_id,
      role: r.role,
    };
    const conv = await createConversation(auth, `Prueba 2b - ${email}`);
    const id = String(conv._id);
    await addMessage(auth, id, { role: "user", content: `Mensaje de prueba de ${email}` });
    await addMessage(auth, id, { role: "assistant", content: "Respuesta de prueba" });
    console.log(`${label}=${id}`);
  }
  await closeMongo();
  await pool.end();
})().catch(async (e) => {
  console.error("ERROR:", e.message);
  await closeMongo().catch(() => {});
  await pool.end().catch(() => {});
  process.exit(1);
});
