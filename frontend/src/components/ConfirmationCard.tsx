import React, { useState } from 'react';
import { AlertTriangle, Check, Edit3, Mic, X } from 'lucide-react';
import { formatRupees, t } from '../i18n/translations';
import { activeSpeechProvider } from '../services/speech/SpeechProvider';
import { SupportedLanguage, TrustWarning, VoicePreview } from '../types/dukaan';

interface Props {
  preview: VoicePreview;
  warnings: TrustWarning[];
  language: SupportedLanguage;
  spokenPrompt: string;
  isExecuting: boolean;
  onConfirm: (updatedPreview: VoicePreview) => void;
  onCancel: () => void;
}

export const ConfirmationCard: React.FC<Props> = ({
  preview,
  warnings,
  language,
  spokenPrompt,
  isExecuting,
  onConfirm,
  onCancel,
}) => {
  const [editing, setEditing] = useState(preview.type === 'sale' && preview.paymentConfirmed === false);
  const [draft, setDraft] = useState<VoicePreview>(() => ({
    ...preview,
    createCustomer: preview.createCustomer ?? false,
    forceAllowShortStock: false,
    paymentConfirmed: preview.paymentConfirmed ?? true,
    tenderedRupees: preview.tenderedRupees ?? (preview.paymentConfirmed === false ? null : preview.paidRupees ?? 0),
    changeToReturnRupees: preview.changeToReturnRupees ?? 0,
  }));
  const [listeningConfirm, setListeningConfirm] = useState(false);

  const hasShortStock = warnings.some((w) => w.code === 'insufficient_stock');
  const needsNewCustomerApproval = Boolean(draft.isNewCustomer && !draft.createCustomer);
  const needsPaymentChoice = draft.type === 'sale' && draft.paymentConfirmed === false;
  const needsCustomerForCredit =
    draft.type === 'sale' &&
    draft.paymentConfirmed !== false &&
    (draft.pendingRupees || 0) > 0 &&
    !draft.customerId &&
    (!draft.customerName || draft.customerName === 'Walk-in Customer');

  function updateItemQuantity(productId: string, nextQty: number) {
    const cleanQty = Math.max(0.05, Number(Number(nextQty || 0).toFixed(3)));
    const nextItems = (draft.items || []).map((item) => {
      if (item.productId !== productId) return item;
      const lineTotal = Number((cleanQty * item.unitPriceRupees).toFixed(2));
      return { ...item, quantity: cleanQty, lineTotalRupees: lineTotal };
    });
    const nextTotal = Number(nextItems.reduce((s, i) => s + i.lineTotalRupees, 0).toFixed(2));
    setDraft((prev) => {
      if (prev.paymentConfirmed === false) {
        return { ...prev, items: nextItems, totalRupees: nextTotal, pendingRupees: nextTotal };
      }
      const tendered = Number(prev.tenderedRupees ?? prev.paidRupees ?? nextTotal);
      const appliedPaid = Number(Math.min(tendered, nextTotal).toFixed(2));
      const pending = Number(Math.max(0, nextTotal - appliedPaid).toFixed(2));
      const change = Number(Math.max(0, tendered - nextTotal).toFixed(2));
      return {
        ...prev,
        items: nextItems,
        totalRupees: nextTotal,
        paidRupees: appliedPaid,
        pendingRupees: pending,
        changeToReturnRupees: change,
      };
    });
  }

  function applyTenderedAmount(tenderedInput: number) {
    const total = Number(draft.totalRupees || 0);
    const cleanTendered = Math.max(0, Number(tenderedInput || 0));
    const appliedPaid = Number(Math.min(cleanTendered, total).toFixed(2));
    const pending = Number(Math.max(0, total - appliedPaid).toFixed(2));
    const changeToReturn = Number(Math.max(0, cleanTendered - total).toFixed(2));

    setDraft((prev) => ({
      ...prev,
      paymentConfirmed: true,
      tenderedRupees: cleanTendered,
      paidRupees: appliedPaid,
      pendingRupees: pending,
      changeToReturnRupees: changeToReturn,
    }));
  }

  function listenYesNo() {
    if (!activeSpeechProvider.isSupported()) return;
    setListeningConfirm(true);
    activeSpeechProvider.startListening(language, {
      onInterim: () => {},
      onFinal: (text) => {
        setListeningConfirm(false);
        const lower = text.toLowerCase();
        if (/\b(yes|yeah|confirm|save|ok|aama|seri|sari|haan|ji|ஆமா|சரி|हाँ)\b/i.test(lower)) {
          if (!needsNewCustomerApproval && !needsPaymentChoice && !needsCustomerForCredit && (!hasShortStock || draft.forceAllowShortStock)) {
            onConfirm(draft);
          }
        } else if (/\b(no|cancel|stop|venda|vendam|nahi|ரத்து|नहीं)\b/i.test(lower)) {
          onCancel();
        }
      },
      onError: () => setListeningConfirm(false),
      onEnd: () => setListeningConfirm(false),
    });
  }

  const canConfirm =
    !isExecuting &&
    !needsNewCustomerApproval &&
    !needsPaymentChoice &&
    !needsCustomerForCredit &&
    (!hasShortStock || Boolean(draft.forceAllowShortStock));

  return (
    <div className="card" style={{ borderColor: 'var(--primary-green)', borderWidth: 2 }}>
      <div className="section-header" style={{ marginBottom: 8 }}>
        <div>
          <span className="pill pill-orange" style={{ marginBottom: 6 }}>
            CONFIRMATION REQUIRED
          </span>
          <h3 className="section-title">{t(language, 'saveThis')}</h3>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {activeSpeechProvider.isSupported() && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={listenYesNo}
              disabled={listeningConfirm || isExecuting}
            >
              <Mic size={14} /> {listeningConfirm ? 'Listening Yes/No…' : 'Say Yes / No'}
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setEditing((v) => !v)}
            disabled={isExecuting}
          >
            <Edit3 size={14} /> {t(language, 'edit')}
          </button>
        </div>
      </div>

      <p style={{ margin: '0 0 12px', fontWeight: 600, color: 'var(--deep-green)' }}>{spokenPrompt}</p>

      {warnings.length > 0 && (
        <div className="list-stack" style={{ marginBottom: 12 }}>
          {warnings.map((w, idx) => (
            <div
              key={`${w.code}-${idx}`}
              className="list-row"
              style={{
                background: w.severity === 'info' ? '#F6F9F6' : 'var(--soft-orange)',
                borderColor: w.severity === 'info' ? 'var(--border-subtle)' : '#F1C58D',
                padding: '10px 12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
                <AlertTriangle size={16} color={w.severity === 'info' ? 'var(--text-secondary)' : 'var(--status-warning)'} />
                <span>{w.message}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {draft.type === 'sale' && (
        <div className="list-stack" style={{ marginBottom: 14 }}>
          <div className="list-row">
            <span className="muted">Customer</span>
            <strong>
              {draft.customerName} {draft.isNewCustomer ? '(New)' : ''}
            </strong>
          </div>

          {draft.isNewCustomer && (
            <label className="list-row card-soft-orange" style={{ cursor: 'pointer' }}>
              <span style={{ fontWeight: 700, fontSize: 14 }}>
                New customer, {draft.customerName}. Add to directory?
              </span>
              <input
                type="checkbox"
                checked={Boolean(draft.createCustomer)}
                onChange={(e) => setDraft((p) => ({ ...p, createCustomer: e.target.checked }))}
                style={{ width: 22, height: 22 }}
              />
            </label>
          )}

          {hasShortStock && (
            <label className="list-row card-soft-orange" style={{ cursor: 'pointer' }}>
              <span style={{ fontWeight: 700, fontSize: 13 }}>
                Confirm physical stock is available despite low inventory count
              </span>
              <input
                type="checkbox"
                checked={Boolean(draft.forceAllowShortStock)}
                onChange={(e) => setDraft((p) => ({ ...p, forceAllowShortStock: e.target.checked }))}
                style={{ width: 22, height: 22 }}
              />
            </label>
          )}

          {(draft.items || []).map((item) => (
            <div className="list-row" key={item.productId} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong>{item.productName}</strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {item.quantity} {item.unit} × {formatRupees(item.unitPriceRupees)} / {item.unit}
                  </div>
                </div>
                <strong className="num">{formatRupees(item.lineTotalRupees)}</strong>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <span className="muted" style={{ fontSize: 12 }}>Qty ({item.unit}):</span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => updateItemQuantity(item.productId, item.quantity - (item.unit === 'kg' ? 0.25 : 1))}
                >
                  -
                </button>
                <input
                  type="number"
                  step="0.05"
                  min="0.05"
                  className="input-field"
                  style={{ width: 92, minHeight: 38, padding: '6px 10px' }}
                  value={item.quantity}
                  onChange={(e) => updateItemQuantity(item.productId, Number(e.target.value || 0.25))}
                  aria-label={`Quantity for ${item.productName}`}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => updateItemQuantity(item.productId, item.quantity + (item.unit === 'kg' ? 0.25 : 1))}
                >
                  +
                </button>
                {item.unit === 'kg' && (
                  <>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => updateItemQuantity(item.productId, 0.25)}>250g</button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => updateItemQuantity(item.productId, 0.5)}>500g</button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => updateItemQuantity(item.productId, 1)}>1 kg</button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => updateItemQuantity(item.productId, 2)}>2 kg</button>
                  </>
                )}
              </div>
            </div>
          ))}

          <div className="list-row" style={{ background: '#F9FCF9' }}>
            <span>Bill Total</span>
            <strong className="num" style={{ fontSize: 18 }}>{formatRupees(draft.totalRupees || 0)}</strong>
          </div>

          {(editing || needsPaymentChoice) && (
            <div className="card" style={{ padding: 12, borderColor: needsPaymentChoice ? 'var(--status-warning)' : 'var(--border-subtle)', background: needsPaymentChoice ? 'var(--soft-orange)' : '#FFFFFF' }}>
              <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 8 }}>
                {needsPaymentChoice ? 'Confirm Payment & Balance (Required)' : 'Cash Received / Payment Status'}
              </div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => applyTenderedAmount(draft.totalRupees || 0)}
                >
                  Paid Full ({formatRupees(draft.totalRupees || 0)})
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => applyTenderedAmount(0)}
                >
                  Credit / Udhar (₹0 Paid)
                </button>
                {[100, 200, 500].map((note) => (
                  <button
                    key={note}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => applyTenderedAmount(note)}
                  >
                    Gave ₹{note}
                  </button>
                ))}
              </div>
              <label>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                  Or enter exact cash/UPI amount customer gave (₹):
                </div>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  className="input-field"
                  placeholder="Enter cash given (e.g. 500 or 100)"
                  value={draft.tenderedRupees ?? ''}
                  onChange={(e) => {
                    if (e.target.value === '') {
                      setDraft((p) => ({ ...p, paymentConfirmed: false, tenderedRupees: null }));
                    } else {
                      applyTenderedAmount(Number(e.target.value));
                    }
                  }}
                />
              </label>
            </div>
          )}

          {needsCustomerForCredit && (
            <div className="card card-soft-orange" style={{ padding: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>
                Pending credit requires a customer name (cannot assign Udhar to Walk-in Customer):
              </div>
              <input
                className="input-field"
                placeholder="Enter customer name for Udhar"
                value={draft.customerName === 'Walk-in Customer' ? '' : draft.customerName || ''}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    customerName: e.target.value,
                    isNewCustomer: Boolean(e.target.value.trim()),
                    createCustomer: Boolean(e.target.value.trim()),
                  }))
                }
              />
            </div>
          )}

          {!needsPaymentChoice && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="list-row">
                <span className="muted">
                  {(draft.changeToReturnRupees || 0) > 0 ? 'Cash Tendered' : 'Amount Paid'}
                </span>
                <strong className="num" style={{ color: 'var(--status-success)' }}>
                  {formatRupees(
                    (draft.changeToReturnRupees || 0) > 0
                      ? draft.tenderedRupees || draft.paidRupees || 0
                      : draft.paidRupees || 0
                  )}
                </strong>
              </div>

              {(draft.changeToReturnRupees || 0) > 0 ? (
                <div className="list-row card-soft-green">
                  <span style={{ fontWeight: 700 }}>Change to Return</span>
                  <strong className="num" style={{ color: 'var(--deep-green)', fontSize: 17 }}>
                    {formatRupees(draft.changeToReturnRupees || 0)}
                  </strong>
                </div>
              ) : (
                <div className="list-row">
                  <span className="muted">Pending Balance</span>
                  <strong
                    className="num"
                    style={{ color: (draft.pendingRupees || 0) > 0 ? 'var(--status-warning)' : 'var(--status-success)' }}
                  >
                    {formatRupees(draft.pendingRupees || 0)}
                  </strong>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {draft.type === 'payment_received' && (
        <div className="list-stack" style={{ marginBottom: 14 }}>
          <div className="list-row">
            <span className="muted">Customer</span>
            <strong>{draft.customerName}</strong>
          </div>
          <div className="list-row">
            <span className="muted">Existing Credit</span>
            <strong className="num">{formatRupees(draft.previousBalanceRupees || 0)}</strong>
          </div>
          <div className="list-row">
            <span className="muted">Amount Received</span>
            {editing ? (
              <input
                type="number"
                className="input-field"
                style={{ width: 140 }}
                value={draft.amountRupees || 0}
                onChange={(e) => {
                  const amt = Math.max(0, Number(e.target.value || 0));
                  setDraft((p) => ({
                    ...p,
                    amountRupees: amt,
                    newBalanceRupees: Math.max(0, Number(((p.previousBalanceRupees || 0) - amt).toFixed(2))),
                  }));
                }}
              />
            ) : (
              <strong className="num" style={{ color: 'var(--status-success)', fontSize: 18 }}>
                {formatRupees(draft.amountRupees || 0)}
              </strong>
            )}
          </div>
          <div className="list-row" style={{ background: '#F9FCF9' }}>
            <span className="muted">New Pending Balance</span>
            <strong className="num">{formatRupees(draft.newBalanceRupees || 0)}</strong>
          </div>
        </div>
      )}

      {draft.type === 'expense' && (
        <div className="list-stack" style={{ marginBottom: 14 }}>
          <div className="list-row">
            <span className="muted">Category</span>
            <strong>{draft.category}</strong>
          </div>
          <div className="list-row">
            <span className="muted">Description</span>
            <span>{draft.description}</span>
          </div>
          <div className="list-row">
            <span className="muted">Amount</span>
            {editing ? (
              <input
                type="number"
                className="input-field"
                style={{ width: 140 }}
                value={draft.amountRupees || 0}
                onChange={(e) => setDraft((p) => ({ ...p, amountRupees: Math.max(0, Number(e.target.value || 0)) }))}
              />
            ) : (
              <strong className="num">{formatRupees(draft.amountRupees || 0)}</strong>
            )}
          </div>
        </div>
      )}

      {draft.type === 'purchase' && (
        <div className="list-stack" style={{ marginBottom: 14 }}>
          <div className="list-row">
            <span className="muted">Supplier</span>
            <strong>{draft.supplierName}</strong>
          </div>
          {(draft.items || []).map((i) => (
            <div className="list-row" key={i.productId}>
              <span>
                {i.quantity} {i.unit} {i.productName}
              </span>
              <strong className="num">{formatRupees(i.lineTotalRupees)}</strong>
            </div>
          ))}
          <div className="list-row">
            <span className="muted">Total Cost</span>
            <strong className="num">{formatRupees(draft.totalRupees || 0)}</strong>
          </div>
        </div>
      )}

      {draft.type === 'undo' && (
        <div className="list-stack" style={{ marginBottom: 14 }}>
          <div className="list-row card-soft-orange">
            <div>
              <div style={{ fontSize: 12, fontWeight: 700 }}>REVERSAL TARGET</div>
              <strong>{draft.summary}</strong>
            </div>
            <strong className="num">{draft.amountFormatted}</strong>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', gap: 10 }}>
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={isExecuting}>
          <X size={18} /> {t(language, 'cancel')}
        </button>
        <button
          type="button"
          className="btn btn-primary"
          style={{ flex: 1 }}
          disabled={!canConfirm}
          onClick={() => onConfirm(draft)}
        >
          <Check size={18} /> {isExecuting ? 'Saving…' : needsPaymentChoice ? 'Select Payment Status First' : t(language, 'confirmSave')}
        </button>
      </div>
    </div>
  );
};
