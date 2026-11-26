/**
 * In-process event bus. The Kafka consumer publishes applied transactions here
 * and the Server-Sent Events endpoint relays them to connected dashboards.
 */
import { EventEmitter } from 'node:events';

export const inventoryBus = new EventEmitter();
inventoryBus.setMaxListeners(0);

export const INVENTORY_UPDATED = 'inventory:updated';
