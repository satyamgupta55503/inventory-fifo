/**
 * Kafka consumer for the `inventory-events` topic.
 * Each message is applied to PostgreSQL and then announced on the in-process bus.
 */
import { config } from '../config.js';
import { INVENTORY_UPDATED, inventoryBus } from '../events/bus.js';
import { processMessage } from '../services/eventProcessor.js';
import { ensureTopic, kafka } from './client.js';

let consumer;

export async function startConsumer() {
  await ensureTopic();

  consumer = kafka.consumer({ groupId: config.kafka.groupId });
  await consumer.connect();
  await consumer.subscribe({ topic: config.kafka.topic, fromBeginning: true });

  await consumer.run({
    eachMessage: async ({ topic, partition, message }) => {
      const result = await processMessage({ topic, partition, message });
      if (result) inventoryBus.emit(INVENTORY_UPDATED, result);
    },
  });

  console.log(
    `[kafka] consumer running (topic=${config.kafka.topic}, group=${config.kafka.groupId})`,
  );
}

export async function stopConsumer() {
  if (consumer) {
    await consumer.disconnect();
    consumer = undefined;
  }
}
