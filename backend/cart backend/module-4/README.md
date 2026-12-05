# Module 4: Cart, Orders & Test Payments

This module is self-contained and does not import or modify the Vite frontend.
It exposes Express routes under `/api/v1`.

## Run

```sh
cd "cart backend/module-4"
npm install
npm start
```

Set `DATABASE_URL` and `JWT_SECRET`. The module uses the shared Prisma client
from `backend/src/db/prisma.js` and the existing generated client. Generate the
client from `backend/prisma/schema.prisma` before starting; no schema changes
are required.

Authenticated routes accept an HS256 bearer token with an `id` (or `sub`) and
`role` claim. If mounting the router behind existing authentication, provide
`req.user` instead.

## Test

```sh
npm test
```
