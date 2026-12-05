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

1. Copy `.env.example` to `.env`. Set `DATABASE_URL`, `DIRECT_URL`, distinct 64-byte hex values for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`, and Gmail App Password settings (`SMTP_USER`, `SMTP_PASS`, and `EMAIL_FROM`). Keep `.env` private and never commit it. For offline development, set `USE_MOCK_OTP=true`; OTP requests then return the configured `MOCK_OTP_CODE`.
2. Install dependencies with `npm install`.
3. Apply the additive OTP email-column migration with `npx prisma migrate deploy`.
4. Generate the Prisma client with `npx prisma generate`.
5. Start the API with `npm run dev`.

The API listens on port `5000` by default. Auth, consent, artisan, and catalog routes are mounted under `/api/v1`.

## Authentication

The current backend implementation uses email OTP with a short-lived access token and a refresh token in HTTP-only cookies. See the auth section of the root `api.md` for the request and response details. The broader product requirements currently describe phone OTP for artisans, so the channel needs a product decision before deployment.

The phone-OTP development bypass mentioned in older setup notes is not part of the current middleware. Use mock email OTP for local auth testing instead.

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
