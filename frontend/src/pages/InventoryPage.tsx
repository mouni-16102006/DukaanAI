import React, { useEffect, useState } from 'react';
import { Edit3, Package, Plus, Sparkles, Upload } from 'lucide-react';
import { formatRupees } from '../i18n/translations';
import { api } from '../services/apiClient';
import { Product } from '../types/dukaan';

interface Props {
  products: Product[];
  businessType: string;
  symbol: string;
  onRefresh: () => Promise<void>;
}

const WEIGHT_UNITS = ['kg', '500g', '250g', '100g', 'litre', '500ml', 'dozen', 'bunch', 'packet', 'piece', 'bar', 'cup', 'bottle', 'meter', 'roll', 'tin'];
const STORE_TYPES = ['Vegetables & Fruits', 'Kirana & General Store', 'Street Vendor / Cart', 'Hardware / Electrical'];

export const InventoryPage: React.FC<Props> = ({ products, businessType, symbol, onRefresh }) => {
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [showBulkPrices, setShowBulkPrices] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    unit: string;
    sellingPriceRupees: string;
    purchasePriceRupees: string;
    stockQty: string;
    minStockQty: string;
  }>({ unit: 'kg', sellingPriceRupees: '0', purchasePriceRupees: '0', stockQty: '0', minStockQty: '5' });

  const [bulkRows, setBulkRows] = useState<
    Array<{ id: string; name: string; unit: string; sellingPriceRupees: string; purchasePriceRupees: string; stockQty: string }>
  >([]);
  const [selectedPreset, setSelectedPreset] = useState(businessType || 'Kirana & General Store');
  const [aliasTargetId, setAliasTargetId] = useState<string>(products[0]?.id || '');
  const [aliasText, setAliasText] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    category: businessType === 'Vegetables & Fruits' ? 'Fresh Vegetables' : 'General',
    unit: 'kg',
    purchasePriceRupees: '30',
    sellingPriceRupees: '45',
    stockQty: '20',
    minStockQty: '5',
  });

  useEffect(() => {
    setSelectedPreset(businessType);
  }, [businessType]);

  useEffect(() => {
    if (products.length > 0 && !products.some((p) => p.id === aliasTargetId)) {
      setAliasTargetId(products[0].id);
    }
    setBulkRows(
      products.map((p) => ({
        id: p.id,
        name: p.name,
        unit: p.unit,
        sellingPriceRupees: String(p.sellingPriceRupees),
        purchasePriceRupees: String(p.purchasePriceRupees),
        stockQty: String(p.stockQty),
      }))
    );
  }, [products, aliasTargetId]);

  const filtered = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.category.toLowerCase().includes(search.toLowerCase()) ||
      p.aliases.some((a) => a.alias.toLowerCase().includes(search.toLowerCase()))
  );

  async function adjustStock(p: Product, delta: number) {
    const nextQty = Math.max(0, Number((p.stockQty + delta).toFixed(2)));
    await api.updateProduct(p.id, { stockQty: nextQty });
    await onRefresh();
  }

  function startEditProduct(p: Product) {
    setEditingId(p.id);
    setEditDraft({
      unit: p.unit,
      sellingPriceRupees: String(p.sellingPriceRupees),
      purchasePriceRupees: String(p.purchasePriceRupees),
      stockQty: String(p.stockQty),
      minStockQty: String(p.minStockQty),
    });
  }

  async function saveEditProduct(productId: string) {
    setSaving(true);
    try {
      await api.updateProduct(productId, {
        unit: editDraft.unit,
        sellingPriceRupees: Number(editDraft.sellingPriceRupees),
        purchasePriceRupees: Number(editDraft.purchasePriceRupees),
        stockQty: Number(editDraft.stockQty),
        minStockQty: Number(editDraft.minStockQty),
      });
      setEditingId(null);
      setMessage('Updated price, weight unit, and stock.');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveBulkPrices() {
    setSaving(true);
    setMessage(null);
    try {
      await api.bulkUpdateInventory(
        bulkRows.map((r) => ({
          id: r.id,
          name: r.name,
          unit: r.unit,
          sellingPriceRupees: Number(r.sellingPriceRupees),
          purchasePriceRupees: Number(r.purchasePriceRupees),
          stockQty: Number(r.stockQty),
        }))
      );
      setShowBulkPrices(false);
      setMessage('Saved all selling prices & weight units!');
      await onRefresh();
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const items: Array<{
      name: string;
      category?: string;
      unit: string;
      purchasePriceRupees?: number;
      sellingPriceRupees: number;
      stockQty?: number;
    }> = [];

    for (let i = 0; i < lines.length; i += 1) {
      const cols = lines[i].split(',').map((c) => c.trim());
      if (i === 0 && /name/i.test(cols[0])) continue; // skip header row
      if (cols.length < 3) continue;
      // Format: name,unit,sellingPriceRupees,purchasePriceRupees,stockQty,category
      const name = cols[0];
      const unit = cols[1] || 'kg';
      const sellingPriceRupees = Number(cols[2]);
      const purchasePriceRupees = cols[3] !== undefined && cols[3] !== '' ? Number(cols[3]) : 0;
      const stockQty = cols[4] !== undefined && cols[4] !== '' ? Number(cols[4]) : 10;
      const category = cols[5] || 'General';
      if (name && Number.isFinite(sellingPriceRupees) && sellingPriceRupees > 0) {
        items.push({ name, unit, sellingPriceRupees, purchasePriceRupees, stockQty, category });
      }
    }

    if (items.length === 0) {
      setMessage('CSV had no valid rows. Expected: name,unit,sellingPrice,purchasePrice,stockQty,category');
      return;
    }

    setSaving(true);
    try {
      await api.bulkUpdateInventory(items);
      setMessage(`Uploaded ${items.length} products & weight prices from CSV!`);
      setShowBulkPrices(false);
      await onRefresh();
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setSaving(false);
      e.target.value = '';
    }
  }

  function downloadSampleCsv() {
    const header = 'name,unit,sellingPriceRupees,purchasePriceRupees,stockQty,category';
    const rows = products.map(
      (p) => `${p.name},${p.unit},${p.sellingPriceRupees},${p.purchasePriceRupees},${p.stockQty},${p.category}`
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dukaanai-price-list.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleSwitchPreset() {
    setSaving(true);
    setMessage(null);
    try {
      await api.applyStorePreset(selectedPreset);
      setMessage(`Switched store catalog to "${selectedPreset}".`);
      await onRefresh();
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    await api.createProduct({
      name: form.name,
      category: form.category,
      unit: form.unit,
      purchasePriceRupees: Number(form.purchasePriceRupees),
      sellingPriceRupees: Number(form.sellingPriceRupees),
      stockQty: Number(form.stockQty),
      minStockQty: Number(form.minStockQty),
    });
    setForm({ ...form, name: '' });
    setShowAdd(false);
    setMessage('Added new product!');
    await onRefresh();
  }

  async function handleTeachAlias(e: React.FormEvent) {
    e.preventDefault();
    if (!aliasTargetId || !aliasText.trim()) return;
    try {
      await api.addAlias({ productId: aliasTargetId, alias: aliasText.trim(), language: 'custom' });
      setMessage(`Learned alias "${aliasText.trim()}"!`);
      setAliasText('');
      await onRefresh();
    } catch (err) {
      setMessage((err as Error).message);
    }
  }

  return (
    <div className="list-stack" style={{ gap: 16 }}>
      <div className="section-header" style={{ flexWrap: 'wrap' }}>
        <div>
          <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Package size={20} color="var(--primary-green)" /> Inventory, Prices by Weight &amp; Aliases
          </h2>
          <div className="muted">Upload selling prices per kg/500g/250g/unit, switch store catalog, or teach aliases</div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowBulkPrices((v) => !v)}>
            <Upload size={15} /> Bulk Price &amp; Weight Upload
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAdd((v) => !v)}>
            <Plus size={16} /> Add Product
          </button>
        </div>
      </div>

      {message && (
        <div className="card card-soft-green" style={{ padding: '10px 14px', fontWeight: 700, fontSize: 14 }}>
          {message}
        </div>
      )}

      {/* Store Type Preset Switcher */}
      <div className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 14 }}>Store Category Catalog ({businessType})</div>
          <div className="muted" style={{ fontSize: 12 }}>Switch starter products &amp; regional aliases for your shop type</div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <select
            className="input-field"
            style={{ width: 'auto', minHeight: 40 }}
            value={selectedPreset}
            onChange={(e) => setSelectedPreset(e.target.value)}
          >
            {STORE_TYPES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleSwitchPreset} disabled={saving}>
            Load Store Catalog
          </button>
        </div>
      </div>

      {/* Bulk Price-by-Weight Table + CSV Upload */}
      {showBulkPrices && (
        <div className="card list-stack" style={{ borderColor: 'var(--primary-green)', borderWidth: 1.5 }}>
          <div className="section-header" style={{ flexWrap: 'wrap', marginBottom: 4 }}>
            <div>
              <h3 className="section-title">Upload / Edit Selling Prices by Weight</h3>
              <div className="muted" style={{ fontSize: 12 }}>
                Set selling price per kg, 500g, 250g, dozen, bunch, or packet — or upload a `.csv` file.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={downloadSampleCsv}>
                Download CSV Template
              </button>
              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={14} /> Upload CSV
                <input type="file" accept=".csv,.txt" onChange={handleCsvUpload} style={{ display: 'none' }} />
              </label>
            </div>
          </div>

          <div className="list-stack" style={{ gap: 8, overflowX: 'auto' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(110px, 1.3fr) 95px 90px 90px 80px',
                gap: 8,
                fontSize: 11,
                fontWeight: 700,
                color: 'var(--text-secondary)',
                minWidth: 480,
              }}
            >
              <span>PRODUCT</span>
              <span>WEIGHT/UNIT</span>
              <span>SELL PRICE ({symbol})</span>
              <span>COST ({symbol})</span>
              <span>STOCK</span>
            </div>
            {bulkRows.map((row, idx) => (
              <div
                key={row.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(110px, 1.3fr) 95px 90px 90px 80px',
                  gap: 8,
                  alignItems: 'center',
                  minWidth: 480,
                }}
              >
                <strong style={{ fontSize: 14 }}>{row.name}</strong>
                <select
                  className="input-field"
                  style={{ minHeight: 38, padding: '6px 8px' }}
                  value={row.unit}
                  onChange={(e) => {
                    const next = [...bulkRows];
                    next[idx].unit = e.target.value;
                    setBulkRows(next);
                  }}
                >
                  {WEIGHT_UNITS.map((u) => (
                    <option key={u} value={u}>
                      per {u}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  className="input-field"
                  style={{ minHeight: 38, padding: '6px 8px' }}
                  title="Selling Price (₹)"
                  value={row.sellingPriceRupees}
                  onChange={(e) => {
                    const next = [...bulkRows];
                    next[idx].sellingPriceRupees = e.target.value;
                    setBulkRows(next);
                  }}
                />
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  className="input-field"
                  style={{ minHeight: 38, padding: '6px 8px' }}
                  title="Purchase Cost (₹)"
                  value={row.purchasePriceRupees}
                  onChange={(e) => {
                    const next = [...bulkRows];
                    next[idx].purchasePriceRupees = e.target.value;
                    setBulkRows(next);
                  }}
                />
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  className="input-field"
                  style={{ minHeight: 38, padding: '6px 8px' }}
                  title="Stock Qty"
                  value={row.stockQty}
                  onChange={(e) => {
                    const next = [...bulkRows];
                    next[idx].stockQty = e.target.value;
                    setBulkRows(next);
                  }}
                />
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowBulkPrices(false)}>
              Close
            </button>
            <button type="button" className="btn btn-primary btn-sm" disabled={saving} onClick={handleSaveBulkPrices}>
              {saving ? 'Saving…' : 'Save All Prices & Weights'}
            </button>
          </div>
        </div>
      )}

      {showAdd && (
        <form className="card list-stack" onSubmit={handleAddProduct}>
          <h3 className="section-title">Add New Product</h3>
          <input
            className="input-field"
            required
            placeholder="Product name (e.g., Mango / Tomato)"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <input
              className="input-field"
              placeholder="Category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            />
            <select
              className="input-field"
              value={form.unit}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
            >
              {WEIGHT_UNITS.map((u) => (
                <option key={u} value={u}>
                  Price per {u}
                </option>
              ))}
            </select>
            <label>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Purchase Cost ({symbol})</div>
              <input
                type="number"
                className="input-field"
                value={form.purchasePriceRupees}
                onChange={(e) => setForm({ ...form, purchasePriceRupees: e.target.value })}
              />
            </label>
            <label>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Selling Price ({symbol} per {form.unit})</div>
              <input
                type="number"
                className="input-field"
                value={form.sellingPriceRupees}
                onChange={(e) => setForm({ ...form, sellingPriceRupees: e.target.value })}
              />
            </label>
            <label>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Initial Stock ({form.unit})</div>
              <input
                type="number"
                step="0.5"
                className="input-field"
                value={form.stockQty}
                onChange={(e) => setForm({ ...form, stockQty: e.target.value })}
              />
            </label>
            <label>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Min Stock Alert</div>
              <input
                type="number"
                step="0.5"
                className="input-field"
                value={form.minStockQty}
                onChange={(e) => setForm({ ...form, minStockQty: e.target.value })}
              />
            </label>
          </div>
          <button type="submit" className="btn btn-primary">
            Save Product
          </button>
        </form>
      )}

      {/* Teach Custom Voice Alias */}
      <form className="card card-soft-green list-stack" onSubmit={handleTeachAlias}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
          <Sparkles size={18} color="var(--primary-green)" /> Teach DukaanAI a Local Product Name
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8 }}>
          <select
            className="input-field"
            value={aliasTargetId || products[0]?.id || ''}
            onChange={(e) => setAliasTargetId(e.target.value)}
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <input
            className="input-field"
            placeholder="Local alias (e.g., naatu thakkali)"
            value={aliasText}
            onChange={(e) => setAliasText(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">
            Teach
          </button>
        </div>
      </form>

      <input
        className="input-field"
        placeholder="Search products or regional aliases (e.g., thakkali, vengayam, arisi)…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <div className="list-stack">
        {filtered.map((p) => (
          <div className="card" key={p.id}>
            <div className="section-header" style={{ marginBottom: 6 }}>
              <div>
                <strong>{p.name}</strong>
                <div className="muted" style={{ fontSize: 12 }}>
                  {p.category} • Buy {formatRupees(p.purchasePriceRupees, symbol)} • Sell{' '}
                  <strong>{formatRupees(p.sellingPriceRupees, symbol)}</strong> / {p.unit}
                </div>
              </div>
              <span className={`pill ${p.isLowStock ? 'pill-error' : 'pill-green'} num`}>
                {p.stockQty} {p.unit} {p.isLowStock ? '(Low)' : ''}
              </span>
            </div>

            {editingId === p.id ? (
              <div className="card" style={{ padding: 12, background: '#FAFCF8', marginBottom: 10 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginBottom: 8 }}>
                  <label>
                    <div style={{ fontSize: 11, fontWeight: 700 }}>Weight / Unit</div>
                    <select
                      className="input-field"
                      value={editDraft.unit}
                      onChange={(e) => setEditDraft({ ...editDraft, unit: e.target.value })}
                    >
                      {WEIGHT_UNITS.map((u) => (
                        <option key={u} value={u}>
                          per {u}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <div style={{ fontSize: 11, fontWeight: 700 }}>Selling Price ({symbol} / {editDraft.unit})</div>
                    <input
                      type="number"
                      step="0.5"
                      className="input-field"
                      value={editDraft.sellingPriceRupees}
                      onChange={(e) => setEditDraft({ ...editDraft, sellingPriceRupees: e.target.value })}
                    />
                  </label>
                  <label>
                    <div style={{ fontSize: 11, fontWeight: 700 }}>Purchase Price ({symbol})</div>
                    <input
                      type="number"
                      step="0.5"
                      className="input-field"
                      value={editDraft.purchasePriceRupees}
                      onChange={(e) => setEditDraft({ ...editDraft, purchasePriceRupees: e.target.value })}
                    />
                  </label>
                  <label>
                    <div style={{ fontSize: 11, fontWeight: 700 }}>Current Stock ({editDraft.unit})</div>
                    <input
                      type="number"
                      step="0.5"
                      className="input-field"
                      value={editDraft.stockQty}
                      onChange={(e) => setEditDraft({ ...editDraft, stockQty: e.target.value })}
                    />
                  </label>
                </div>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingId(null)}>
                    Cancel
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" disabled={saving} onClick={() => saveEditProduct(p.id)}>
                    Save Changes
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                {p.aliases.slice(0, 7).map((a) => (
                  <span key={a.id} className="pill pill-neutral" style={{ fontSize: 11 }}>
                    {a.alias}
                  </span>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <span className="muted" style={{ fontSize: 12 }}>
                Alert below {p.minStockQty} {p.unit}
              </span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => startEditProduct(p)}>
                  <Edit3 size={14} /> Edit Price &amp; Weight
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => adjustStock(p, -1)}>
                  -1
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => adjustStock(p, 5)}>
                  +5 Restock
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
