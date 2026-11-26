import { useState } from 'react';
import { simulate } from '../api.js';

/** Pushes dummy purchase/sale events into Kafka through the backend. */
export default function SimulatorPanel() {
  const [count, setCount] = useState(8);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const run = async () => {
    setBusy(true);
    setMessage('');
    try {
      const result = await simulate(count);
      setMessage(`Published ${result.published} events to Kafka.`);
    } catch (err) {
      setMessage(`Failed: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="simulator">
      <label>
        Events
        <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
          {[5, 6, 7, 8, 9, 10].map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </label>
      <button onClick={run} disabled={busy}>
        {busy ? 'Publishing...' : 'Simulate Kafka events'}
      </button>
      {message && <span className="muted">{message}</span>}
    </div>
  );
}
