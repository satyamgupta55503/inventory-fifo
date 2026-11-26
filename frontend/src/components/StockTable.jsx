import { formatMoney, formatNumber } from '../format.js';

/** Product stock overview, valued on the remaining (unsold) FIFO batches. */
export default function StockTable({ stock }) {
  const totals = stock.reduce(
    (acc, item) => ({ quantity: acc.quantity + item.quantity, cost: acc.cost + item.totalCost }),
    { quantity: 0, cost: 0 },
  );

  return (
    <section className="card">
      <h2>Product Stock Overview</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Product ID</th>
              <th className="num">Current Quantity</th>
              <th className="num">Total Inventory Cost</th>
              <th className="num">Avg Cost / Unit</th>
            </tr>
          </thead>
          <tbody>
            {stock.length === 0 && (
              <tr>
                <td colSpan="4" className="empty">No products yet. Run the simulator to create some.</td>
              </tr>
            )}
            {stock.map((item) => (
              <tr key={item.productId}>
                <td>{item.productId}</td>
                <td className="num">{formatNumber(item.quantity)}</td>
                <td className="num">{formatMoney(item.totalCost)}</td>
                <td className="num">{formatMoney(item.averageCost)}</td>
              </tr>
            ))}
          </tbody>
          {stock.length > 0 && (
            <tfoot>
              <tr>
                <td>Total</td>
                <td className="num">{formatNumber(totals.quantity)}</td>
                <td className="num">{formatMoney(totals.cost)}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  );
}
