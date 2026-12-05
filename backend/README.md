# Hunar backend

The backend uses Node.js, Express, PostgreSQL, and Prisma. Feature endpoints are split into route files so the team can work on one module at a time.

Module 2 uses the existing Prisma models for `regions`, `crafts`, `artisan_profiles`, and `artisan_groups`; its task brief says to leave the database schema unchanged.

## Structure

```text
src/
  db/
    prisma.js             # Shared Prisma client
  middleware/
    auth.js               # JWT authentication and role checks
  routes/
    catalog.js            # Public regions and crafts
    artisans.js           # Artisan profiles, storefronts, and groups
  server.js               # Express app setup and route mounting
prisma/
  schema.prisma           # Database models
```

## Run locally

1. Copy `.env.example` to `.env` and set `DATABASE_URL`, `DIRECT_URL`, and `JWT_SECRET`.
2. Install dependencies with `npm install`.
3. Generate the Prisma client with `npx prisma generate`.
4. Start the API with `npm run dev`.

The API listens on port `5000` by default. The artisan and catalog routes are mounted under `/api/v1`.

For local Postman testing before JWT endpoints are implemented, set `DEV_AUTH_BYPASS=true` and `DEV_AUTH_USER_ID` to an existing active user UUID in `.env`. The user's database role is still enforced. This bypass is ignored when `NODE_ENV=production`; keep it disabled outside local development.

## Module 2 routes

- `GET /api/v1/regions`
- `GET /api/v1/crafts?region_id=<uuid>`
- `GET /api/v1/artisans?region_id=<uuid>&craft_id=<uuid>&featured=true&limit=12&offset=0`
- `GET /api/v1/artisans/featured?limit=12&offset=0`
- `GET /api/v1/artisans/:slug`
- `GET /api/v1/artisans/:slug/products?limit=12&offset=0`
- `POST /api/v1/artisans/profile`
- `PATCH /api/v1/artisans/profile/:id`
- `POST /api/v1/groups`
- `GET /api/v1/groups/mine`
- `POST /api/v1/groups/:id/artisans`
