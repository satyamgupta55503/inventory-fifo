import { useInventory } from '../hooks/useInventory.js';
import LedgerTable from './LedgerTable.jsx';
import SimulatorPanel from './SimulatorPanel.jsx';
import StockTable from './StockTable.jsx';

export default function Dashboard({ onLogout }) {
  const { stock, ledger, loading, error, live } = useInventory(onLogout);

  return (
    <div className="container">
      <header className="topbar">
        <div>
          <h1>Inventory Dashboard</h1>
          <span className={`live ${live ? 'on' : 'off'}`}>
            {live ? 'Live' : 'Reconnecting...'}
          </span>
        </div>
        <button className="secondary" onClick={onLogout}>Sign out</button>
      </header>

      <SimulatorPanel />

      {error && <p className="alert" role="alert">{error}</p>}
      {loading ? (
        <p className="muted">Loading...</p>
      ) : (
        <>
          <StockTable stock={stock} />
          <LedgerTable ledger={ledger} />
        </>
      )}
    </div>
  );
}
