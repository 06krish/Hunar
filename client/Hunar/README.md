# Hunar frontend

## Run locally

Install dependencies with `npm install`. Copy `.env.example` to `.env` and set
`VITE_API_PROXY_TARGET` to the backend origin. Start the frontend with `npm run dev`
and open the URL printed by Vite.

The app uses the backend API under `/api/v1`. Email OTP endpoints and signup
settings are configured in `src/config/auth.js` and can be overridden with the
`VITE_*` variables in `.env.example`.

## Validation

- `npm test` runs the frontend unit tests.
- `npm run build` creates the production build.
- `npm run lint` runs ESLint.
