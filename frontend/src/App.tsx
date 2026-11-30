import React, { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ConfirmationCard } from './components/ConfirmationCard';
import { LayoutShell } from './components/LayoutShell';
import { OnboardingFlow } from './components/OnboardingFlow';
import { VoiceStage } from './components/VoiceStage';
import { CreditPage } from './pages/CreditPage';
import { CustomersPage } from './pages/CustomersPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { ConversationTurn, HomeDashboard } from './pages/HomeDashboard';
import { InventoryPage } from './pages/InventoryPage';
import { ReportsPage } from './pages/ReportsPage';
import { SalesPage } from './pages/SalesPage';
import { SettingsPage } from './pages/SettingsPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { api } from './services/apiClient';
import { ttsProvider } from './services/tts/TtsProvider';
import {
  Customer,
  DashboardData,
  ExpenseRecord,
  NavTab,
  Product,
  ReportData,
  SaleRecord,
  ShopProfile,
  Supplier,
  SupportedLanguage,
  TrustWarning,
  VoicePreview,
} from './types/dukaan';

export function App() {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [report, setReport] = useState<ReportData | null>(null);
  const [reportPeriod, setReportPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [capabilities, setCapabilities] = useState<{
    database: string;
    aiExtractor: string;
    speechProviders: Record<string, unknown>;
  } | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [quickVoiceOpen, setQuickVoiceOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Voice Pipeline State
  const [isBusy, setIsBusy] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoMuteTts, setAutoMuteTts] = useState(false);
  const [lastTranscript, setLastTranscript] = useState('');
  const [lastReply, setLastReply] = useState('');
  const [detectedLanguageLabel, setDetectedLanguageLabel] = useState('Tanglish');
  const [extractionMode, setExtractionMode] = useState('deterministic_fallback');
  const [conversationTurns, setConversationTurns] = useState<ConversationTurn[]>([]);
  const [pendingConfirmation, setPendingConfirmation] = useState<{
    preview: VoicePreview;
    warnings: TrustWarning[];
    spokenPrompt: string;
    language: SupportedLanguage;
    idempotencyKey: string;
    signature?: string;
  } | null>(null);

  const speakIfAllowed = useCallback(
    (text: string, lang: SupportedLanguage) => {
      if (!text || autoMuteTts) return;
      ttsProvider.speak(text, lang, setIsSpeaking);
    },
    [autoMuteTts]
  );

  const refreshAll = useCallback(
    async (periodOverride?: 'daily' | 'weekly' | 'monthly') => {
      const targetPeriod = periodOverride || reportPeriod;
      const [dashRes, salesRes, invRes, custRes, expRes, supRes, repRes, healthRes] = await Promise.all([
        api.getDashboard(),
        api.getSales(),
        api.getInventory(),
        api.getCustomers(),
        api.getExpenses(),
        api.getSuppliers(),
        api.getReports(targetPeriod),
        api.health(),
      ]);
      setDashboard(dashRes);
      setSales(salesRes.sales);
      setProducts(invRes.products);
      setCustomers(custRes.customers);
      setExpenses(expRes.expenses);
      setSuppliers(supRes.suppliers);
      setReport(repRes);
      setCapabilities(healthRes.capabilities);
    },
    [reportPeriod]
  );

  useEffect(() => {
    refreshAll()
      .catch((err) => setLoadError((err as Error).message))
      .finally(() => setLoading(false));
  }, [refreshAll]);

  async function handleConfirmExecution(updatedPreview: VoicePreview) {
    if (!pendingConfirmation) return;
    setIsBusy(true);
    try {
      const res = await api.executeVoice({
        type: updatedPreview.type,
        preview: updatedPreview,
        language: pendingConfirmation.language,
        idempotencyKey: pendingConfirmation.idempotencyKey,
        signature: pendingConfirmation.signature,
      });
      setLastReply(res.spokenReply);
      speakIfAllowed(res.spokenReply, pendingConfirmation.language);
      setPendingConfirmation(null);
      await refreshAll();
    } catch (err) {
      setLastReply(`Error: ${(err as Error).message}`);
    } finally {
      setIsBusy(false);
    }
  }

  async function handleTranscript(transcript: string) {
    if (!dashboard) return;
    setIsBusy(true);
    setLastTranscript(transcript);
    try {
      const res = await api.interpretVoice({
        transcript,
        preferredLanguage: dashboard.shop.preferredLanguage,
        sessionId: 'shop-main',
      });

      setDetectedLanguageLabel(res.languageLabel);
      setExtractionMode(res.extractionMode);
      const replyLang = (res.language || dashboard.shop.preferredLanguage) as SupportedLanguage;

      if (res.stage === 'confirm_signal' && pendingConfirmation) {
        if (res.signal === 'confirm_yes') {
          await handleConfirmExecution(pendingConfirmation.preview);
          return;
        }
        if (res.signal === 'confirm_no') {
          setPendingConfirmation(null);
          const msg = 'Cancelled. Nothing was saved.';
          setLastReply(msg);
          speakIfAllowed(msg, replyLang);
          return;
        }
      }

      if (res.stage === 'confirm' && res.preview) {
        setPendingConfirmation({
          preview: res.preview,
          warnings: res.warnings || [],
          spokenPrompt: res.spokenReply,
          language: replyLang,
          idempotencyKey: `voice-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          signature: res.signature,
        });
        setLastReply(res.spokenReply);
        speakIfAllowed(res.spokenReply, replyLang);
        return;
      }

      if (res.stage === 'answered') {
        setPendingConfirmation(null);
        setLastReply(res.spokenReply);
        speakIfAllowed(res.spokenReply, replyLang);
        setConversationTurns((prev) => [
          {
            id: `turn-${Date.now()}`,
            userText: transcript,
            assistantText: res.spokenReply,
            languageLabel: res.languageLabel,
            queryData: res.queryData,
          },
          ...prev.slice(0, 9),
        ]);
        return;
      }

      // Clarify stage
      setLastReply(res.spokenReply);
      speakIfAllowed(res.spokenReply, replyLang);
    } catch (err) {
      setLastReply(`Error: ${(err as Error).message}`);
    } finally {
      setIsBusy(false);
    }
  }

  async function handleTriggerUndo(transactionId: string) {
    if (!dashboard) return;
    setIsBusy(true);
    try {
      const res = await api.undoTransaction({
        transactionId,
        language: dashboard.shop.preferredLanguage,
      });
      setLastReply(res.spokenReply);
      speakIfAllowed(res.spokenReply, dashboard.shop.preferredLanguage);
      await refreshAll();
    } catch (err) {
      setLastReply(`Undo failed: ${(err as Error).message}`);
    } finally {
      setIsBusy(false);
    }
  }

  async function handleChangeLanguage(lang: SupportedLanguage) {
    await api.updateShop({ preferredLanguage: lang });
    await refreshAll();
  }

  async function handleUpdateShop(patch: Partial<ShopProfile> & { applyPresetCatalog?: boolean }) {
    await api.updateShop(patch);
    await refreshAll();
  }

  if (loading) {
    return (
      <div className="onboarding-wrap">
        <div className="onboarding-card" style={{ textAlign: 'center' }}>
          <div className="brand-badge" style={{ margin: '0 auto' }}>
            D
          </div>
          <strong>Loading DukaanAI…</strong>
        </div>
      </div>
    );
  }

  if (loadError || !dashboard) {
    return (
      <div className="onboarding-wrap">
        <div className="onboarding-card">
          <h2 className="section-title">Backend Connection Issue</h2>
          <p className="muted">{loadError || 'Unable to load shop database.'}</p>
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!dashboard.shop.onboardingCompleted) {
    return <OnboardingFlow shop={dashboard.shop} onComplete={handleUpdateShop} />;
  }

  const symbol = dashboard.shop.currencySymbol || '₹';

  return (
    <LayoutShell
      shop={dashboard.shop}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onChangeLanguage={handleChangeLanguage}
      onQuickVoiceOpen={() => setQuickVoiceOpen(true)}
    >
      {activeTab === 'home' && (
        <HomeDashboard
          dashboard={dashboard}
          preferredLanguage={dashboard.shop.preferredLanguage}
          detectedLanguageLabel={detectedLanguageLabel}
          extractionMode={extractionMode}
          isBusy={isBusy}
          isSpeaking={isSpeaking}
          autoMuteTts={autoMuteTts}
          lastTranscript={lastTranscript}
          lastReply={lastReply}
          pendingConfirmation={pendingConfirmation}
          conversationTurns={conversationTurns}
          onToggleMute={() => {
            ttsProvider.stop();
            setAutoMuteTts((m) => !m);
          }}
          onStopSpeaking={() => ttsProvider.stop()}
          onSubmitTranscript={handleTranscript}
          onConfirmAction={handleConfirmExecution}
          onCancelConfirmation={() => {
            setPendingConfirmation(null);
            setLastReply('Cancelled. Nothing was saved.');
          }}
          onTriggerUndo={handleTriggerUndo}
          onNavigate={setActiveTab}
        />
      )}

      {activeTab === 'sales' && (
        <SalesPage sales={sales} products={products} customers={customers} symbol={symbol} onRefresh={refreshAll} />
      )}

      {activeTab === 'inventory' && (
        <InventoryPage
          products={products}
          businessType={dashboard.shop.businessType}
          symbol={symbol}
          onRefresh={refreshAll}
        />
      )}

      {activeTab === 'customers' && <CustomersPage customers={customers} symbol={symbol} onRefresh={refreshAll} />}

      {activeTab === 'credit' && (
        <CreditPage
          customers={customers}
          symbol={symbol}
          onSpeakTopThree={() => {
            setActiveTab('home');
            handleTranscript('Yaaru innum kadan kudukkala?');
          }}
          onRefresh={refreshAll}
        />
      )}

      {activeTab === 'expenses' && <ExpensesPage expenses={expenses} symbol={symbol} onRefresh={refreshAll} />}

      {activeTab === 'suppliers' && (
        <SuppliersPage suppliers={suppliers} products={products} symbol={symbol} onRefresh={refreshAll} />
      )}

      {activeTab === 'reports' && (
        <ReportsPage
          report={report}
          period={reportPeriod}
          symbol={symbol}
          onChangePeriod={async (p) => {
            setReportPeriod(p);
            await refreshAll(p);
          }}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsPage
          shop={dashboard.shop}
          capabilities={capabilities}
          onSaveShop={handleUpdateShop}
          onReplayOnboarding={() => handleUpdateShop({ onboardingCompleted: false })}
          onResetDemo={async () => {
            await api.resetDemo(true);
            setConversationTurns([]);
            setPendingConfirmation(null);
            setLastReply('Demo shop records reset cleanly.');
            await refreshAll();
          }}
        />
      )}

      {quickVoiceOpen && activeTab !== 'home' && (
        <div className="modal-backdrop" onClick={() => setQuickVoiceOpen(false)}>
          <div className="modal-sheet list-stack" onClick={(e) => e.stopPropagation()}>
            <div className="section-header" style={{ marginBottom: 0 }}>
              <h3 className="section-title">Quick Voice Assistant</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setQuickVoiceOpen(false)}>
                <X size={16} /> Close
              </button>
            </div>
            <VoiceStage
              preferredLanguage={dashboard.shop.preferredLanguage}
              detectedLanguageLabel={detectedLanguageLabel}
              isBusy={isBusy}
              isSpeaking={isSpeaking}
              lastTranscript={lastTranscript}
              lastReply={lastReply}
              extractionMode={extractionMode}
              autoMuteTts={autoMuteTts}
              onToggleMute={() => {
                ttsProvider.stop();
                setAutoMuteTts((m) => !m);
              }}
              onStopSpeaking={() => ttsProvider.stop()}
              onSubmitTranscript={handleTranscript}
            />
            {pendingConfirmation && (
              <ConfirmationCard
                preview={pendingConfirmation.preview}
                warnings={pendingConfirmation.warnings}
                language={pendingConfirmation.language}
                spokenPrompt={pendingConfirmation.spokenPrompt}
                isExecuting={isBusy}
                onConfirm={handleConfirmExecution}
                onCancel={() => setPendingConfirmation(null)}
              />
            )}
          </div>
        </div>
      )}
    </LayoutShell>
  );
}

export default App;
