# Aether Calendar

Aether Calendar — a calendar and scheduling app with a mobile front end and a
PostgreSQL backend.

## Structure

- `artifacts/mobile/` — the mobile front end
- `artifacts/api-server/` — the backend API
- `lib/` — shared workspace packages

## Stack

- pnpm workspaces, Node.js, TypeScript
- API: Express · DB: PostgreSQL + Drizzle ORM · Validation: Zod

## Run

```bash
pnpm --filter @workspace/api-server run dev   # API server (port 5000)
pnpm run typecheck
pnpm run build
```

Required env: `DATABASE_URL` (Postgres).

## Vanguard Arts

Aether Calendar is made by **Vanguard Arts SRL**.

- **Website:** https://vanguardarts.vip/
- **Contact and support:** https://vanguardarts.vip/contact
