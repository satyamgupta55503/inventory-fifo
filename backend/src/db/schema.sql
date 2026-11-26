-- Inventory (FIFO) schema. Safe to run multiple times.

-- Catalogue of products. Rows are created automatically on first purchase.
CREATE TABLE IF NOT EXISTS products (
  id          SERIAL PRIMARY KEY,
  product_id  VARCHAR(64) NOT NULL UNIQUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One row per purchase. quantity_remaining is decremented as sales consume the batch.
CREATE TABLE IF NOT EXISTS inventory_batches (
  id                 BIGSERIAL PRIMARY KEY,
  product_id         INTEGER NOT NULL REFERENCES products (id),
  quantity_received  INTEGER NOT NULL CHECK (quantity_received > 0),
  quantity_remaining INTEGER NOT NULL CHECK (quantity_remaining >= 0),
  unit_price         NUMERIC(14, 4) NOT NULL CHECK (unit_price >= 0),
  purchased_at       TIMESTAMPTZ NOT NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (quantity_remaining <= quantity_received)
);

-- Partial index keeps the FIFO lookup (oldest open batch first) fast.
CREATE INDEX IF NOT EXISTS idx_batches_fifo
  ON inventory_batches (product_id, purchased_at, id)
  WHERE quantity_remaining > 0;

-- One row per sale. total_cost is the FIFO cost of goods sold.
CREATE TABLE IF NOT EXISTS sales (
  id          BIGSERIAL PRIMARY KEY,
  product_id  INTEGER NOT NULL REFERENCES products (id),
  quantity    INTEGER NOT NULL CHECK (quantity > 0),
  total_cost  NUMERIC(16, 4) NOT NULL CHECK (total_cost >= 0),
  sold_at     TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sales_sold_at ON sales (sold_at DESC);

-- Exact slice of every batch consumed by a sale (quantity and cost per batch).
CREATE TABLE IF NOT EXISTS sale_batch_allocations (
  id          BIGSERIAL PRIMARY KEY,
  sale_id     BIGINT NOT NULL REFERENCES sales (id) ON DELETE CASCADE,
  batch_id    BIGINT NOT NULL REFERENCES inventory_batches (id),
  quantity    INTEGER NOT NULL CHECK (quantity > 0),
  unit_cost   NUMERIC(14, 4) NOT NULL,
  total_cost  NUMERIC(16, 4) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_allocations_sale ON sale_batch_allocations (sale_id);

-- Idempotency guard: a Kafka message (topic, partition, offset) is applied at most once.
CREATE TABLE IF NOT EXISTS processed_events (
  topic         VARCHAR(255) NOT NULL,
  kafka_partition INTEGER NOT NULL,
  kafka_offset  BIGINT NOT NULL,
  processed_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (topic, kafka_partition, kafka_offset)
);

-- Messages that could not be applied (invalid payload, insufficient stock...).
CREATE TABLE IF NOT EXISTS failed_events (
  id          BIGSERIAL PRIMARY KEY,
  topic       VARCHAR(255) NOT NULL,
  kafka_partition INTEGER NOT NULL,
  kafka_offset BIGINT NOT NULL,
  payload     TEXT,
  reason      TEXT NOT NULL,
  failed_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
