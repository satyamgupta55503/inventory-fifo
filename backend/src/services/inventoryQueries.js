/**
 * Read models used by the dashboard: stock overview and transaction ledger.
 */
import { pool } from '../db/pool.js';
import { round4 } from './fifoService.js';

/**
 * Stock per product, valued on the batches that are still unsold.
 *
 * @returns {Promise<Array<{productId: string, quantity: number, totalCost: number, averageCost: number}>>}
 */
export async function getStockOverview() {
  const { rows } = await pool.query(
    `SELECT p.product_id,
            COALESCE(SUM(b.quantity_remaining), 0)::int AS quantity,
            COALESCE(SUM(b.quantity_remaining * b.unit_price), 0) AS total_cost
       FROM products p
       LEFT JOIN inventory_batches b ON b.product_id = p.id
      GROUP BY p.id
      ORDER BY p.product_id`,
  );

  return rows.map((row) => {
    const totalCost = Number(row.total_cost);
    return {
      productId: row.product_id,
      quantity: row.quantity,
      totalCost: round4(totalCost),
      averageCost: row.quantity > 0 ? round4(totalCost / row.quantity) : 0,
    };
  });
}

/** Current quantity per product id, used to build consistent simulator events. */
export async function getStockMap() {
  const stock = await getStockOverview();
  return Object.fromEntries(stock.map((item) => [item.productId, item.quantity]));
}

/**
 * Purchases and sales merged into one time-ordered list (newest first).
 * Sales include the batch slices that FIFO consumed.
 *
 * @param {{limit?: number, productId?: string}} options
 */
export async function getLedger({ limit = 100, productId = null } = {}) {
  const { rows } = await pool.query(
    `SELECT * FROM (
        SELECT 'purchase' AS type,
               b.id,
               p.product_id,
               b.quantity_received AS quantity,
               b.unit_price AS unit_cost,
               b.quantity_received * b.unit_price AS total_cost,
               b.purchased_at AS occurred_at,
               NULL::json AS allocations
          FROM inventory_batches b
          JOIN products p ON p.id = b.product_id
         WHERE ($2::text IS NULL OR p.product_id = $2)
        UNION ALL
        SELECT 'sale' AS type,
               s.id,
               p.product_id,
               s.quantity,
               s.total_cost / s.quantity AS unit_cost,
               s.total_cost,
               s.sold_at AS occurred_at,
               (SELECT json_agg(json_build_object(
                          'batchId', a.batch_id,
                          'quantity', a.quantity,
                          'unitCost', a.unit_cost,
                          'totalCost', a.total_cost) ORDER BY a.id)
                  FROM sale_batch_allocations a
                 WHERE a.sale_id = s.id) AS allocations
          FROM sales s
          JOIN products p ON p.id = s.product_id
         WHERE ($2::text IS NULL OR p.product_id = $2)
      ) ledger
      ORDER BY occurred_at DESC, type, id DESC
      LIMIT $1`,
    [limit, productId],
  );

  return rows.map((row) => ({
    type: row.type,
    id: row.id,
    productId: row.product_id,
    quantity: row.quantity,
    unitCost: round4(Number(row.unit_cost)),
    totalCost: round4(Number(row.total_cost)),
    occurredAt: row.occurred_at,
    allocations: row.allocations ?? [],
  }));
}
