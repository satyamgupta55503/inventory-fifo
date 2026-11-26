/**
 * Kafka simulator: publishes dummy purchase/sale events to the inventory topic.
 *
 * Usage:
 *   npm run simulate                 # 8 events
 *   npm run simulate -- --count 10   # custom amount
 *   npm run simulate -- --file events.json   # replay a JSON array of events
 *
 * The script needs only the Kafka settings (KAFKA_* variables). Because it has
 * no database access it starts with an empty stock assumption, so the first
 * events of an empty system are purchases. Use the dashboard button when the
 * stock is already populated.
 */
import { readFile } from 'node:fs/promises';

// The Kafka config module requires these to exist; the simulator never uses them.
process.env.DATABASE_URL ??= 'unused';
process.env.AUTH_USERNAME ??= 'unused';
process.env.AUTH_PASSWORD ??= 'unused';
process.env.JWT_SECRET ??= 'unused';

const { config } = await import('../src/config.js');
const { ensureTopic, publishEvents, disconnectProducer } = await import('../src/kafka/client.js');
const { generateEvents } = await import('../src/kafka/eventGenerator.js');

function readArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--count') args.count = Number(argv[++i]);
    if (argv[i] === '--file') args.file = argv[++i];
  }
  return args;
}

async function main() {
  const { count = 8, file } = readArgs(process.argv.slice(2));

  const events = file
    ? JSON.parse(await readFile(file, 'utf8'))
    : generateEvents(count);

  await ensureTopic();
  await publishEvents(events);

  console.log(`Published ${events.length} event(s) to "${config.kafka.topic}":`);
  for (const event of events) console.log(' ', JSON.stringify(event));
}

main()
  .catch((error) => {
    console.error('Simulator failed:', error.message);
    process.exitCode = 1;
  })
  .finally(() => disconnectProducer());
