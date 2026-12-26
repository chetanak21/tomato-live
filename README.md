# Tomato Live

Order dispatch and live tracking backend (Node.js, Express, PostgreSQL on Neon).

- Live: https://tomato-live-i4b3.onrender.com
- API docs: https://tomato-live-i4b3.onrender.com/docs
- Free hosting: the first request after idle time can take about a minute.

## Setup
1. `npm install`
2. Copy `.env.example` to `.env` and fill in the values
3. `node server.js`

## Tests
- `node test-rules.js`: state machine, idempotency, forged webhook, roles
- `node test-flow.js`: order to delivery (set `URL` inside the file)
- `node simulator.js 100 200`: 100 moving riders, 200 orders. Last run: 200/200 assigned, 0 double assignments, max 2 per rider

## Test logins (password: test123)
| Role | Email |
|---|---|
| customer | test@test.com |
| restaurant | hotel@test.com |
| rider | rider@test.com |

The admin account is created from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Ops delay list: `GET /api/admin/delays`.

## Feature status
| Item | Status |
|---|---|
| M1 Auth and roles | Done |
| M2 State machine, idempotency | Done |
| M3 Rider locations | Done with one PostgreSQL row per rider (no Redis/PostGIS) |
| M4 Dispatch | Done, checked with the simulator |
| M5 Live tracking (SSE) | Done; ETA uses straight-line distance at 25 km/h |
| M6 Payment webhook | Done |
| M7 AI support | Done (Groq tool calling) |
| G1 Race tests | Partial: the simulator checks double assignment and capacity |
| G2 Simulator | Done |
| Bonus | Not done |

## Tracking
`GET /api/orders/:id/track` with a customer Bearer token. Server-Sent Events, one update every 2 seconds.

## AI usage log
I used Claude to write most of the code, explain the steps and debug errors. I ran, tested and deployed it myself.