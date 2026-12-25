# Architecture

One Node.js (Express) deployable with separate modules, PostgreSQL on Neon.

```mermaid
flowchart LR
  C[Customer] -->|orders, SSE tracking| API
  R[Restaurant] -->|status| API
  D[Rider] -->|location, accept| API
  P[Payment provider] -->|signed webhook| API
  API[Express API] --> DB[(PostgreSQL)]
  W[Dispatch worker, every 2s] --> DB
  API -->|support questions| AI[Groq LLM]
```

## Modules
`auth`, `orders`, `riders`, `dispatch`, `payments`, `track`, `support`, `eval`, `docs`

## Data model
- `users`: id, email, password_hash, role, lat, lng
- `orders`: id, customer_id, restaurant_id, rider_id, total, status, paid, idem_key, drop_lat, drop_lng, created_at
- `riders`: id, lat, lng, capacity, last_seen
- `offers`: id, order_id, rider_id, status, expires_at
- `payment_events`: id

## How double assignment is prevented
Dispatch and accept run in a transaction holding one PostgreSQL advisory lock, so only one runs at a time. The order update also requires `rider_id IS NULL`. Pending offers count towards rider capacity.

## Late accept
Offers expire after 30 seconds. A late accept gets 409 and the order is offered to another rider.

## Idempotency
`UNIQUE (customer_id, idem_key)` for orders; `payment_events.id` for webhooks.

## Trade-offs and limits
- The orders table acts as the queue, polled by a timer. A real queue would be better at higher load.
- One global lock is simple and safe but limits throughput.
- Location pings update one row per rider. Redis GEO would scale better.
- Riders silent for 60 seconds are skipped by dispatch.
- SSE polls the database every 2 seconds per client.