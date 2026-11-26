/**
 * Business-rule violation. These are not retried: the offending event is
 * written to failed_events and processing continues with the next message.
 */
export class DomainError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DomainError';
  }
}

/** Raised when a sale requests more units than the open batches hold. */
export class InsufficientStockError extends DomainError {
  constructor(productId, requested, available) {
    super(
      `Insufficient stock for ${productId}: requested ${requested}, available ${available}`,
    );
    this.name = 'InsufficientStockError';
  }
}

/** Raised when an inbound message does not match the event contract. */
export class ValidationError extends DomainError {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
  }
}

/** HTTP-facing error carrying a status code. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
