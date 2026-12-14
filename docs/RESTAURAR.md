# Cómo restaurar NexDesk desde cero

Úsalo si la base de Supabase fue eliminada o si quieres levantar el proyecto en una cuenta nueva.
MongoDB Atlas es independiente y no se ve afectado.

## 1. Proyecto nuevo en Supabase
Crea un proyecto y anota: URL, `anon key`, `service_role key` y la cadena de conexión (`DATABASE_URL`).

## 2. Esquema
En *SQL Editor* ejecuta, en este orden:
1. `backend/database/schema.sql`
2. `backend/database/migrations/002_ticket_events_and_resolved_at.sql`

No ejecutes `001_create_missing_tables.sql`: es de una etapa anterior y chocaría con `schema.sql`.

## 3. Variables de entorno
- `backend/.env`: copia `.env.example` y completa `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
  `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `MONGODB_URI`, `AI_API_KEY`,
  `MCP_INTERNAL_JWT_SECRET` y las `STRIPE_*`.
- `mcp-server/.env`: `MCP_INTERNAL_JWT_SECRET` (el mismo valor), `PORT=4000`, `BACKEND_URL`.
- `frontend/.env`: `VITE_API_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
- Si estaba desplegado: actualiza esas mismas variables en **Render** (backend y MCP) y en **Vercel** (frontend), y vuelve a desplegar.

## 4. Usuarios y organización de prueba
1. Arranca el proyecto (`npm run dev` en la raíz) y abre `http://localhost:5173`.
2. Regístrate como `admin@test.com` y llama a la organización **Demo Corp**
   (el registro crea la organización, el rol administrador y la suscripción Free).
   Si pide confirmar el correo, desactiva la confirmación en *Authentication* de Supabase
   o confírmalo desde el panel.
3. En la pestaña **Miembros**, crea `tecnico@test.com` (técnico) y `empleado@test.com` (empleado).
   Requiere `SUPABASE_SERVICE_ROLE_KEY` en el backend.

## 5. Datos de demostración
Desde `backend/`:

```bash
npx tsx scripts/seed-demo.ts
```

## 6. Comprobación
`GET http://localhost:3000/health` debe responder `{"ok":true,"db":"up","mongo":"up"}`.

## 7. Stripe (modo de prueba)
Si cambió la URL del backend, actualiza el destino del webhook en el Dashboard de Stripe y
el `STRIPE_WEBHOOK_SECRET` correspondiente.
