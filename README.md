# Task manager

A Next.js planner UI backed by a Rust API. Tasks, users, and sign-in codes come from Supabase Postgres. The page does not ship a hardcoded task list.

This guide is the run path for a reviewer: what to change, then the order to start the API, seed users, and open the UI.

## Stack

- Frontend: Next.js App Router, TypeScript, Tailwind CSS (`frontend`)
- Backend: Axum, Tokio, SQLx, Serde, Argon2, JWT (`backend`)
- Database: Supabase PostgreSQL
- Cache: per-user `moka` cache for `GET /tasks/view-my-tasks`

Passwords are Argon2 hashes. Six-digit login codes are stored as SHA-256 hashes in `login_challenges`, expire after 5 minutes, and can be used once. The plaintext code is written only to `email_logs` and the API log so the flow can be tested. A JWT is issued only after the code is accepted. It carries `sub`, `email`, `role`, and `exp`.

## Prerequisites

- Node.js 20 or newer
- Rust stable with the MSVC linker (Visual Studio Build Tools, C++ workload)
- Windows Smart App Control turned off if `cargo` reports application control error `4551`. That policy blocks the unsigned programs Cargo builds.
- A Supabase project with the Postgres connection string available

Use the **session pooler** URI on port `5432`, not the transaction pooler on `6543`. SQLx runs migrations on startup, and the transaction pooler does not support the prepared statements those migrations need.

## What you need to update

Copy the examples first. Do not commit real secrets.

```powershell
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env.local
```

| File | Variable | What to put | Required |
| --- | --- | --- | --- |
| `backend/.env` | `DATABASE_URL` | Supabase session pooler URI. Replace `[PROJECT-REF]`, `[YOUR-PASSWORD]`, and `[POOLER-HOST]`. Keep port `5432` and `sslmode=require`. Quote the value if the password has `@`, `#`, or spaces. | Yes |
| `backend/.env` | `JWT_SECRET` | Any random string of at least 16 characters. The API refuses to start with a shorter secret. | Yes |
| `backend/.env` | `PORT` | API listen port. Leave `4000` unless you also change the frontend URL below. | No |
| `backend/.env` | `RUST_LOG` | Tracing filter. The example value is fine. | No |
| `frontend/.env.local` | `NEXT_PUBLIC_API_URL` | Origin the browser calls. Keep `http://localhost:4000` when the API uses the default port. No trailing slash. | Yes if the API is not on port 4000 |

Leave the rest of the repo as-is. Schema lives in `backend/migrations` and is applied by the API. Demo emails and passwords are fixed (table below). CORS already allows `http://localhost:3000` and `http://localhost:3001`.

`cargo run` loads `backend/.env` from the current directory, so start the API from `backend`. Next.js reads `frontend/.env.local` only at process start. After you change `NEXT_PUBLIC_API_URL`, stop the UI and run `npm run dev` again.

## Run flow

Use two terminals. Finish the API before the UI.

### 1. Configure

Create `backend/.env` and `frontend/.env.local` as in the table above. Confirm `DATABASE_URL` uses port `5432`.

### 2. Start the API

```powershell
cd backend
cargo run
```

The first build can take a few minutes. On success the log prints `API listening on http://localhost:4000`.

Startup does this in order:

1. Load `backend/.env`.
2. Require `DATABASE_URL` and a `JWT_SECRET` of at least 16 characters.
3. Connect to Postgres.
4. Apply `backend/migrations` (`users`, `tasks`, `login_challenges`, `email_logs`).
5. Bind `0.0.0.0` on `PORT` (default `4000`).

You do not need the SQLx CLI. If you want to apply migrations yourself before starting the server:

```powershell
cargo install sqlx-cli --no-default-features --features postgres,rustls
cd backend
sqlx migrate run
```

### 3. Start the UI

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

### 4. Seed, then sign in

The database starts empty. Seed once, then complete two-factor login.

1. On the login page, click **Seed demo users**. That calls `POST /seed/users`. It inserts the two accounts below only when the email is missing, and is safe to run again.
2. Sign in as admin (`admin@example.com` / `Admin123!`). The form is prefilled. `POST /auth/login` returns a challenge id and does not return a token.
3. Click **Fetch latest dev OTP**. That reads `GET /dev/email-logs/latest` and fills the six-digit code. The code is also printed in the API log.
4. Submit the code. `POST /auth/verify-2fa` returns a bearer token. The browser stores it and opens `/dashboard`.
5. As admin, create tasks and assign them to `jamesbond@example.com`.
6. Sign out, sign in as staff (`jamesbond@example.com` / `Bond007!`), and open **My tasks**. The first load shows `cache.hit: false`. Refresh. The next load shows `cache.hit: true`. Assigning again clears that user's cache, so the following read misses.

| Email | Password | Role | What they can do |
| --- | --- | --- | --- |
| admin@example.com | Admin123! | admin | Create tasks, list every task, assign tasks, view their own tasks |
| jamesbond@example.com | Bond007! | staff | View assigned tasks only. Creating a task returns 403 |

Codes expire after 5 minutes and work once. A wrong, used, or expired code stays on the verify step with the API error. Sign in again to get a new code.

## API

