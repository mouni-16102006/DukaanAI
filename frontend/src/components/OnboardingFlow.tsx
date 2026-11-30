import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Globe2, Mic, Store } from 'lucide-react';
import { LANGUAGE_OPTIONS } from '../i18n/translations';
import { ShopProfile, SupportedLanguage } from '../types/dukaan';

interface Props {
  shop: ShopProfile;
  onComplete: (updates: Partial<ShopProfile> & { applyPresetCatalog?: boolean }) => Promise<void>;
}

export const OnboardingFlow: React.FC<Props> = ({ shop, onComplete }) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLanguage>(shop.preferredLanguage || 'tanglish');
  const [shopName, setShopName] = useState(shop.name || 'Sri Murugan Kirana Store');
  const [ownerName, setOwnerName] = useState(shop.ownerName || 'Karthik Sundaram');
  const [businessType, setBusinessType] = useState(shop.businessType || 'Kirana & General Store');
  const [city, setCity] = useState(shop.city || 'Chennai');
  const [currency, setCurrency] = useState(shop.currency || 'INR');
  const [saving, setSaving] = useState(false);

  async function handleFinish() {
    setSaving(true);
    try {
      await onComplete({
        name: shopName.trim() || 'My Kirana Shop',
        ownerName: ownerName.trim() || 'Shop Owner',
        preferredLanguage,
        businessType,
        city,
        currency,
        currencySymbol: currency === 'INR' ? '₹' : '$',
        onboardingCompleted: true,
        applyPresetCatalog: true,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="onboarding-wrap">
      <div className="onboarding-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="pill pill-green">Step {step} of 4</span>
          <span className="muted" style={{ fontSize: 12 }}>
            Team Operation Mole
          </span>
        </div>

        {step === 1 && (
          <>
            <div style={{ textAlign: 'center', padding: '12px 0' }}>
              <div
                className="brand-badge"
                style={{ width: 68, height: 68, fontSize: 28, margin: '0 auto 14px', borderRadius: 20 }}
              >
                D
              </div>
              <h1 style={{ margin: '0 0 6px', fontSize: 30, fontWeight: 800, letterSpacing: '-0.03em' }}>
                DUKAANAI
              </h1>
              <div style={{ color: 'var(--primary-green)', fontWeight: 700, fontSize: 16, marginBottom: 10 }}>
                Speak. Manage. Grow.
              </div>
              <p className="muted" style={{ fontSize: 16, margin: 0 }}>
                “Your shop management, powered by your voice.”
              </p>
            </div>

            <div className="card card-soft-green" style={{ padding: 14 }}>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>Built for Bharat&apos;s Kirana &amp; Retail Owners</div>
              <div className="muted" style={{ fontSize: 13 }}>
                Record sales, track udhar credit, check stock, and ask daily profit questions by speaking naturally
                in Tamil, Tanglish, Hindi, Hinglish, or English.
              </div>
            </div>

            <button className="btn btn-primary" style={{ width: '100%' }} onClick={() => setStep(2)}>
              Get Started <ArrowRight size={18} />
            </button>
          </>
        )}

        {step === 2 && (
          <>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <Globe2 size={20} color="var(--primary-green)" />
                <h2 className="section-title">Choose Your Language</h2>
              </div>
              <p className="muted" style={{ margin: 0 }}>
                Select your preferred script or mixed language. You can change this anytime from the top bar.
              </p>
            </div>

            <div className="lang-option-grid">
              {LANGUAGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`lang-option ${preferredLanguage === opt.id ? 'selected' : ''}`}
                  onClick={() => setPreferredLanguage(opt.id)}
                >
                  <span style={{ fontWeight: 800, fontSize: 16 }}>{opt.nativeLabel}</span>
                  <span className="muted" style={{ fontSize: 12 }}>
                    {opt.englishLabel}
                  </span>
                </button>
              ))}
            </div>

            <div className="card" style={{ padding: 12, background: '#FAFCF8' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 4 }}>
                EXAMPLE COMMAND
              </div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>
                “{LANGUAGE_OPTIONS.find((o) => o.id === preferredLanguage)?.samplePhrase}”
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn btn-secondary" onClick={() => setStep(1)}>
                Back
              </button>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => setStep(3)}>
                Continue <ArrowRight size={18} />
              </button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <Store size={20} color="var(--primary-green)" />
                <h2 className="section-title">Shop Profile</h2>
              </div>
              <p className="muted" style={{ margin: 0 }}>
                Quick setup so DukaanAI greets your customers and formats currency accurately.
              </p>
            </div>

            <div className="list-stack">
              <label>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Shop Name</div>
                <input
                  className="input-field"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="e.g., Sri Murugan Kirana Store"
                />
              </label>
              <label>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Owner Name</div>
                <input
                  className="input-field"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="e.g., Karthik Sundaram"
                />
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Business Type</div>
                  <select
                    className="input-field"
                    value={businessType}
                    onChange={(e) => setBusinessType(e.target.value)}
                  >
                    <option value="Kirana & General Store">Kirana &amp; General Store</option>
                    <option value="Street Vendor / Cart">Street Vendor / Cart</option>
                    <option value="Vegetables & Fruits">Vegetables &amp; Fruits</option>
                    <option value="Hardware / Electrical">Hardware / Electrical</option>
                  </select>
                </label>
                <label>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Currency</div>
                  <select className="input-field" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                    <option value="INR">INR (₹)</option>
                  </select>
                </label>
              </div>
              <label>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>City / Area</div>
                <input
                  className="input-field"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g., Chennai"
                />
              </label>
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn btn-secondary" onClick={() => setStep(2)}>
                Back
              </button>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => setStep(4)}>
                Continue <ArrowRight size={18} />
              </button>
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <div style={{ textAlign: 'center' }}>
              <div
                className="mic-main-btn"
                style={{ margin: '0 auto 14px', cursor: 'default', width: 82, height: 82 }}
              >
                <Mic size={34} />
              </div>
              <h2 className="section-title" style={{ fontSize: 22, marginBottom: 6 }}>
                Ready to Speak &amp; Manage!
              </h2>
              <p className="muted" style={{ margin: 0 }}>
                Tap the central green microphone anytime to record sales, track credit, update stock, or ask questions.
              </p>
            </div>

            <div className="list-stack">
              <div className="card card-soft-green" style={{ padding: 12 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>1. Credit Sale</div>
                <div style={{ fontSize: 13 }}>
                  “Ramesh ku 2 kg arisi, 1 oil packet, 300 rupees, 100 mattum kuduthaar.”
                </div>
              </div>
              <div className="card card-soft-orange" style={{ padding: 12 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>2. Payment Received</div>
                <div style={{ fontSize: 13 }}>“Ramesh innaiku 100 rupees kuduthaar.”</div>
              </div>
              <div className="card" style={{ padding: 12 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>3. Business Question</div>
                <div style={{ fontSize: 13 }}>“Yaaru innum kadan kudukkala?”</div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn btn-secondary" onClick={() => setStep(3)}>
                Back
              </button>
              <button className="btn btn-primary" style={{ flex: 1 }} disabled={saving} onClick={handleFinish}>
                <CheckCircle2 size={18} /> {saving ? 'Setting up...' : 'Open DukaanAI Dashboard'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
