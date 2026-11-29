import { pool } from "../src/database/pg.js";
import { signInternalToken } from "../src/internal/token.js";

/** Solo para pruebas locales: genera un token interno de 60 s para un usuario. Uso: tsx scripts/mint-internal-token.ts correo */
(async () => {
  const email = process.argv[2];
  if (!email) throw new Error("Falta el correo");
  const { rows } = await pool.query(
    `select u.id as user_id, om.organization_id
       from users u join organization_members om on om.user_id = u.id
      where u.email = $1 order by om.organization_id limit 1`,
    [email],
  );
  if (rows.length === 0) throw new Error("Usuario no encontrado");
  console.log(await signInternalToken({ userId: rows[0].user_id, organizationId: rows[0].organization_id }));
  await pool.end();
})().catch((e) => {
  console.error("ERROR:", e.message);
  process.exit(1);
});
