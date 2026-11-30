import React from 'react';
import { AlertCircle, ArrowUpRight, RotateCcw, TrendingUp, Users, Package } from 'lucide-react';
import { formatRupees, t } from '../i18n/translations';
import {
  DashboardData,
  NavTab,
  SupportedLanguage,
  TrustWarning,
  VoicePreview,
} from '../types/dukaan';
import { ConfirmationCard } from '../components/ConfirmationCard';
import { VoiceStage } from '../components/VoiceStage';

export interface ConversationTurn {
  id: string;
  userText: string;
  assistantText: string;
  languageLabel: string;
  queryData?: Record<string, unknown>;
}

interface Props {
  dashboard: DashboardData;
  preferredLanguage: SupportedLanguage;
  detectedLanguageLabel: string;
  extractionMode: string;
  isBusy: boolean;
  isSpeaking: boolean;
  autoMuteTts: boolean;
  lastTranscript: string;
  lastReply: string;
  pendingConfirmation: {
    preview: VoicePreview;
    warnings: TrustWarning[];
    spokenPrompt: string;
    language: SupportedLanguage;
    idempotencyKey: string;
    signature?: string;
  } | null;
  conversationTurns: ConversationTurn[];
  onToggleMute: () => void;
  onStopSpeaking: () => void;
  onSubmitTranscript: (text: string) => void;
  onConfirmAction: (preview: VoicePreview) => void;
  onCancelConfirmation: () => void;
  onTriggerUndo: (transactionId: string) => void;
  onNavigate: (tab: NavTab) => void;
}

