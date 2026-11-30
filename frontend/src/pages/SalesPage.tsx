import React, { useState } from 'react';
import { Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { formatRupees } from '../i18n/translations';
import { api } from '../services/apiClient';
import { Customer, Product, SaleRecord } from '../types/dukaan';

interface Props {
  sales: SaleRecord[];
  products: Product[];
  customers: Customer[];
  symbol: string;
  onRefresh: () => Promise<void>;
}

export const SalesPage: React.FC<Props> = ({ sales, products, customers, symbol, onRefresh }) => {
  const [showForm, setShowForm] = useState(false);
  const [customerId, setCustomerId] = useState<string>('');
  const [items, setItems] = useState<Array<{ productId: string; quantity: number }>>(() =>
    products[0] ? [{ productId: products[0].id, quantity: 1 }] : []
  );
  const [paidRupees, setPaidRupees] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const computedTotal = items.reduce((sum, line) => {
    const p = products.find((x) => x.id === line.productId);
    return sum + (p ? p.sellingPriceRupees * line.quantity : 0);
  }, 0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const paid = paidRupees.trim() === '' ? computedTotal : Number(paidRupees);
      await api.createManualSale({
        customerId: customerId || null,
        items,
        paidRupees: paid,
        notes,
      });
      setShowForm(false);
      setPaidRupees('');
      setNotes('');
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="list-stack" style={{ gap: 16 }}>
      <div className="section-header">
        <div>
          <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShoppingBag size={20} color="var(--primary-green)" /> Sales Management
          </h2>
          <div className="muted">Voice &amp; manual bills with instant inventory and credit sync</div>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowForm((v) => !v)}>
          <Plus size={16} /> New Manual Sale
        </button>
      </div>

      {showForm && (
        <form className="card list-stack" onSubmit={handleSubmit}>
          <h3 className="section-title">Manual Sale Entry</h3>
          {error && <div className="pill pill-error">{error}</div>}

          <label>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Customer (optional for cash sale)</div>
            <select className="input-field" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">Walk-in Cash Customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (Credit: {formatRupees(c.outstandingBalanceRupees, symbol)})
                </option>
              ))}
            </select>
          </label>

          {items.map((line, idx) => {
            const selectedProd = products.find((p) => p.id === line.productId);
            return (
              <div key={idx} className="list-stack" style={{ gap: 6 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px 44px', gap: 8 }}>
                  <select
                    className="input-field"
                    value={line.productId}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].productId = e.target.value;
                      setItems(next);
                    }}
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatRupees(p.sellingPriceRupees, symbol)}/{p.unit}, stock: {p.stockQty})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.05"
                    min="0.05"
                    className="input-field"
                    value={line.quantity}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].quantity = Number(e.target.value || 0.25);
                      setItems(next);
                    }}
                    title={`Quantity in ${selectedProd?.unit || 'unit'}`}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setItems(items.filter((_, i) => i !== idx))}
                    disabled={items.length === 1}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                {selectedProd?.unit === 'kg' && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className="muted" style={{ fontSize: 12 }}>Weight shortcuts:</span>
                    {[
                      { label: '250g', q: 0.25 },
                      { label: '500g', q: 0.5 },
                      { label: '1 kg', q: 1 },
                      { label: '2 kg', q: 2 },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          const next = [...items];
                          next[idx].quantity = opt.q;
                          setItems(next);
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => products[0] && setItems([...items, { productId: products[0].id, quantity: 1 }])}
          >
            <Plus size={14} /> Add Product Line
          </button>

          <div className="list-row" style={{ background: 'var(--soft-green)' }}>
            <strong>Calculated Total</strong>
            <strong className="num" style={{ fontSize: 18 }}>{formatRupees(computedTotal, symbol)}</strong>
          </div>

          <label>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>
              Amount Paid Now (leave blank for full {formatRupees(computedTotal, symbol)})
            </div>
            <input
              type="number"
              className="input-field"
              value={paidRupees}
              onChange={(e) => setPaidRupees(e.target.value)}
              placeholder={String(computedTotal)}
            />
          </label>

          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={saving}>
              {saving ? 'Saving…' : 'Save Sale'}
            </button>
          </div>
        </form>
      )}

      <div className="list-stack">
        {sales.map((sale) => (
          <div className="card" key={sale.id} style={{ opacity: sale.isVoided ? 0.55 : 1 }}>
            <div className="section-header" style={{ marginBottom: 8 }}>
              <div>
                <strong>{sale.customerName}</strong>
                <div className="muted" style={{ fontSize: 12 }}>
                  {new Date(sale.createdAt).toLocaleString('en-IN')} • via {sale.source}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="num" style={{ fontWeight: 800, fontSize: 18 }}>
                  {formatRupees(sale.totalRupees, symbol)}
                </div>
                <span
                  className={`pill ${
                    sale.isVoided
                      ? 'pill-error'
                      : sale.paymentStatus === 'paid'
                      ? 'pill-green'
                      : 'pill-orange'
                  }`}
                >
                  {sale.isVoided ? 'Voided' : sale.paymentStatus.toUpperCase()}
                </span>
              </div>
            </div>

            {sale.transcript && (
              <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>
                Voice: “{sale.transcript}”
              </div>
            )}

            <div className="list-stack" style={{ gap: 4 }}>
              {sale.items.map((item) => (
                <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                  <span>
                    {item.quantity} {item.unit} {item.productName}
                  </span>
                  <span className="num">{formatRupees(item.lineTotalRupees, symbol)}</span>
                </div>
              ))}
            </div>

            {sale.pendingRupees > 0 && !sale.isVoided && (
              <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border-subtle)', fontSize: 13, fontWeight: 700, color: 'var(--status-warning)' }}>
                Paid {formatRupees(sale.paidRupees, symbol)} • Pending Udhar {formatRupees(sale.pendingRupees, symbol)}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
