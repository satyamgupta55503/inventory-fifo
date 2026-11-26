import { useCallback, useEffect, useRef, useState } from 'react';
import { UnauthorizedError, fetchLedger, fetchStock, streamUrl } from '../api.js';

/**
 * Loads stock and ledger data and keeps it current.
 * The backend pushes a Server-Sent Event for every transaction the Kafka
 * consumer applies; bursts are coalesced into a single refresh.
 *
 * @param {() => void} onUnauthorized Called when the session is no longer valid.
 */
export function useInventory(onUnauthorized) {
  const [stock, setStock] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [live, setLive] = useState(false);
  const refreshTimer = useRef(null);

  const refresh = useCallback(async () => {
    try {
      const [stockData, ledgerData] = await Promise.all([fetchStock(), fetchLedger()]);
      setStock(stockData);
      setLedger(ledgerData);
      setError('');
    } catch (err) {
      if (err instanceof UnauthorizedError) onUnauthorized();
      else setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized]);

  useEffect(() => {
    refresh();

    const source = new EventSource(streamUrl());
    source.onopen = () => setLive(true);
    source.onerror = () => setLive(false);
    source.addEventListener('update', () => {
      clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(refresh, 250);
    });

    return () => {
      clearTimeout(refreshTimer.current);
      source.close();
    };
  }, [refresh]);

  return { stock, ledger, loading, error, live, refresh };
}
