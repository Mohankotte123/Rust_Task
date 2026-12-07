# Merchmix Starter

Retail operations and inventory planning starter. The API is Express + Prisma + PostgreSQL. The UI is Vite + React. Both are TypeScript.

## Prerequisites

- Node.js 20 or newer
- A Supabase project ([supabase.com](https://supabase.com))

## Configure environment

Backend variables live in `backend/.env`. A template is in `backend/.env.example`.

1. In the Supabase dashboard, open your project and click **Connect**.
2. Choose **Session pooler**. Copy that URI. The port is `5432`.
3. Paste it into `DATABASE_URL` in `backend/.env`, and replace `[YOUR-PASSWORD]` with the database password from that same dialog.
4. Leave `PORT` at `4000` unless you want another port.
5. `CORS_ORIGIN` must include the Vite origin. The default is `http://localhost:5173`.

```
DATABASE_URL="postgresql://postgres.[PROJECT-REF]:[YOUR-PASSWORD]@[POOLER-HOST]:5432/postgres"
PORT=4000
CORS_ORIGIN="http://localhost:5173"
```

Use the session pooler, not the transaction pooler on port `6543`. Prisma needs a session connection for `db push` and the seed. If the password contains `&`, `#`, `?`, or a space, percent-encode that character. If you no longer have the database password, reset it from the Connect dialog. A reset only affects this connection string.

Frontend variables live in `frontend/.env`. The default already points at the API:

```
VITE_API_URL=http://localhost:4000
```

`.env` files are gitignored. `.env.example` files are safe to commit. Do not put real passwords in source.

## Install, push the schema, and seed

From `merchmix-starter/backend`:

```powershell
npm install
npx prisma generate
npx prisma db push
npm run seed
```

`npx prisma db push` creates the tables from `prisma/schema.prisma` without writing a migration history. Use it while iterating locally.

To create a migration instead (Prisma will prompt for a name, or pass `--name`):

```powershell
npx prisma migrate dev --name init
npm run seed
```

`npm run seed` loads `prisma/seed.ts`. It replaces demo rows, then inserts 3 stores, 36 inventory items (3 styles × S/M/L/XL), 5 recommendations, and matching audit logs. Running it again resets that demo data. `npx prisma db seed` runs the same script via `backend/prisma.config.ts`.

## Start both servers

Use two terminals.

Backend, from `merchmix-starter/backend`:

```powershell
npm run dev
```

The process checks the database connection, then listens on `http://localhost:4000`. `GET /health` returns `{ "status": "ok", "database": "connected" }`.

Frontend, from `merchmix-starter/frontend`:

```powershell
npm install
npm run dev
```

Open `http://localhost:5173`. The page calls `/health` and shows the result.

## Where to extend

| Concern | Location |
| --- | --- |
| HTTP app, JSON, CORS | `backend/src/app.ts` |
| Process start and DB check | `backend/src/server.ts` |
| Route modules | `backend/src/routes/` |
| Business logic | `backend/src/services/` |
| Zod request bodies | `backend/src/validators/` |
| 400 / 404 / 409 / 500 responses | `backend/src/middleware/errorHandler.ts` |
| Thrown HTTP errors | `backend/src/lib/errors.ts` |
| UI types | `frontend/src/types/` |
| Fetch wrapper | `frontend/src/api/client.ts` |

`ConflictError` (409) is there for inventory `version` mismatches. `adjustInventorySchema` and `decideRecommendationSchema` are ready for those routes. Mount new routers from `backend/src/routes/index.ts`.

Prisma `Decimal` fields such as `remainingOtb` should be sent to the client as strings so currency units stay exact. The frontend `Store` type already expects a string.
