import React, { useState } from 'react';
import {
  BarChart3,
  BookOpenCheck,
  Home,
  Menu,
  Mic,
  Package,
  ReceiptIndianRupee,
  Settings,
  ShoppingBag,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { LANGUAGE_OPTIONS } from '../i18n/translations';
import { NavTab, ShopProfile, SupportedLanguage } from '../types/dukaan';

interface Props {
  shop: ShopProfile;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onChangeLanguage: (lang: SupportedLanguage) => void;
  onQuickVoiceOpen: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
  { id: 'home', label: 'Home', icon: <Home size={18} /> },
  { id: 'sales', label: 'Sales', icon: <ShoppingBag size={18} /> },
  { id: 'inventory', label: 'Inventory', icon: <Package size={18} /> },
  { id: 'customers', label: 'Customers', icon: <Users size={18} /> },
  { id: 'credit', label: 'Credit', icon: <BookOpenCheck size={18} /> },
  { id: 'expenses', label: 'Expenses', icon: <ReceiptIndianRupee size={18} /> },
  { id: 'suppliers', label: 'Suppliers', icon: <Truck size={18} /> },
  { id: 'reports', label: 'Reports', icon: <BarChart3 size={18} /> },
  { id: 'settings', label: 'Settings', icon: <Settings size={18} /> },
];

export const LayoutShell: React.FC<Props> = ({
  shop,
  activeTab,
  onSelectTab,
  onChangeLanguage,
  onQuickVoiceOpen,
  children,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);

  const mobilePrimary: NavTab[] = ['home', 'sales', 'credit', 'inventory'];
  const mobileSecondary = NAV_ITEMS.filter((n) => !mobilePrimary.includes(n.id));

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand-mark">
          <div className="brand-badge">D</div>
          <div style={{ minWidth: 0 }}>
            <div className="brand-title">DukaanAI</div>
            <div className="brand-subtitle">{shop.name}</div>
          </div>
        </div>

        <div className="header-actions">
          <select
            className="lang-select"
            value={shop.preferredLanguage}
            onChange={(e) => onChangeLanguage(e.target.value as SupportedLanguage)}
            aria-label="Preferred language"
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.nativeLabel}
              </option>
            ))}
          </select>
        </div>
      </header>

      <div className="app-body">
        <aside className="desktop-sidebar" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`sidebar-nav-btn ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => onSelectTab(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </aside>

        <main className="main-content">{children}</main>
      </div>

      {activeTab !== 'home' && (
        <button
          type="button"
          className="floating-mic-fab"
          onClick={onQuickVoiceOpen}
          aria-label="Open voice assistant"
          title="Speak a command"
        >
          <Mic size={24} />
        </button>
      )}

      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {NAV_ITEMS.filter((i) => mobilePrimary.includes(i.id)).map((item) => (
          <button
            key={item.id}
            type="button"
            className={`mobile-nav-btn ${activeTab === item.id ? 'active' : ''}`}
            onClick={() => {
              setMoreOpen(false);
              onSelectTab(item.id);
            }}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
        <button
          type="button"
          className={`mobile-nav-btn ${mobileSecondary.some((s) => s.id === activeTab) ? 'active' : ''}`}
          onClick={() => setMoreOpen(true)}
        >
          <Menu size={18} />
          <span>More</span>
        </button>
      </nav>

      {moreOpen && (
        <div className="modal-backdrop" onClick={() => setMoreOpen(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="section-header">
              <h3 className="section-title">All Shop Modules</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setMoreOpen(false)}>
                <X size={16} /> Close
              </button>
            </div>
            <div className="list-stack">
              {mobileSecondary.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="list-row"
                  style={{ cursor: 'pointer', width: '100%', textAlign: 'left' }}
                  onClick={() => {
                    onSelectTab(item.id);
                    setMoreOpen(false);
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {item.icon}
                    <strong>{item.label}</strong>
                  </div>
                  <span className="muted">Open</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
