import React, { useState } from 'react';
import { RefreshCw, Settings, ShieldCheck } from 'lucide-react';
import { LANGUAGE_OPTIONS } from '../i18n/translations';
import { EXTERNAL_SPEECH_ADAPTERS, activeSpeechProvider } from '../services/speech/SpeechProvider';
import { ShopProfile, SupportedLanguage } from '../types/dukaan';

interface Props {
  shop: ShopProfile;
  capabilities: {
    database: string;
    aiExtractor: string;
    speechProviders: Record<string, unknown>;
  } | null;
  onSaveShop: (patch: Partial<ShopProfile> & { applyPresetCatalog?: boolean }) => Promise<void>;
  onReplayOnboarding: () => Promise<void>;
  onResetDemo: () => Promise<void>;
}

const STORE_TYPES = [
  'Kirana & General Store',
  'Vegetables & Fruits',
  'Street Vendor / Cart',
  'Hardware / Electrical',
];

export const SettingsPage: React.FC<Props> = ({
  shop,
  capabilities,
  onSaveShop,
  onReplayOnboarding,
  onResetDemo,
}) => {
  const [name, setName] = useState(shop.name);
  const [ownerName, setOwnerName] = useState(shop.ownerName);
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLanguage>(shop.preferredLanguage);
  const [businessType, setBusinessType] = useState(shop.businessType || 'Kirana & General Store');
  const [applyPresetCatalog, setApplyPresetCatalog] = useState(false);
  const [city, setCity] = useState(shop.city);
  const [highThreshold, setHighThreshold] = useState(String(shop.highAmountThresholdRupees || 5000));
  const [savedNotice, setSavedNotice] = useState('');

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    await onSaveShop({
      name,
      ownerName,
      preferredLanguage,
      businessType,
      applyPresetCatalog: applyPresetCatalog || businessType !== shop.businessType,
      city,
      highAmountThresholdRupees: Number(highThreshold || 5000),
    });
    setApplyPresetCatalog(false);
    setSavedNotice('Settings saved to SQLite database.');
    setTimeout(() => setSavedNotice(''), 3000);
  }

  return (
    <div className="list-stack" style={{ gap: 16 }}>
      <div>
        <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Settings size={20} color="var(--primary-green)" /> Settings &amp; Engine Status
        </h2>
        <div className="muted">Store profile, language preferences, trust thresholds, and provider adapters</div>
      </div>

      <form className="card list-stack" onSubmit={handleSave}>
        <h3 className="section-title">Shop Profile</h3>
        <label>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Shop Name</div>
          <input className="input-field" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Owner Name</div>
          <input className="input-field" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <label>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Default Language</div>
            <select
              className="input-field"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as SupportedLanguage)}
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.nativeLabel} ({opt.englishLabel})
                </option>
              ))}
            </select>
          </label>
          <label>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Large Amount Warning (₹)</div>
            <input
              type="number"
              className="input-field"
              value={highThreshold}
              onChange={(e) => setHighThreshold(e.target.value)}
            />
          </label>
        </div>
        <label>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Store Business Type</div>
          <select className="input-field" value={businessType} onChange={(e) => setBusinessType(e.target.value)}>
            {STORE_TYPES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
          <input
            type="checkbox"
            checked={applyPresetCatalog || businessType !== shop.businessType}
            onChange={(e) => setApplyPresetCatalog(e.target.checked)}
          />
          Load starter products &amp; regional aliases for selected business type
        </label>
        <label>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>City</div>
          <input className="input-field" value={city} onChange={(e) => setCity(e.target.value)} />
        </label>
        <button type="submit" className="btn btn-primary">
          Save Shop Settings
        </button>
        {savedNotice && <div style={{ color: 'var(--status-success)', fontWeight: 700 }}>{savedNotice}</div>}
      </form>

      <section className="card list-stack">
        <h3 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <ShieldCheck size={18} color="var(--primary-green)" /> Voice, AI &amp; Privacy Status
        </h3>
        <div className="list-row">
          <span>Active Speech Capture</span>
          <span className={`pill ${activeSpeechProvider.isSupported() ? 'pill-green' : 'pill-orange'}`}>
            {activeSpeechProvider.displayName} ({activeSpeechProvider.isSupported() ? 'Supported' : 'Text Fallback'})
          </span>
        </div>
        <div className="list-row">
          <span>Intent Extraction Engine</span>
          <span className="pill pill-green">{capabilities?.aiExtractor || 'deterministic_multilingual_fallback'}</span>
        </div>
        <div className="list-row">
          <span>Persistent Storage</span>
          <span className="pill pill-green">{capabilities?.database || 'sqlite (node:sqlite)'}</span>
        </div>
        <div className="muted" style={{ fontSize: 12 }}>
          Privacy: Audio is never stored on disk; only confirmed structured transactions and optional text transcripts
          are saved in your local shop database.
        </div>

        <div style={{ fontWeight: 700, fontSize: 13, marginTop: 6 }}>Replaceable External Speech Adapters</div>
        {EXTERNAL_SPEECH_ADAPTERS.map((adapter) => (
          <div className="list-row" key={adapter.id}>
            <div>
              <strong>{adapter.displayName}</strong>
              <div className="muted" style={{ fontSize: 12 }}>
                {adapter.intendedLanguages} — {adapter.notes}
              </div>
            </div>
            <span className="pill pill-neutral">Not Configured</span>
          </div>
        ))}
      </section>

      <section className="card list-stack">
        <h3 className="section-title">Demo &amp; Onboarding Controls</h3>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={onReplayOnboarding}>
            Replay 4-Screen Onboarding
          </button>
          <button type="button" className="btn btn-danger" onClick={onResetDemo}>
            <RefreshCw size={16} /> Reset Demo Data
          </button>
        </div>
      </section>
    </div>
  );
};
