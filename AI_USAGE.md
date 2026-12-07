# AI usage

Cursor (Grok) drafted this task manager in the existing `backend/` and `frontend/` folders. I reviewed the generated modules against the API contract and kept the layers separate so each one can be explained on its own.

## What Cursor did

- Replaced the earlier inventory scaffold with an Axum service, SQLx migration, and Next.js screens.
- Wired login, hashed one-time codes, JWT issuance, admin task routes, and the staff cache response.
- Added the workflow test and the setup notes in `README.md`.

## Decisions

- **SQLx at runtime, migrations in-repo.** Queries use `sqlx::query` / `query_as` instead of the compile-time macros, so `cargo check` does not need a live database. `sqlx::migrate!` still embeds `backend/migrations` and the process applies them on startup.
- **Argon2 for passwords, SHA-256 for codes.** Passwords are slow hashes. The 6-digit code is a short random value, so it is stored as a SHA-256 hex digest and compared in constant time. `login_challenges` never receives the plaintext code. `email_logs.verification_code` is the dev-only copy the UI and the test read.
- **JWT only after 2FA.** `POST /auth/login` returns a challenge id. `POST /auth/verify-2fa` checks unused, unexpired, and matching, then marks the row used and signs `sub`, `email`, `role`, and `exp`.
- **RBAC as extractors.** `AuthUser` rejects a missing or invalid bearer token with 401. `AdminUser` requires `role == "admin"` and returns 403 otherwise. Handlers stay free of that branching.
- **moka instead of Redis.** The per-user task list lives in `Arc<Cache<Uuid, CachedTasksPayload>>` on `AppState`. The first `GET /tasks/view-my-tasks` misses, stores the rows, and returns `cache.hit: false`. The next call hits. Assigning a task invalidates the new assignee and anyone who previously held those tasks, so the following read misses again.
- **Demo seed is idempotent.** `POST /seed/users` inserts `admin@example.com` and `jamesbond@example.com` only when the email is absent, and reports `created` per user.
- **The browser talks to Rust directly.** `frontend/src/lib/api.ts` is the only fetch layer. It attaches the bearer token from `localStorage` and surfaces `{ "error": "..." }`, including a visible 403 on the staff screen.
