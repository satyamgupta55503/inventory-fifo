/**
 * Generates realistic dummy purchase/sale events for demos.
 * Shared by the HTTP simulator endpoint and the CLI simulator script.
 */

export const DEMO_PRODUCTS = ['PRD001', 'PRD002', 'PRD003', 'PRD004'];

const randomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

/**
 * Builds a sequence of events that is internally consistent: a sale is only
 * generated when the simulated stock can cover it, so the consumer does not
 * reject the batch for insufficient stock.
 *
 * @param {number} count Number of events to create.
 * @param {Record<string, number>} [currentStock] Known stock per product id.
 * @returns {Array<object>} Events following the inventory-events contract.
 */
export function generateEvents(count, currentStock = {}) {
  const stock = Object.fromEntries(DEMO_PRODUCTS.map((id) => [id, currentStock[id] ?? 0]));
  const events = [];
  const start = Date.now() - count * 1000;

  for (let index = 0; index < count; index += 1) {
    const productId = DEMO_PRODUCTS[randomInt(0, DEMO_PRODUCTS.length - 1)];
    const timestamp = new Date(start + index * 1000).toISOString();
    const canSell = stock[productId] >= 5;

    if (!canSell || Math.random() < 0.55) {
      const quantity = randomInt(20, 80);
      // Prices drift between purchases so FIFO costs differ from batch to batch.
      const unitPrice = Number((randomInt(80, 140) + Math.random()).toFixed(2));
      stock[productId] += quantity;
      events.push({
        product_id: productId,
        event_type: 'purchase',
        quantity,
        unit_price: unitPrice,
        timestamp,
      });
    } else {
      const quantity = randomInt(1, Math.min(stock[productId], 60));
      stock[productId] -= quantity;
      events.push({ product_id: productId, event_type: 'sale', quantity, timestamp });
    }
  }

  return events;
}
