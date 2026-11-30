import React, { useState } from 'react';
import { BookOpenCheck, CheckCircle2, Volume2 } from 'lucide-react';
import { formatRupees } from '../i18n/translations';
import { api } from '../services/apiClient';
import { Customer } from '../types/dukaan';

interface Props {
  customers: Customer[];
  symbol: string;
  onSpeakTopThree: () => void;
  onRefresh: () => Promise<void>;
}

export const CreditPage: React.FC<Props> = ({ customers, symbol, onSpeakTopThree, onRefresh }) => {
  const [payingCustomer, setPayingCustomer] = useState<Customer | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('cash');
  const [saving, setSaving] = useState(false);

  const debtors = [...customers]
    .filter((c) => c.outstandingBalanceRupees > 0)
    .sort((a, b) => b.outstandingBalanceRupees - a.outstandingBalanceRupees);

  const totalOutstanding = debtors.reduce((acc, c) => acc + c.outstandingBalanceRupees, 0);

  async function submitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payingCustomer) return;
    setSaving(true);
    try {
      await api.recordPayment({
        customerId: payingCustomer.id,
        amountRupees: Number(amount),
        method,
      });
      setPayingCustomer(null);
      setAmount('');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="list-stack" style={{ gap: 16 }}>
      <div className="section-header">
        <div>
          <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BookOpenCheck size={20} color="var(--orange-accent)" /> Udhar / Credit Management
          </h2>
          <div className="muted">Sorted highest pending balance first</div>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onSpeakTopThree}>
          <Volume2 size={16} /> Read Top 3
        </button>
      </div>

      <div className="card card-soft-orange" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div className="metric-label">Total Pending Udhar</div>
          <div className="metric-value num" style={{ color: '#8A5311' }}>
            {formatRupees(totalOutstanding, symbol)}
          </div>
        </div>
        <span className="pill pill-orange">{debtors.length} customers</span>
      </div>

      <div className="list-stack">
        {debtors.map((d, idx) => (
          <div className="card" key={d.id}>
            <div className="section-header" style={{ marginBottom: 8 }}>
              <div>
                <strong>
                  #{idx + 1} {d.name}
                </strong>
                <div className="muted" style={{ fontSize: 12 }}>
                  {d.phone || 'No phone'} • Last activity:{' '}
                  {d.lastTransactionAt ? new Date(d.lastTransactionAt).toLocaleDateString('en-IN') : '—'}
                </div>
              </div>
              <strong className="num" style={{ fontSize: 20, color: 'var(--status-error)' }}>
                {formatRupees(d.outstandingBalanceRupees, symbol)}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setPayingCustomer(d);
                  setAmount(String(d.outstandingBalanceRupees));
                }}
              >
                <CheckCircle2 size={15} /> Record Payment
              </button>
            </div>
          </div>
        ))}
        {debtors.length === 0 && (
          <div className="card">
            <strong>All caught up!</strong> No pending customer credit right now.
          </div>
        )}
      </div>

      {payingCustomer && (
        <div className="modal-backdrop" onClick={() => setPayingCustomer(null)}>
          <form className="modal-sheet list-stack" onClick={(e) => e.stopPropagation()} onSubmit={submitPayment}>
            <h3 className="section-title">Receive Payment — {payingCustomer.name}</h3>
            <div className="muted">
              Current pending: <strong>{formatRupees(payingCustomer.outstandingBalanceRupees, symbol)}</strong>
            </div>
            <label>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Amount Received ({symbol})</div>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                className="input-field"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <label>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Payment Method</div>
              <select className="input-field" value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank">Bank Transfer</option>
              </select>
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setPayingCustomer(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={saving}>
                {saving ? 'Recording…' : 'Confirm Payment'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
