import express from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env.js";
import { pool } from "./database/pg.js";
import { connectMongo, pingMongo } from "./database/mongo.js";
import meRoutes from "./routes/me.js";
import registerRoutes from "./routes/register.js";
import membersRoutes from "./routes/members.js";
import organizationRoutes from "./routes/organization.js";
import ticketRoutes from "./routes/tickets.js";
import statsRoutes from "./routes/stats.js";
import chatRoutes from "./routes/chat.js";
import internalRoutes from "./routes/internal.js";
import billingRoutes from "./routes/billing.js";
import stripeWebhookRoutes from "./routes/stripeWebhook.js";
import { rateLimit } from "./middleware/rateLimit.js";

const app = express();

// Render pone un proxy delante: así req.ip es la IP real del cliente.
app.set("trust proxy", 1);

app.use(helmet());
app.use(cors({ origin: env.FRONTEND_ORIGIN }));

// El webhook necesita el cuerpo original para verificar la firma.
app.use("/stripe/webhook", stripeWebhookRoutes);

app.use(express.json());

app.get("/health", async (_req, res) => {
  const [pg, mongo] = await Promise.allSettled([
    pool.query("select 1"),
    pingMongo(),
  ]);

  const db = pg.status === "fulfilled" ? "up" : "down";
  const mongoStatus = mongo.status === "fulfilled" ? "up" : "down";
  const ok = db === "up" && mongoStatus === "up";

  res.status(ok ? 200 : 500).json({
    ok,
    db,
    mongo: mongoStatus,
  });
});

app.use(meRoutes);
app.use(
  "/register",
  rateLimit({ windowMs: 60 * 60_000, max: 10, key: (req) => req.ip ?? "?", message: "Demasiados registros desde esta red." }),
);
app.use(registerRoutes);
app.use(membersRoutes);
app.use(organizationRoutes);
app.use(ticketRoutes);
app.use(statsRoutes);
app.use("/chat", chatRoutes);
app.use("/internal", internalRoutes);
app.use("/billing", billingRoutes);

async function start() {
  await connectMongo();

  app.listen(env.PORT, () => {
    console.log(`API en http://localhost:${env.PORT}`);
  });
}

start().catch((err) => {
  console.error("No se pudo iniciar:", err.message);
  process.exit(1);
});
