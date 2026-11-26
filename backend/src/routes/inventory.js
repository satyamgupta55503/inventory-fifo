import { Router } from 'express';
import { INVENTORY_UPDATED, inventoryBus } from '../events/bus.js';
import { getLedger, getStockMap, getStockOverview } from '../services/inventoryQueries.js';
import { generateEvents } from '../kafka/eventGenerator.js';
import { publishEvents } from '../kafka/client.js';
import { HttpError } from '../errors.js';

const router = Router();

const wrap = (handler) => (req, res, next) => handler(req, res).catch(next);

/** GET /api/inventory/stock - quantity, inventory value and average cost per product. */
router.get(
  '/stock',
  wrap(async (_req, res) => {
    res.json(await getStockOverview());
  }),
);

/** GET /api/inventory/ledger?limit=100&productId=PRD001 - purchases and sales, newest first. */
router.get(
  '/ledger',
  wrap(async (req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
    const productId = req.query.productId ? String(req.query.productId) : null;
    res.json(await getLedger({ limit, productId }));
  }),
);

/** POST /api/inventory/simulate { count: 5..10 } - pushes dummy events into Kafka. */
router.post(
  '/simulate',
  wrap(async (req, res) => {
    const count = Number(req.body?.count ?? 8);
    if (!Number.isInteger(count) || count < 1 || count > 50) {
      throw new HttpError(400, 'count must be an integer between 1 and 50');
    }

    const events = generateEvents(count, await getStockMap());
    await publishEvents(events);
    res.status(202).json({ published: events.length, events });
  }),
);

/** GET /api/inventory/stream - Server-Sent Events, one message per applied transaction. */
router.get('/stream', (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  res.write('retry: 3000\n\n');

  const onUpdate = (payload) => {
    res.write(`event: update\ndata: ${JSON.stringify(payload)}\n\n`);
  };
  inventoryBus.on(INVENTORY_UPDATED, onUpdate);

  // Comment frames keep proxies from closing an idle connection.
  const heartbeat = setInterval(() => res.write(': ping\n\n'), 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    inventoryBus.off(INVENTORY_UPDATED, onUpdate);
  });
});

export default router;
