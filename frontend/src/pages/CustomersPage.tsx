import React, { useState } from 'react';
import { Plus, Users } from 'lucide-react';
import { formatRupees } from '../i18n/translations';
import { api } from '../services/apiClient';
import { Customer } from '../types/dukaan';

interface Props {
  customers: Customer[];
  symbol: string;
  onRefresh: () => Promise<void>;
}

export const CustomersPage: React.FC<Props> = ({ customers, symbol, onRefresh }) => {
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedLedger, setSelectedLedger] = useState<{
    customer: Customer;
    entries: Array<Record<string, unknown>>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api.createCustomer({ name, phone, notes });
      setName('');
      setPhone('');
      setNotes('');
      setShowAdd(false);
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function openLedger(id: string) {
    const data = await api.getCustomerLedger(id);
    setSelectedLedger(data);
  }

  return (
    <div className="list-stack" style={{ gap: 16 }}>
      <div className="section-header">
        <div>
          <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Users size={20} color="var(--primary-green)" /> Customers
          </h2>
          <div className="muted">Profiles, total purchases, and per-customer transaction history</div>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAdd((v) => !v)}>
          <Plus size={16} /> Add Customer
        </button>
      </div>

      {showAdd && (
        <form className="card list-stack" onSubmit={handleAdd}>
          <h3 className="section-title">New Customer</h3>
          {error && <div className="pill pill-error">{error}</div>}
          <input
            className="input-field"
            required
            placeholder="Customer Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            className="input-field"
            placeholder="Phone Number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <input
            className="input-field"
            placeholder="Notes (optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">
            Save Customer
          </button>
        </form>
      )}

      <div className="list-stack">
        {customers.map((c) => (
          <div className="card" key={c.id}>
            <div className="section-header" style={{ marginBottom: 6 }}>
              <div>
                <strong>{c.name}</strong>
                <div className="muted" style={{ fontSize: 12 }}>
                  {c.phone || 'No phone'} • {c.notes || 'Regular customer'}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="num" style={{ fontWeight: 800, color: c.outstandingBalanceRupees > 0 ? 'var(--status-warning)' : 'var(--status-success)' }}>
                  {formatRupees(c.outstandingBalanceRupees, symbol)}
                </div>
                <div className="muted" style={{ fontSize: 11 }}>
                  Pending Credit
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="muted" style={{ fontSize: 12 }}>
                Billed: {formatRupees(c.totalBilledRupees, symbol)} • Paid: {formatRupees(c.totalPaidRupees, symbol)}
              </span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => openLedger(c.id)}>
                View History
              </button>
            </div>
          </div>
        ))}
      </div>

      {selectedLedger && (
        <div className="modal-backdrop" onClick={() => setSelectedLedger(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="section-header">
              <div>
                <h3 className="section-title">{selectedLedger.customer.name} — Ledger</h3>
                <div className="muted">
                  Balance: {formatRupees(selectedLedger.customer.outstandingBalanceRupees, symbol)}
                </div>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedLedger(null)}>
                Close
              </button>
            </div>
            <div className="list-stack">
              {selectedLedger.entries.length === 0 && <div className="muted">No transactions yet.</div>}
              {selectedLedger.entries.map((e) => (
                <div className="list-row" key={String(e.id)}>
                  <div>
                    <strong style={{ textTransform: 'capitalize' }}>{String(e.type)}</strong>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {new Date(String(e.createdAt)).toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div className="num" style={{ fontWeight: 700 }}>
                    {e.type === 'sale'
                      ? `${formatRupees(Number(e.totalRupees), symbol)} (Pending ${formatRupees(Number(e.pendingRupees), symbol)})`
                      : `Paid ${formatRupees(Number(e.amountRupees), symbol)}`}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
