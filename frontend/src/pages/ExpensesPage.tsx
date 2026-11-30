import React, { useState } from 'react';
import { Plus, ReceiptIndianRupee } from 'lucide-react';
import { formatRupees } from '../i18n/translations';
import { api } from '../services/apiClient';
import { ExpenseRecord } from '../types/dukaan';

interface Props {
  expenses: ExpenseRecord[];
  symbol: string;
  onRefresh: () => Promise<void>;
}

const CATEGORIES = ['Rent', 'Electricity', 'Transport', 'Purchases', 'Other'];

export const ExpensesPage: React.FC<Props> = ({ expenses, symbol, onRefresh }) => {
  const [showAdd, setShowAdd] = useState(false);
  const [category, setCategory] = useState('Transport');
  const [description, setDescription] = useState('');
  const [amountRupees, setAmountRupees] = useState('');
  const [saving, setSaving] = useState(false);

  const activeTotal = expenses.filter((e) => !e.isVoided).reduce((sum, e) => sum + e.amountRupees, 0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createExpense({
        category,
        description: description.trim() || category,
        amountRupees: Number(amountRupees),
      });
      setDescription('');
      setAmountRupees('');
      setShowAdd(false);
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
            <ReceiptIndianRupee size={20} color="var(--primary-green)" /> Expense Management
          </h2>
          <div className="muted">Rent, electricity, transport, and daily shop costs (voice or manual)</div>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAdd((v) => !v)}>
          <Plus size={16} /> Add Expense
        </button>
      </div>

      <div className="card">
        <div className="metric-label">Total Recorded Expenses</div>
        <div className="metric-value num">{formatRupees(activeTotal, symbol)}</div>
      </div>

      {showAdd && (
        <form className="card list-stack" onSubmit={handleSubmit}>
          <h3 className="section-title">New Expense</h3>
          <select className="input-field" value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            className="input-field"
            required
            placeholder="Description (e.g., Shop electricity bill)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <input
            type="number"
            required
            min="1"
            className="input-field"
            placeholder={`Amount (${symbol})`}
            value={amountRupees}
            onChange={(e) => setAmountRupees(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save Expense'}
          </button>
        </form>
      )}

      <div className="list-stack">
        {expenses.map((exp) => (
          <div className="list-row" key={exp.id} style={{ opacity: exp.isVoided ? 0.5 : 1 }}>
            <div>
              <strong>{exp.category}</strong> — {exp.description}
              <div className="muted" style={{ fontSize: 12 }}>
                {new Date(exp.createdAt).toLocaleString('en-IN')} • via {exp.source}
                {exp.isVoided ? ' • Voided' : ''}
              </div>
            </div>
            <strong className="num">{formatRupees(exp.amountRupees, symbol)}</strong>
          </div>
        ))}
      </div>
    </div>
  );
};
