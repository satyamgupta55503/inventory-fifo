/**
 * Validation and normalisation of inbound `inventory-events` messages.
 *
 * Contract:
 * {
 *   "product_id": "PRD001",
 *   "event_type": "purchase" | "sale",
 *   "quantity": 50,                    // positive integer
 *   "unit_price": 100.0,               // required for purchase, ignored for sale
 *   "timestamp": "2025-07-12T10:00:00Z"
 * }
 */
import { ValidationError } from '../errors.js';

export const EVENT_TYPES = Object.freeze({ PURCHASE: 'purchase', SALE: 'sale' });

/**
 * Parses the raw Kafka message value and returns a normalised event.
 *
 * @param {Buffer|string|null} raw
 * @returns {{productId: string, type: 'purchase'|'sale', quantity: number, unitPrice: number|null, timestamp: Date}}
 * @throws {ValidationError} when the payload is malformed
 */
export function parseInventoryEvent(raw) {
  let body;
  try {
    body = JSON.parse(raw?.toString() ?? '');
  } catch {
    throw new ValidationError('Message is not valid JSON');
  }

  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new ValidationError('Message must be a JSON object');
  }

  const productId = typeof body.product_id === 'string' ? body.product_id.trim() : '';
  if (!productId || productId.length > 64) {
    throw new ValidationError('product_id must be a non-empty string (max 64 chars)');
  }

  const type = body.event_type;
  if (!Object.values(EVENT_TYPES).includes(type)) {
    throw new ValidationError('event_type must be "purchase" or "sale"');
  }

  if (!Number.isInteger(body.quantity) || body.quantity <= 0) {
    throw new ValidationError('quantity must be a positive integer');
  }

  let unitPrice = null;
  if (type === EVENT_TYPES.PURCHASE) {
    if (typeof body.unit_price !== 'number' || !Number.isFinite(body.unit_price) || body.unit_price < 0) {
      throw new ValidationError('unit_price must be a non-negative number for purchases');
    }
    unitPrice = body.unit_price;
  }

  const timestamp = new Date(body.timestamp);
  if (typeof body.timestamp !== 'string' || Number.isNaN(timestamp.getTime())) {
    throw new ValidationError('timestamp must be a valid ISO-8601 string');
  }

  return { productId, type, quantity: body.quantity, unitPrice, timestamp };
}
