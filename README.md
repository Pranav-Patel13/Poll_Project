# QuickPoll

A minimal anonymous poll app with real-time results, OG share preview, QR code, and expiry.

## Run (dev)

- Backend
  - Open a terminal:
  - `cd server`
  - `npm install`
  - Set in dev:
    - Windows PowerShell: `$env:FRONTEND_BASE_URL='http://localhost:5173' ; $env:PUBLIC_BASE_URL='http://localhost:4000'`
  - `npm run build && npm start`
  - Server on http://localhost:4000
  - Health: http://localhost:4000/health

- Frontend
  - Open another terminal:
  - `cd Poll_Project`
  - `npm install`
  - `npm run dev`
  - App on http://localhost:5173

During development, use the app UI at http://localhost:5173.
Share links returned by the API point to the backend OG route `/s/:id` which redirects to `${FRONTEND_BASE_URL}/poll/:id` and carries OG tags so mobile apps show previews correctly.

## Features
- Create poll with question (<=120 chars), 2–4 options, 24h default expiry
- Quick-create: single options field split by `| , ;` or newline
- Share URL with OG preview: `GET /s/:id`
- QR code: `GET /api/polls/:id/qr`
- Anonymous, one-vote: token cookie + UA/IP hashes + idempotency
- Real-time results via SSE: `GET /api/polls/:id/sse`
- Hide-until-voted toggle via `?hide=1`
- Auto insight (>=20 votes): `GET /api/polls/:id/insight`
- Expiry enforcement and late vote error (410)

## API
- `POST /api/polls` { question, options: string[] | ["A|B|C"], expiryHours? }
- `GET /api/polls/:id`
- `POST /api/polls/:id/votes` { optionIndex } with `Idempotency-Key` header
- `GET /api/polls/:id/qr`
- `GET /api/polls/:id/sse`
- `GET /api/polls/:id/insight`

## Build (prod)
- Backend: `cd server && npm run build && npm start`
- Frontend: `cd Poll_Project && npm run build`

> Note: For a single-host deploy, serve the frontend build via a static server or behind a reverse proxy; share links will continue to resolve via `/s/:id`.

