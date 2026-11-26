/**
 * Centralised, validated application configuration.
 * All environment access happens here so the rest of the code base stays testable.
 */
import 'dotenv/config';

const bool = (value, fallback = false) =>
  value === undefined || value === '' ? fallback : String(value).toLowerCase() === 'true';

const list = (value, fallback = []) =>
  value ? value.split(',').map((item) => item.trim()).filter(Boolean) : fallback;

const pem = (value) => (value ? value.replace(/\\n/g, '\n') : undefined);

const required = (name) => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

export const config = {
  port: Number(process.env.PORT || 4000),
  corsOrigins: list(process.env.CORS_ORIGINS, ['http://localhost:5173']),

  db: {
    connectionString: required('DATABASE_URL'),
    ssl: bool(process.env.DATABASE_SSL),
  },

  auth: {
    username: required('AUTH_USERNAME'),
    password: required('AUTH_PASSWORD'),
    jwtSecret: required('JWT_SECRET'),
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  },

  kafka: {
    brokers: list(process.env.KAFKA_BROKERS, ['localhost:9092']),
    topic: process.env.KAFKA_TOPIC || 'inventory-events',
    groupId: process.env.KAFKA_GROUP_ID || 'inventory-consumer',
    clientId: process.env.KAFKA_CLIENT_ID || 'inventory-service',
    partitions: Number(process.env.KAFKA_TOPIC_PARTITIONS || 3),
    ssl: bool(process.env.KAFKA_SSL),
    // Optional PEM material for brokers that authenticate with TLS client certificates.
    // Newlines may be written as the two characters "\n" in single-line env values.
    sslCa: pem(process.env.KAFKA_SSL_CA),
    sslCert: pem(process.env.KAFKA_SSL_CERT),
    sslKey: pem(process.env.KAFKA_SSL_KEY),
    saslMechanism: process.env.KAFKA_SASL_MECHANISM || '',
    username: process.env.KAFKA_USERNAME || '',
    password: process.env.KAFKA_PASSWORD || '',
    consumerEnabled: bool(process.env.KAFKA_CONSUMER_ENABLED, true),
  },
};
