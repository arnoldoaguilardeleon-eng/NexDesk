// Uso: npx tsx scripts/apply-migration.ts database/migrations/002_ticket_events_and_resolved_at.sql
import { readFileSync } from "node:fs";
import { pool } from "../src/database/pg.js";

const file = process.argv[2];
if (!file) {
  console.error("Indica el archivo .sql de la migración");
  process.exit(1);
}
try {
  await pool.query(readFileSync(file, "utf-8"));
  console.log(`Migración aplicada: ${file}`);
} catch (err) {
  console.error("La migración falló (la transacción se revirtió):", (err as Error).message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
