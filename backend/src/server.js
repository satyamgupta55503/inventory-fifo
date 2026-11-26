/** Process entry point: migrates the schema, starts the API and the Kafka consumer. */
import { createApp } from './app.js';
import { config } from './config.js';
import { pool } from './db/pool.js';
import { migrate } from './db/migrate.js';
import { disconnectProducer } from './kafka/client.js';
import { startConsumer, stopConsumer } from './kafka/consumer.js';

async function main() {
  await migrate();

  const server = createApp().listen(config.port, () => {
    console.log(`[http] API listening on port ${config.port}`);
  });

  if (config.kafka.consumerEnabled) {
    // A broker outage must not take the HTTP API down; log and keep serving reads.
    startConsumer().catch((error) => console.error('[kafka] consumer failed to start:', error));
  }

  const shutdown = async (signal) => {
    console.log(`[app] ${signal} received, shutting down`);
    server.close();
    await Promise.allSettled([stopConsumer(), disconnectProducer(), pool.end()]);
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((error) => {
  console.error('[app] fatal startup error:', error);
  process.exit(1);
});
