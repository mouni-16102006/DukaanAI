import React from 'react';
import { BarChart3, Lightbulb } from 'lucide-react';
import { formatRupees } from '../i18n/translations';
import { ReportData } from '../types/dukaan';

interface Props {
  report: ReportData | null;
  period: 'daily' | 'weekly' | 'monthly';
  symbol: string;
  onChangePeriod: (period: 'daily' | 'weekly' | 'monthly') => void;
}

export const ReportsPage: React.FC<Props> = ({ report, period, symbol, onChangePeriod }) => {
  return (
    <div className="list-stack" style={{ gap: 16 }}>
      <div className="section-header">
        <div>
          <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BarChart3 size={20} color="var(--primary-green)" /> Reports &amp; Smart Reordering
          </h2>
          <div className="muted">Real SQLite aggregations &amp; movement-based reorder estimates</div>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          {(['daily', 'weekly', 'monthly'] as const).map((p) => (
            <button
              key={p}
              type="button"
              className={`btn btn-sm ${period === p ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => onChangePeriod(p)}
              style={{ textTransform: 'capitalize' }}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {report && (
        <>
          <div className="metrics-grid">
            <div className="metric-card">
              <span className="metric-label">Sales Total</span>
              <span className="metric-value num">{formatRupees(report.totals.salesRupees, symbol)}</span>
              <span className="metric-sub">{report.totals.saleCount} bills</span>
            </div>
            <div className="metric-card">
              <span className="metric-label">Money Collected</span>
              <span className="metric-value num" style={{ color: 'var(--status-success)' }}>
                {formatRupees(report.totals.collectedRupees, symbol)}
              </span>
              <span className="metric-sub">Cash + customer payments</span>
            </div>
            <div className="metric-card">
              <span className="metric-label">Outstanding Credit</span>
              <span className="metric-value num" style={{ color: 'var(--status-warning)' }}>
                {formatRupees(report.totals.outstandingCreditRupees, symbol)}
              </span>
              <span className="metric-sub">Current receivable</span>
            </div>
            <div className="metric-card">
              <span className="metric-label">Expenses</span>
              <span className="metric-value num">{formatRupees(report.totals.expensesRupees, symbol)}</span>
              <span className="metric-sub">Period operational spend</span>
            </div>
            <div className="metric-card">
              <span className="metric-label">Estimated Profit</span>
              <span className="metric-value num" style={{ color: 'var(--deep-green)' }}>
                {formatRupees(report.totals.estimatedProfitRupees, symbol)}
              </span>
              <span className="metric-sub">Estimate (Revenue - COGS - Exp)</span>
            </div>
          </div>

          <section className="card">
            <h3 className="section-title" style={{ marginBottom: 10 }}>
              Best-Selling Products ({period})
            </h3>
            <div className="list-stack">
              {report.bestSelling.length === 0 && <div className="muted">No sales in this period yet.</div>}
              {report.bestSelling.map((item, idx) => (
                <div className="list-row" key={item.productId}>
                  <div>
                    <strong>
                      #{idx + 1} {item.productName}
                    </strong>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {item.totalQty} {item.unit} sold
                    </div>
                  </div>
                  <strong className="num">{formatRupees(item.revenueRupees, symbol)}</strong>
                </div>
              ))}
            </div>
          </section>

          <section className="card card-soft-orange">
            <div className="section-header" style={{ marginBottom: 8 }}>
              <h3 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Lightbulb size={18} color="var(--status-warning)" /> Smart Reorder Suggestions (Estimates)
              </h3>
              <span className="pill pill-orange">Estimate Only</span>
            </div>
            <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>
              Calculated from current stock, minimum threshold, and 7-day sales velocity. These are operational estimates,
              not guaranteed demand forecasts.
            </p>
            <div className="list-stack">
              {report.reorderSuggestions.length === 0 && (
                <div className="list-row">All items currently have healthy 7-day buffer stock.</div>
              )}
              {report.reorderSuggestions.map((s) => (
                <div className="list-row" key={s.productId}>
                  <div>
                    <strong>{s.productName}</strong>
                    <div className="muted" style={{ fontSize: 12 }}>
                      Stock: {s.currentStock} {s.unit} (Min: {s.minStockLevel}) • 7-day sold: {s.soldLast7Days} {s.unit}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="num" style={{ fontWeight: 800, color: 'var(--deep-green)' }}>
                      Est. +{s.suggestedReorderQty} {s.unit}
                    </div>
                    <div className="muted" style={{ fontSize: 11 }}>
                      ~{formatRupees(s.estimatedCostRupees, symbol)} cost
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
};