export const HomeDashboard: React.FC<Props> = ({
  dashboard,
  preferredLanguage,
  detectedLanguageLabel,
  extractionMode,
  isBusy,
  isSpeaking,
  autoMuteTts,
  lastTranscript,
  lastReply,
  pendingConfirmation,
  conversationTurns,
  onToggleMute,
  onStopSpeaking,
  onSubmitTranscript,
  onConfirmAction,
  onCancelConfirmation,
  onTriggerUndo,
  onNavigate,
}) => {
  const { metrics, lowStockProducts, recentTransactions, latestReversible, shop } = dashboard;
  const symbol = shop.currencySymbol || '₹';

  const latestTurn = conversationTurns[0];
  const debtorsList = Array.isArray((latestTurn?.queryData as { debtors?: unknown[] } | undefined)?.debtors)
    ? ((latestTurn?.queryData as { debtors: Array<{ id: string; name: string; outstandingBalanceRupees: number }> }).debtors)
    : null;

  return (
    <div className="list-stack" style={{ gap: 18 }}>
      <VoiceStage
        preferredLanguage={preferredLanguage}
        detectedLanguageLabel={detectedLanguageLabel}
        isBusy={isBusy}
        isSpeaking={isSpeaking}
        lastTranscript={lastTranscript}
        lastReply={lastReply}
        extractionMode={extractionMode}
        autoMuteTts={autoMuteTts}
        onToggleMute={onToggleMute}
        onStopSpeaking={onStopSpeaking}
        onSubmitTranscript={onSubmitTranscript}
      />

      {pendingConfirmation && (
        <ConfirmationCard
          preview={pendingConfirmation.preview}
          warnings={pendingConfirmation.warnings}
          language={pendingConfirmation.language}
          spokenPrompt={pendingConfirmation.spokenPrompt}
          isExecuting={isBusy}
          onConfirm={onConfirmAction}
          onCancel={onCancelConfirmation}
        />
      )}

      {debtorsList && debtorsList.length > 0 && (
        <section className="card card-soft-orange" aria-label="Outstanding Credit Query Results">
          <div className="section-header" style={{ marginBottom: 8 }}>
            <h3 className="section-title">Pending Credit (Highest First)</h3>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('credit')}>
              Open Credit Ledger
            </button>
          </div>
          <div className="list-stack">
            {debtorsList.map((d, idx) => (
              <div className="list-row" key={d.id}>
                <div>
                  <strong>
                    #{idx + 1} {d.name}
                  </strong>
                  {idx < 3 && (
                    <span className="pill pill-orange" style={{ marginLeft: 8 }}>
                      Top 3 Spoken
                    </span>
                  )}
                </div>
                <strong className="num" style={{ color: 'var(--status-error)' }}>
                  {formatRupees(d.outstandingBalanceRupees, symbol)}
                </strong>
              </div>
            ))}
          </div>
        </section>
      )}

      {conversationTurns.length > 0 && (
        <section className="card" aria-label="Conversational Shop Intelligence">
          <div className="section-header">
            <h3 className="section-title">Conversational Shop Intelligence</h3>
            <span className="pill pill-green">Context Active</span>
          </div>
          <div className="list-stack">
            {conversationTurns.slice(0, 4).map((turn) => (
              <div key={turn.id} className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span className="muted">You ({turn.languageLabel})</span>
                </div>
                <div style={{ fontWeight: 600 }}>“{turn.userText}”</div>
                <div style={{ color: 'var(--deep-green)', fontWeight: 700, fontSize: 14 }}>
                  DukaanAI: {turn.assistantText}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Primary Shortcuts */}
      <section aria-label="Primary Shortcuts">
        <div className="shortcuts-grid">
          <button type="button" className="shortcut-tile" onClick={() => onNavigate('sales')}>
            <TrendingUp size={20} color="var(--primary-green)" />
            <div style={{ fontWeight: 700, fontSize: 14 }}>{t(preferredLanguage, 'todaySales')}</div>
            <div className="num" style={{ fontWeight: 800, color: 'var(--primary-green)', fontSize: 16 }}>
              {formatRupees(metrics.todaySalesRupees, symbol)}
            </div>
          </button>

          <button type="button" className="shortcut-tile" onClick={() => onNavigate('credit')}>
            <Users size={20} color="var(--orange-accent)" />
            <div style={{ fontWeight: 700, fontSize: 14 }}>{t(preferredLanguage, 'pendingCredit')}</div>
            <div className="num" style={{ fontWeight: 800, color: 'var(--status-warning)', fontSize: 16 }}>
              {formatRupees(metrics.outstandingCreditRupees, symbol)}
            </div>
          </button>

          <button type="button" className="shortcut-tile" onClick={() => onNavigate('inventory')}>
            <Package size={20} color="var(--status-error)" />
            <div style={{ fontWeight: 700, fontSize: 14 }}>{t(preferredLanguage, 'lowStock')}</div>
            <div className="num" style={{ fontWeight: 800, color: 'var(--status-error)', fontSize: 16 }}>
              {metrics.lowStockCount} items
            </div>
          </button>
        </div>
      </section>

      {/* Live Database Metrics */}
      <section aria-label="Live Shop Overview">
        <div className="section-header">
          <h2 className="section-title">Shop Pulse (Live SQLite)</h2>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('reports')}>
            Full Reports <ArrowUpRight size={15} />
          </button>
        </div>

        <div className="metrics-grid">
          <div className="metric-card">
            <span className="metric-label">{t(preferredLanguage, 'todaySales')}</span>
            <span className="metric-value num">{formatRupees(metrics.todaySalesRupees, symbol)}</span>
            <span className="metric-sub">{metrics.todaySaleCount} bills today</span>
          </div>

          <div className="metric-card">
            <span className="metric-label">{t(preferredLanguage, 'moneyCollected')}</span>
            <span className="metric-value num" style={{ color: 'var(--status-success)' }}>
              {formatRupees(metrics.moneyCollectedRupees, symbol)}
            </span>
            <span className="metric-sub">Cash + Udhar receipts</span>
          </div>

          <div className="metric-card">
            <span className="metric-label">{t(preferredLanguage, 'pendingCredit')}</span>
            <span className="metric-value num" style={{ color: 'var(--status-warning)' }}>
              {formatRupees(metrics.outstandingCreditRupees, symbol)}
            </span>
            <span className="metric-sub">{metrics.debtorCount} customers</span>
          </div>

          <div className="metric-card">
            <span className="metric-label">{t(preferredLanguage, 'expenses')}</span>
            <span className="metric-value num">{formatRupees(metrics.todayExpensesRupees, symbol)}</span>
            <span className="metric-sub">Recorded today</span>
          </div>

          <div className="metric-card">
            <span className="metric-label">{t(preferredLanguage, 'estimatedProfit')}</span>
            <span className="metric-value num" style={{ color: 'var(--deep-green)' }}>
              {formatRupees(metrics.estimatedProfitRupees, symbol)}
            </span>
            <span className="metric-sub">Sales - COGS - Expenses</span>
          </div>

          <div className="metric-card">
            <span className="metric-label">{t(preferredLanguage, 'lowStock')}</span>
            <span className="metric-value num" style={{ color: metrics.lowStockCount > 0 ? 'var(--status-error)' : 'var(--status-success)' }}>
              {metrics.lowStockCount}
            </span>
            <span className="metric-sub">Need restock attention</span>
          </div>
        </div>
      </section>

      {lowStockProducts.length > 0 && (
        <section className="card">
          <div className="section-header">
            <h3 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertCircle size={18} color="var(--status-error)" /> Low-Stock Alerts
            </h3>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('inventory')}>
              Manage Stock
            </button>
          </div>
          <div className="list-stack">
            {lowStockProducts.map((p) => (
              <div className="list-row" key={p.id}>
                <div>
                  <strong>{p.name}</strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    Min level: {p.minStockQty} {p.unit}
                  </div>
                </div>
                <span className="pill pill-error num">
                  {p.stockQty} {p.unit} left
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent Audit Timeline + Quick Undo */}
      <section className="card">
        <div className="section-header">
          <h3 className="section-title">Recent Activity</h3>
          {latestReversible && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => onTriggerUndo(latestReversible.id)}
              disabled={isBusy}
            >
              <RotateCcw size={15} /> {t(preferredLanguage, 'undoLast')}
            </button>
          )}
        </div>

        <div className="list-stack">
          {recentTransactions.slice(0, 8).map((txn) => (
            <div
              className="list-row"
              key={txn.id}
              style={{ opacity: txn.isReversed && txn.action === 'CREATED' ? 0.55 : 1 }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 14, textDecoration: txn.isReversed && txn.action === 'CREATED' ? 'line-through' : 'none' }}>
                  {txn.summary}
                </div>
                <div className="muted" style={{ fontSize: 12 }}>
                  {txn.entityType.toUpperCase()} • {new Date(txn.createdAt).toLocaleString('en-IN', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}
                  {txn.isReversed && txn.action === 'CREATED' ? ' • Reversed' : ''}
                </div>
              </div>
              <strong className="num">{formatRupees(txn.amountRupees, symbol)}</strong>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