| Method | Path | Auth | Result |
| --- | --- | --- | --- |
| POST | `/seed/users` | none | `201` when a demo user is created, otherwise `200` |
| POST | `/auth/login` | none | `200` and a challenge id. No token |
| GET | `/dev/email-logs/latest?email=` | none | Latest dev email, including the code |
| POST | `/auth/verify-2fa` | none | `200` and a bearer token |
| POST | `/tasks` | admin | `201`, or `403` for staff |
| GET | `/tasks` | admin | Every task, for the assignment screen |
| POST | `/tasks/assign` | admin | Updates assignees and clears their task cache |
| GET | `/tasks/view-my-tasks` | any signed-in user | Assigned tasks plus `cache.hit` |

Errors use `{ "error": "..." }` with `400`, `401`, `403`, `404`, or `500`.

## Evaluation flow

Run these from PowerShell with `curl.exe` so the `curl` alias is not used. Start the API first. This is the same sequence as the UI, without the browser.

```powershell
curl.exe -s -X POST http://localhost:4000/seed/users

$login = curl.exe -s -X POST http://localhost:4000/auth/login -H "Content-Type: application/json" -d "{\"email\":\"admin@example.com\",\"password\":\"Admin123!\"}"
$challenge = ($login | ConvertFrom-Json).login_challenge_id
$otp = (curl.exe -s "http://localhost:4000/dev/email-logs/latest?email=admin@example.com" | ConvertFrom-Json).verification_code

curl.exe -s -X POST http://localhost:4000/auth/verify-2fa -H "Content-Type: application/json" -d "{\"login_challenge_id\":\"$challenge\",\"code\":\"000000\"}"
# Expire that challenge in SQL, then repeat verify-2fa with the real code. Expect "Verification code expired".

$login = curl.exe -s -X POST http://localhost:4000/auth/login -H "Content-Type: application/json" -d "{\"email\":\"admin@example.com\",\"password\":\"Admin123!\"}"
$challenge = ($login | ConvertFrom-Json).login_challenge_id
$otp = (curl.exe -s "http://localhost:4000/dev/email-logs/latest?email=admin@example.com" | ConvertFrom-Json).verification_code
$admin = curl.exe -s -X POST http://localhost:4000/auth/verify-2fa -H "Content-Type: application/json" -d "{\"login_challenge_id\":\"$challenge\",\"code\":\"$otp\"}"
$token = ($admin | ConvertFrom-Json).access_token
curl.exe -s -X POST http://localhost:4000/auth/verify-2fa -H "Content-Type: application/json" -d "{\"login_challenge_id\":\"$challenge\",\"code\":\"$otp\"}"

1..5 | ForEach-Object {
  curl.exe -s -X POST http://localhost:4000/tasks -H "Authorization: Bearer $token" -H "Content-Type: application/json" -d "{\"title\":\"Evaluation task $_\",\"description\":\"Demo\",\"priority\":\"high\",\"status\":\"todo\"}"
}

# Copy three task ids into $ids, then:
curl.exe -s -X POST http://localhost:4000/tasks/assign -H "Authorization: Bearer $token" -H "Content-Type: application/json" -d "{\"task_ids\":$ids,\"assigned_to_email\":\"jamesbond@example.com\"}"

$login = curl.exe -s -X POST http://localhost:4000/auth/login -H "Content-Type: application/json" -d "{\"email\":\"jamesbond@example.com\",\"password\":\"Bond007!\"}"
$challenge = ($login | ConvertFrom-Json).login_challenge_id
$otp = (curl.exe -s "http://localhost:4000/dev/email-logs/latest?email=jamesbond@example.com" | ConvertFrom-Json).verification_code
$bond = curl.exe -s -X POST http://localhost:4000/auth/verify-2fa -H "Content-Type: application/json" -d "{\"login_challenge_id\":\"$challenge\",\"code\":\"$otp\"}"
$staff = ($bond | ConvertFrom-Json).access_token

curl.exe -s -D - -X POST http://localhost:4000/tasks -H "Authorization: Bearer $staff" -H "Content-Type: application/json" -d "{\"title\":\"Nope\",\"description\":\"\",\"priority\":\"low\",\"status\":\"todo\"}"

curl.exe -s http://localhost:4000/tasks/view-my-tasks -H "Authorization: Bearer $staff"
curl.exe -s http://localhost:4000/tasks/view-my-tasks -H "Authorization: Bearer $staff"
# Assign again, then the next view-my-tasks response has cache.hit false.
```

`cargo test --test workflow_test` runs this same sequence against `DATABASE_URL`. Run it from `backend` so the test can read `.env`.

## Layout

| Concern | Location |
| --- | --- |
| Bootstrap, CORS, tracing | `backend/src/main.rs`, `backend/src/lib.rs`, `backend/src/routes.rs` |
| Environment | `backend/src/config.rs` |
| Pool, JWT secret, task cache | `backend/src/state.rs` |
| JSON errors | `backend/src/error.rs` |
| Rows and request DTOs | `backend/src/models/` |
| SQL | `backend/src/repositories/` |
| Password, OTP, seed, task rules | `backend/src/services/` |
| JWT extractors | `backend/src/middleware/auth.rs` |
| HTTP handlers | `backend/src/handlers/` |
| Schema | `backend/migrations/` |
| Workflow test | `backend/tests/workflow_test.rs` |
| API client | `frontend/src/lib/api.ts` |
| Login and two-factor | `frontend/src/components/login-flow.tsx` |
| Role dashboard | `frontend/src/components/dashboard.tsx` |

## Evaluation output

Paste the final `GET /tasks/view-my-tasks` JSON here after a live run.

```json
{}
```

## Screenshots

1. Login and seed
2. Two-factor step
3. Admin create and assign
4. Staff list with the cache badge and the 403 alert
