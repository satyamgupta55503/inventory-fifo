/**
 * Shared Kafka client, topic bootstrap and a lazily created producer.
 * Works with a local broker as well as managed Redpanda / Confluent Cloud (SASL over TLS).
 */
import { Kafka, logLevel } from 'kafkajs';
import { config } from '../config.js';

const { brokers, clientId, ssl, saslMechanism, username, password, sslCa, sslCert, sslKey } =
  config.kafka;

/** TLS options: plain TLS, or TLS with a custom CA and client certificate when provided. */
const tlsOptions = !ssl
  ? false
  : sslCa || sslCert || sslKey
    ? { ca: sslCa ? [sslCa] : undefined, cert: sslCert, key: sslKey }
    : true;

export const kafka = new Kafka({
  clientId,
  brokers,
  ssl: tlsOptions,
  logLevel: logLevel.WARN,
  ...(saslMechanism && { sasl: { mechanism: saslMechanism, username, password } }),
});

/**
 * Creates the inventory topic when it is missing. Managed clusters may forbid
 * topic creation for the API key; that case is tolerated because the topic is
 * then expected to exist already.
 */
export async function ensureTopic() {
  const admin = kafka.admin();
  try {
    await admin.connect();
    const created = await admin.createTopics({
      waitForLeaders: true,
      topics: [{ topic: config.kafka.topic, numPartitions: config.kafka.partitions }],
    });
    if (created) console.log(`[kafka] created topic "${config.kafka.topic}"`);
  } catch (error) {
    console.warn(`[kafka] could not verify topic "${config.kafka.topic}": ${error.message}`);
  } finally {
    await admin.disconnect().catch(() => {});
  }
}

let producer;

/** Returns a connected, process-wide producer. */
export async function getProducer() {
  if (!producer) {
    producer = kafka.producer({ allowAutoTopicCreation: false });
    await producer.connect();
  }
  return producer;
}

export async function disconnectProducer() {
  if (producer) {
    await producer.disconnect();
    producer = undefined;
  }
}

/**
 * Publishes events to the inventory topic. The product id is the message key,
 * so all events of one product land on the same partition and keep their order.
 *
 * @param {Array<object>} events Events following the inventory-events contract.
 */
export async function publishEvents(events) {
  const instance = await getProducer();
  await instance.send({
    topic: config.kafka.topic,
    messages: events.map((event) => ({
      key: event.product_id,
      value: JSON.stringify(event),
    })),
  });
}
