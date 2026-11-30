import React, { useState } from 'react';
import { PackagePlus, Truck } from 'lucide-react';
import { formatRupees } from '../i18n/translations';
import { api } from '../services/apiClient';
import { Product, Supplier } from '../types/dukaan';

interface Props {
  suppliers: Supplier[];
  products: Product[];
  symbol: string;
  onRefresh: () => Promise<void>;
}

export const SuppliersPage: React.FC<Props> = ({ suppliers, products, symbol, onRefresh }) => {
  const [restockSupplierId, setRestockSupplierId] = useState(suppliers[0]?.id || '');
  const [productId, setProductId] = useState(products[0]?.id || '');
  const [qty, setQty] = useState('10');
  const [paidRupees, setPaidRupees] = useState('');
  const [payingSupplier, setPayingSupplier] = useState<Supplier | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [showRestock, setShowRestock] = useState(false);

  async function handleRestock(e: React.FormEvent) {
    e.preventDefault();
    const prod = products.find((p) => p.id === productId);
    const total = prod ? prod.purchasePriceRupees * Number(qty) : 0;
    await api.createPurchase({
      supplierId: restockSupplierId || suppliers[0]?.id,
      items: [{ productId, quantity: Number(qty) }],
      paidRupees: paidRupees.trim() === '' ? total : Number(paidRupees),
    });
    setShowRestock(false);
    setPaidRupees('');
    await onRefresh();
  }

  async function handlePaySupplier(e: React.FormEvent) {
    e.preventDefault();
    if (!payingSupplier) return;
    await api.paySupplier(payingSupplier.id, { amountRupees: Number(payAmount), method: 'cash' });
    setPayingSupplier(null);
    setPayAmount('');
    await onRefresh();
  }

  return (
    <div className="list-stack" style={{ gap: 16 }}>
      <div className="section-header">
        <div>
          <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Truck size={20} color="var(--primary-green)" /> Suppliers &amp; Purchases
          </h2>
          <div className="muted">Wholesale vendors, restock bills, and pending supplier payables</div>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowRestock((v) => !v)}>
          <PackagePlus size={16} /> Record Restock
        </button>
      </div>

      {showRestock && (
        <form className="card list-stack" onSubmit={handleRestock}>
          <h3 className="section-title">Supplier Stock Purchase</h3>
          <select
            className="input-field"
            value={restockSupplierId || suppliers[0]?.id || ''}
            onChange={(e) => setRestockSupplierId(e.target.value)}
          >
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 8 }}>
            <select className="input-field" value={productId} onChange={(e) => setProductId(e.target.value)}>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({formatRupees(p.purchasePriceRupees, symbol)}/{p.unit})
                </option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              className="input-field"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
          </div>
          <input
            type="number"
            className="input-field"
            placeholder="Paid now (leave blank for full bill)"
            value={paidRupees}
            onChange={(e) => setPaidRupees(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">
            Save Purchase &amp; Restock Inventory
          </button>
        </form>
      )}

      <div className="list-stack">
        {suppliers.map((s) => (
          <div className="card" key={s.id}>
            <div className="section-header" style={{ marginBottom: 6 }}>
              <div>
                <strong>{s.name}</strong>
                <div className="muted" style={{ fontSize: 12 }}>
                  {s.category} • {s.phone}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="num" style={{ fontWeight: 800, color: s.pendingBalanceRupees > 0 ? 'var(--status-warning)' : 'var(--status-success)' }}>
                  {formatRupees(s.pendingBalanceRupees, symbol)}
                </div>
                <div className="muted" style={{ fontSize: 11 }}>
                  Payable Balance
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="muted" style={{ fontSize: 12 }}>
                Purchased: {formatRupees(s.totalPurchasedRupees, symbol)} • Paid: {formatRupees(s.totalPaidRupees, symbol)}
              </span>
              {s.pendingBalanceRupees > 0 && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setPayingSupplier(s);
                    setPayAmount(String(s.pendingBalanceRupees));
                  }}
                >
                  Pay Supplier
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {payingSupplier && (
        <div className="modal-backdrop" onClick={() => setPayingSupplier(null)}>
          <form className="modal-sheet list-stack" onClick={(e) => e.stopPropagation()} onSubmit={handlePaySupplier}>
            <h3 className="section-title">Pay {payingSupplier.name}</h3>
            <div className="muted">Pending Payable: {formatRupees(payingSupplier.pendingBalanceRupees, symbol)}</div>
            <input
              type="number"
              required
              min="1"
              className="input-field"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setPayingSupplier(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
                Confirm Payout
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
