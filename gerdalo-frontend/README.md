# Gerdalo Frontend

Next.js frontend for the Gerdalo website boilerplate.

## Quick start

```bash
cd gerdalo-frontend
cp .env.example .env.local
npm install
npm run dev
```

App runs at **http://localhost:3000**.

## Environment

| Variable | Description |
|----------|-------------|
| `NEXT_PUBLIC_API_URL` | Backend API origin (e.g. `http://localhost:8000/api`) |
| `NEXT_PUBLIC_APP_URL` | Public site origin (e.g. `http://localhost:3000`) |

## Scripts

- `npm run dev` — development server
- `npm run build` — production build
- `npm run start` — serve production build
- `npm run lint` — ESLint

## Locales

Persian (`fa`, default) and English (`en`) via next-intl. Dictionaries live under `src/dictionaries/{fa,en}/`.

## Panel

Website dashboard routes are under `/grdl-pnl/`.
