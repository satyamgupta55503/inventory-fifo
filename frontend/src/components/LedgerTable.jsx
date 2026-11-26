import { formatDateTime, formatMoney, formatNumber } from '../format.js';

/** Describes which batches a sale consumed, e.g. "50 @ 100.00 + 20 @ 110.00". */
const describeAllocations = (allocations) =>
  allocations.map((a) => `${formatNumber(a.quantity)} @ ${formatMoney(a.unitCost)}`).join(' + ');

/** Time-ordered ledger of purchases and sales with FIFO cost for each sale. */
export default function LedgerTable({ ledger }) {
  return (
    <section className="card">
      <h2>Transaction Ledger</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Type</th>
              <th>Product ID</th>
              <th className="num">Quantity</th>
              <th className="num">Unit Cost</th>
              <th className="num">Total Cost</th>
              <th>FIFO Cost Breakdown</th>
            </tr>
          </thead>
          <tbody>
            {ledger.length === 0 && (
              <tr>
                <td colSpan="7" className="empty">No transactions yet.</td>
              </tr>
            )}
            {ledger.map((row) => (
              <tr key={`${row.type}-${row.id}`}>
                <td>{formatDateTime(row.occurredAt)}</td>
                <td>
                  <span className={`badge ${row.type}`}>{row.type}</span>
                </td>
                <td>{row.productId}</td>
                <td className="num">{formatNumber(row.quantity)}</td>
                <td className="num">{formatMoney(row.unitCost)}</td>
                <td className="num">{formatMoney(row.totalCost)}</td>
                <td className="muted">
                  {row.type === 'sale' ? describeAllocations(row.allocations) : 'New batch'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
