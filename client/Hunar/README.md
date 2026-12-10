# Hunar frontend

## Run locally

Install dependencies with `npm install`, start the backend, then start the
frontend with `npm run dev` and open the URL printed by Vite. The development
server proxies `/api` to `http://127.0.0.1:5000` by default. Set
`VITE_API_PROXY_TARGET` in `.env` only when the backend uses a different origin.

The app uses the backend API under `/api/v1`. Email OTP endpoints and signup
settings are configured in `src/config/auth.js` and can be overridden with the
`VITE_*` variables in `.env.example`.

## Validation

- `npm test` runs the frontend unit tests.
- `npm run build` creates the production build.
- `npm run lint` runs ESLint.
