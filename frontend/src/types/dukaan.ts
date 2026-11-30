export type SupportedLanguage = 'ta' | 'tanglish' | 'hi' | 'hinglish' | 'en' | 'auto';

export type NavTab =
  | 'home'
  | 'sales'
  | 'inventory'
  | 'customers'
  | 'credit'
  | 'expenses'
  | 'suppliers'
  | 'reports'
  | 'settings';

export interface ShopProfile {
  id: string;
  name: string;
  ownerName: string;
  preferredLanguage: SupportedLanguage;
  currency: string;
  currencySymbol: string;
  businessType: string;
  city: string;
  phone: string;
  onboardingCompleted: boolean;
  highAmountThresholdRupees: number;
}

export interface ProductAlias {
  id: string;
  alias: string;
  language: string;
  isCustom: boolean;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  unit: string;
  purchasePriceRupees: number;
  sellingPriceRupees: number;
  stockQty: number;
  minStockQty: number;
  isLowStock: boolean;
  aliases: ProductAlias[];
  updatedAt: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  notes: string;
  outstandingBalanceRupees: number;
  outstandingBalancePaise: number;
  totalBilledRupees: number;
  totalPaidRupees: number;
  lastTransactionAt: string | null;
}

export interface SaleItem {
  id: string;
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  unitPriceRupees: number;
  lineTotalRupees: number;
}

export interface SaleRecord {
  id: string;
  customerId: string | null;
  customerName: string;
  totalRupees: number;
  paidRupees: number;
  pendingRupees: number;
  paymentStatus: 'paid' | 'partial' | 'credit';
  source: string;
  transcript: string | null;
  isVoided: boolean;
  createdAt: string;
  items: SaleItem[];
}

export interface ExpenseRecord {
  id: string;
  category: string;
  description: string;
  amountRupees: number;
  source: string;
  isVoided: boolean;
  createdAt: string;
}

export interface SupplierPurchase {
  id: string;
  totalRupees: number;
  paidRupees: number;
  pendingRupees: number;
  isVoided: boolean;
  createdAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  category: string;
  pendingBalanceRupees: number;
  totalPurchasedRupees: number;
  totalPaidRupees: number;
  recentPurchases: SupplierPurchase[];
}

export interface TransactionHistoryItem {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  summary: string;
  amountRupees: number;
  isReversible: boolean;
  isReversed: boolean;
  createdAt: string;
}

export interface DashboardData {
  shop: ShopProfile;
  metrics: {
    todaySalesRupees: number;
    todaySalesPaise: number;
    yesterdaySalesRupees: number;
    yesterdaySalesPaise: number;
    moneyCollectedRupees: number;
    outstandingCreditRupees: number;
    debtorCount: number;
    todayExpensesRupees: number;
    estimatedProfitRupees: number;
    todaySaleCount: number;
    lowStockCount: number;
  };
  lowStockProducts: Product[];
  bestSellingToday: {
    productId: string;
    productName: string;
    unit: string;
    totalQty: number;
    totalRevenueRupees: number;
  } | null;
  recentTransactions: TransactionHistoryItem[];
  latestReversible: TransactionHistoryItem | null;
}

export interface TrustWarning {
  code: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
}

export interface VoicePreviewItem {
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  unitPriceRupees: number;
  lineTotalRupees: number;
  availableStock: number;
}

export interface VoicePreview {
  type: 'sale' | 'payment_received' | 'expense' | 'purchase' | 'undo';
  customerId?: string | null;
  customerName?: string;
  isNewCustomer?: boolean;
  createCustomer?: boolean;
  paymentConfirmed?: boolean;
  existingBalanceRupees?: number;
  items?: VoicePreviewItem[];
  totalRupees?: number;
  tenderedRupees?: number | null;
  paidRupees?: number;
  pendingRupees?: number;
  changeToReturnRupees?: number;
  spokenTotalRupees?: number | null;
  overrideTotalRupees?: number | null;
  forceAllowShortStock?: boolean;
  amountRupees?: number;
  previousBalanceRupees?: number;
  newBalanceRupees?: number;
  method?: string;
  category?: string;
  description?: string;
  supplierId?: string | null;
  supplierName?: string;
  transactionId?: string;
  summary?: string;
  amountFormatted?: string;
  transcript?: string;
  language?: string;
  notes?: string;
}

export interface VoiceInterpretResponse {
  stage: 'confirm' | 'answered' | 'clarify' | 'confirm_signal';
  intent?: string;
  signal?: 'confirm_yes' | 'confirm_no';
  language: string;
  languageLabel: string;
  extractionMode: string;
  confidence?: number;
  signature?: string;
  warnings?: TrustWarning[];
  preview?: VoicePreview;
  queryData?: Record<string, unknown>;
  spokenReply: string;
}

export interface ReorderSuggestion {
  productId: string;
  productName: string;
  unit: string;
  currentStock: number;
  minStockLevel: number;
  soldLast7Days: number;
  avgDailyMovement: number;
  suggestedReorderQty: number;
  estimatedCostRupees: number;
  isEstimate: true;
  disclaimer: string;
}

export interface ReportData {
  period: 'daily' | 'weekly' | 'monthly';
  totals: {
    salesRupees: number;
    collectedRupees: number;
    outstandingCreditRupees: number;
    creditExtendedPeriodRupees: number;
    expensesRupees: number;
    estimatedProfitRupees: number;
    saleCount: number;
  };
  bestSelling: Array<{
    productId: string;
    productName: string;
    unit: string;
    totalQty: number;
    revenueRupees: number;
  }>;
  reorderSuggestions: ReorderSuggestion[];
}
