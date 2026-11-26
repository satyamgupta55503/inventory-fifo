/**
 * FIFO (First-In, First-Out) costing - the core business logic.
 *
 * Purchases create inventory batches. A sale always consumes the oldest open
 * batch first, moving on to the next batch once the current one is exhausted.
 * Every consumed slice (batch, quantity, unit cost) is persisted so the cost
 * of each sale can be audited exactly.
 */
import { InsufficientStockError } from '../errors.js';

/** Rounds to 4 decimals, matching the NUMERIC(.., 4) columns. */
export const round4 = (value) => Math.round((value + Number.EPSILON) * 10000) / 10000;

/**
 * Pure FIFO allocation. Does not touch the database, which keeps it easy to reason about.
 *
 * @param {Array<{id: number, quantityRemaining: number, unitPrice: number}>} batches
 *        Open batches ordered oldest first.
 * @param {number} quantity Units to sell.
 * @param {string} productId Used only for error messages.
 * @returns {{allocations: Array<{batchId: number, quantity: number, unitCost: number, totalCost: number}>, totalCost: number}}
 * @throws {InsufficientStockError} when the batches cannot cover the quantity
 */
export function allocateFifo(batches, quantity, productId = 'product') {
  let remaining = quantity;
  const allocations = [];

  for (const batch of batches) {
    if (remaining === 0) break;

    const take = Math.min(batch.quantityRemaining, remaining);
    allocations.push({
      batchId: batch.id,
      quantity: take,
      unitCost: batch.unitPrice,
      totalCost: round4(take * batch.unitPrice),
    });
    remaining -= take;
  }

  if (remaining > 0) {
    const available = batches.reduce((sum, batch) => sum + batch.quantityRemaining, 0);
    throw new InsufficientStockError(productId, quantity, available);
  }

  const totalCost = round4(allocations.reduce((sum, item) => sum + item.totalCost, 0));
  return { allocations, totalCost };
}

/** Returns the internal id of a product, creating the product when it is new. */
async function ensureProduct(client, productId) {
  const { rows } = await client.query(
    `INSERT INTO products (product_id) VALUES ($1)
     ON CONFLICT (product_id) DO UPDATE SET product_id = EXCLUDED.product_id
     RETURNING id`,
    [productId],
  );
  return rows[0].id;
}

/**
 * Records a purchase as a new inventory batch.
 *
 * @param {import('pg').PoolClient} client Client inside an open transaction.
 * @param {{productId: string, quantity: number, unitPrice: number, timestamp: Date}} event
 */
export async function recordPurchase(client, event) {
  const productDbId = await ensureProduct(client, event.productId);

  const { rows } = await client.query(
    `INSERT INTO inventory_batches
       (product_id, quantity_received, quantity_remaining, unit_price, purchased_at)
     VALUES ($1, $2, $2, $3, $4)
     RETURNING id`,
    [productDbId, event.quantity, event.unitPrice, event.timestamp],
  );

  return {
    kind: 'purchase',
    productId: event.productId,
    quantity: event.quantity,
    unitPrice: event.unitPrice,
    totalCost: round4(event.quantity * event.unitPrice),
    batchId: rows[0].id,
    timestamp: event.timestamp,
  };
}

/**
 * Records a sale and costs it using FIFO.
 *
 * Open batches are locked (FOR UPDATE) so concurrent sales of the same product
 * are serialised and can never consume the same units twice.
 *
 * @param {import('pg').PoolClient} client Client inside an open transaction.
 * @param {{productId: string, quantity: number, timestamp: Date}} event
 */
export async function recordSale(client, event) {
  const productDbId = await ensureProduct(client, event.productId);

  const { rows: batchRows } = await client.query(
    `SELECT id, quantity_remaining, unit_price
       FROM inventory_batches
      WHERE product_id = $1 AND quantity_remaining > 0
      ORDER BY purchased_at ASC, id ASC
        FOR UPDATE`,
    [productDbId],
  );

  const batches = batchRows.map((row) => ({
    id: row.id,
    quantityRemaining: row.quantity_remaining,
    unitPrice: Number(row.unit_price),
  }));

  const { allocations, totalCost } = allocateFifo(batches, event.quantity, event.productId);

  const { rows: saleRows } = await client.query(
    `INSERT INTO sales (product_id, quantity, total_cost, sold_at)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [productDbId, event.quantity, totalCost, event.timestamp],
  );
  const saleId = saleRows[0].id;

  for (const slice of allocations) {
    await client.query(
      `INSERT INTO sale_batch_allocations (sale_id, batch_id, quantity, unit_cost, total_cost)
       VALUES ($1, $2, $3, $4, $5)`,
      [saleId, slice.batchId, slice.quantity, slice.unitCost, slice.totalCost],
    );
    await client.query(
      `UPDATE inventory_batches
          SET quantity_remaining = quantity_remaining - $2
        WHERE id = $1`,
      [slice.batchId, slice.quantity],
    );
  }

  return {
    kind: 'sale',
    productId: event.productId,
    quantity: event.quantity,
    totalCost,
    unitCost: round4(totalCost / event.quantity),
    saleId,
    allocations,
    timestamp: event.timestamp,
  };
}
