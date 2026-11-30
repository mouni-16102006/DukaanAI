import {
  Customer,
  DashboardData,
  ExpenseRecord,
  Product,
  ReportData,
  SaleRecord,
  ShopProfile,
  Supplier,
  VoiceInterpretResponse,
  VoicePreview,
} from '../types/dukaan';

const BASE = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL || '';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  health: () =>
    request<{
      status: string;
      capabilities: {
        database: string;
        aiExtractor: string;
        speechProviders: Record<string, unknown>;
      };
    }>('/api/health'),
  getShop: () => request<ShopProfile>('/api/shop'),
  updateShop: (patch: Partial<ShopProfile> & { applyPresetCatalog?: boolean }) =>
    request<ShopProfile>('/api/shop', { method: 'PUT', body: JSON.stringify(patch) }),
  getDashboard: () => request<DashboardData>('/api/dashboard'),

  interpretVoice: (payload: { transcript: string; preferredLanguage: string; sessionId?: string }) =>
    request<VoiceInterpretResponse>('/api/voice/interpret', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  transcribeAudio: (payload: { audioBase64: string; mimeType: string; language: string }) =>
    request<{ transcribed: boolean; provider?: string; transcript?: string; message?: string }>('/api/voice/transcribe', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  executeVoice: (payload: {
    type: VoicePreview['type'];
    preview: VoicePreview;
    language: string;
    idempotencyKey: string;
    signature?: string;
  }) =>
    request<{ executed: boolean; result: Record<string, unknown>; spokenReply: string; dashboard: DashboardData }>(
      '/api/voice/execute',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  undoTransaction: (payload: { transactionId?: string | null; language: string }) =>
    request<{ executed: boolean; spokenReply: string; dashboard: DashboardData }>('/api/voice/undo', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getSales: () => request<{ sales: SaleRecord[] }>('/api/sales'),
  createManualSale: (payload: {
    customerId?: string | null;
    createCustomerName?: string | null;
    items: Array<{ productId: string; quantity: number }>;
    paidRupees: number;
    notes?: string;
  }) =>
    request<{ result: Record<string, unknown>; dashboard: DashboardData }>('/api/sales', {
      method: 'POST',
      body: JSON.stringify({ ...payload, source: 'manual' }),
    }),

  getInventory: () => request<{ products: Product[] }>('/api/inventory'),
  createProduct: (payload: {
    name: string;
    category: string;
    unit: string;
    purchasePriceRupees: number;
    sellingPriceRupees: number;
    stockQty: number;
    minStockQty: number;
  }) => request<{ product: Product }>('/api/inventory', { method: 'POST', body: JSON.stringify(payload) }),
  updateProduct: (id: string, patch: Partial<Product>) =>
    request<{ product: Product }>(`/api/inventory/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  addAlias: (payload: { productId: string; alias: string; language?: string }) =>
    request<{ products: Product[] }>('/api/inventory/aliases', { method: 'POST', body: JSON.stringify(payload) }),
  bulkUpdateInventory: (
    items: Array<{
      id?: string;
      name: string;
      category?: string;
      unit: string;
      purchasePriceRupees?: number;
      sellingPriceRupees: number;
      stockQty?: number;
      minStockQty?: number;
    }>
  ) =>
    request<{ products: Product[]; dashboard: DashboardData }>('/api/inventory/bulk', {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),
  applyStorePreset: (businessType: string) =>
    request<{ products: Product[]; dashboard: DashboardData }>('/api/inventory/preset', {
      method: 'POST',
      body: JSON.stringify({ businessType }),
    }),

  getCustomers: () => request<{ customers: Customer[] }>('/api/customers'),
  createCustomer: (payload: { name: string; phone?: string; notes?: string }) =>
    request<{ customer: Customer }>('/api/customers', { method: 'POST', body: JSON.stringify(payload) }),
  getCustomerLedger: (id: string) =>
    request<{ customer: Customer; entries: Array<Record<string, unknown>> }>(`/api/customers/${id}/ledger`),

  recordPayment: (payload: { customerId: string; amountRupees: number; method?: string; notes?: string }) =>
    request<{ result: Record<string, unknown>; dashboard: DashboardData }>('/api/payments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getExpenses: () => request<{ expenses: ExpenseRecord[] }>('/api/expenses'),
  createExpense: (payload: { category: string; description: string; amountRupees: number }) =>
    request<{ result: Record<string, unknown>; dashboard: DashboardData }>('/api/expenses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getSuppliers: () => request<{ suppliers: Supplier[] }>('/api/suppliers'),
  createPurchase: (payload: {
    supplierId: string;
    items: Array<{ productId: string; quantity: number }>;
    paidRupees: number;
    notes?: string;
  }) =>
    request<{ result: Record<string, unknown>; dashboard: DashboardData }>('/api/suppliers/purchases', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  paySupplier: (supplierId: string, payload: { amountRupees: number; method?: string }) =>
    request<{ result: Record<string, unknown>; dashboard: DashboardData }>(`/api/suppliers/${supplierId}/pay`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getReports: (period: 'daily' | 'weekly' | 'monthly') => request<ReportData>(`/api/reports?period=${period}`),
  resetDemo: (keepOnboarding = true) =>
    request<{ reset: boolean; dashboard: DashboardData }>('/api/demo/reset', {
      method: 'POST',
      body: JSON.stringify({ keepOnboarding }),
    }),
};
