/**
 * Applies a Kafka message to the database exactly once.
 *
 * Delivery from Kafka is at-least-once, so each (topic, partition, offset) is
 * stored in processed_events inside the same transaction as the business write.
 * A redelivered message hits the primary key and is skipped.
 */
import { pool, withTransaction } from '../db/pool.js';
import { DomainError } from '../errors.js';
import { EVENT_TYPES, parseInventoryEvent } from '../events/validator.js';
import { recordPurchase, recordSale } from './fifoService.js';

/**
 * @param {{topic: string, partition: number, message: {offset: string, value: Buffer|null}}} input
 * @returns {Promise<object|null>} The applied result, or null when skipped/rejected.
 */
export async function processMessage({ topic, partition, message }) {
  const offset = message.offset;

  try {
    const event = parseInventoryEvent(message.value);

    return await withTransaction(async (client) => {
      const { rowCount } = await client.query(
        `INSERT INTO processed_events (topic, kafka_partition, kafka_offset)
         VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING`,
        [topic, partition, offset],
      );
      if (rowCount === 0) return null; // already applied

      return event.type === EVENT_TYPES.PURCHASE
        ? recordPurchase(client, event)
        : recordSale(client, event);
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error; // infrastructure error: let Kafka retry

    await pool.query(
      `INSERT INTO failed_events (topic, kafka_partition, kafka_offset, payload, reason)
       VALUES ($1, $2, $3, $4, $5)`,
      [topic, partition, offset, message.value?.toString() ?? null, error.message],
    );
    console.warn(`[consumer] rejected ${topic}[${partition}]@${offset}: ${error.message}`);
    return null;
  }
}
