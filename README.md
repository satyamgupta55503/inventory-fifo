# Inventory Management System (FIFO) - Real-Time Ingestion & Live Dashboard

Inventory events flow through Kafka into PostgreSQL, where stock is costed with the
FIFO method. A React dashboard shows stock, the transaction ledger and updates live.

## Links

| Item | URL |
| --- | --- |
| Frontend | https://inventory-fifo-sooty.vercel.app |
| Backend API | https://inventory-fifo-fk7w.onrender.com (health check: `/health`) |
| Login | Shared in the submission email |

The backend runs on a free Render instance, so the first request after a period of
inactivity can take up to a minute while the service wakes up.

## Architecture

```
 Simulator script / dashboard button
              |  (JSON events, key = product_id)
              v
   Kafka topic: inventory-events
              |
              v
   Consumer (Node.js)  --->  PostgreSQL (batches, sales, allocations)
              |                         ^
              | in-process event        | queries
              v                         |
   Express API  -- Server-Sent Events --+--> React dashboard
```

- **Backend:** Node.js, Express, `kafkajs`, `pg`
- **Database:** PostgreSQL
- **Messaging:** Apache Kafka compatible (Redpanda locally, Redpanda Cloud / Confluent Cloud when deployed)
- **Frontend:** React (Vite)

## FIFO logic in brief

1. **Purchase:** each purchase event creates a row in `inventory_batches` with its
   quantity, unit price and timestamp.
2. **Sale:** the sale locks the product's open batches (`FOR UPDATE`) ordered by
   `purchased_at, id` and consumes the oldest first. When a batch is exhausted, the
   next batch is used. The cost of the sale is the sum of `quantity x batch unit price`
   for each slice consumed.
3. **Audit trail:** every slice is stored in `sale_batch_allocations`
   (sale, batch, quantity, unit cost), so the cost of each sale can be reproduced exactly.
4. **Valuation:** stock value is the sum of `quantity_remaining x unit_price` over open
   batches. Average cost is value divided by quantity on hand.

Example: batches of 50 @ 100 and 30 @ 110, then a sale of 70.
Cost = 50 x 100 + 20 x 110 = **7,200**. Remaining stock is 10 units @ 110 = 1,100.

Reliability rules:

- The product id is the Kafka message key, so events of one product stay ordered.
- Each `(topic, partition, offset)` is recorded in `processed_events` in the same
  transaction as the business write, so redelivered messages are applied once.
- Invalid messages and sales exceeding stock are not applied. They are stored in
  `failed_events` with the reason, and the consumer continues.

## Data model

`products`, `inventory_batches`, `sales`, `sale_batch_allocations`, `processed_events`,
`failed_events`. See [`backend/src/db/schema.sql`](backend/src/db/schema.sql). The schema is
applied automatically when the backend starts.

## Event contract (`inventory-events`)

```json
{
  "product_id": "PRD001",
  "event_type": "purchase",
  "quantity": 50,
  "unit_price": 100.0,
  "timestamp": "2025-07-12T10:00:00Z"
}
```

`unit_price` is required for `purchase` and ignored for `sale`.

## API

All `/api/inventory/*` routes require `Authorization: Bearer <token>`.

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/auth/login` | Body `{ username, password }`, returns `{ token }` |
| GET | `/api/inventory/stock` | Quantity, total cost and average cost per product |
| GET | `/api/inventory/ledger?limit=100&productId=` | Purchases and sales, newest first, with FIFO breakdown |
| POST | `/api/inventory/simulate` | Body `{ count }`, publishes dummy events to Kafka |
| GET | `/api/inventory/stream?token=` | Server-Sent Events, one message per applied transaction |
| GET | `/health` | Liveness probe |

## Run locally

Requirements: Node.js 18+, and either Docker or your own PostgreSQL and Kafka.

```bash
# 1. Start PostgreSQL and Redpanda
docker compose up -d

# 2. Backend
cd backend
cp .env.example .env        # adjust values if needed
npm install
npm run dev                  # applies the schema, starts API + consumer on :4000

# 3. Frontend (new terminal)
cd frontend
cp .env.example .env
npm install
npm run dev                  # http://localhost:5173
```

Sign in with `AUTH_USERNAME` / `AUTH_PASSWORD` from `backend/.env`.

### Run the Kafka producer (simulator) locally

```bash
cd backend
npm run simulate                       # 8 random events
npm run simulate -- --count 10         # custom amount
npm run simulate -- --file events.json # replay a JSON array of events
```

The simulator uses the `KAFKA_*` variables from `backend/.env`. The dashboard also has a
**Simulate Kafka events** button that does the same through the API.

## Deployment

- **Kafka:** create a Redpanda Cloud (Serverless) or Confluent Cloud cluster and a topic
  `inventory-events`. Set `KAFKA_BROKERS`, `KAFKA_SSL=true`, `KAFKA_SASL_MECHANISM`
  (`plain`, `scram-sha-256` or `scram-sha-512`), `KAFKA_USERNAME` and `KAFKA_PASSWORD`.
- **Backend (Render / Railway):** root directory `backend`, build `npm install`,
  start `npm start`. Add a managed PostgreSQL, set `DATABASE_URL` and `DATABASE_SSL=true`,
  the Kafka variables, `AUTH_*`, `JWT_SECRET` and `CORS_ORIGINS=<frontend URL>`.
- **Frontend (Vercel / Render Static Site):** root directory `frontend`, build
  `npm run build`, output `dist`, environment variable `VITE_API_URL=<backend URL>`.

## Project structure

```
backend/
  scripts/simulator.js        Kafka producer CLI
  src/
    config.js                 Environment configuration
    db/                       Pool, transaction helper, schema, migration
    events/                   Event validation and in-process bus
    kafka/                    Client, consumer, event generator
    services/                 FIFO logic, event processor, read queries
    routes/ middleware/       HTTP layer
frontend/
  src/                        React app (api client, hook, components)
```
