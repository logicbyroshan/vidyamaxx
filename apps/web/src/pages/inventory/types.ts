export interface StockOption {
  id: string;
  sku_code: string;
  item_name: string;
  category?: string;
  quantity_on_hand: number;
  reorder_threshold?: number;
  unit_label: string;
}

export interface AssetOption {
  id: string;
  asset_tag: string;
  asset_name: string;
  location_room: string;
  purchase_value_inr: string;
  condition_status: string;
  last_service_notes?: string;
}

export type StockIssueStatus = 'issued' | 'partially_returned' | 'returned';

export interface StockIssueItem {
  id: string;
  item: string;
  sku_code: string;
  item_name: string;
  unit_label: string;
  item_quantity_on_hand: number;
  issued_to: string;
  purpose: string;
  quantity_issued: number;
  quantity_returned: number;
  quantity_remaining: number;
  status: StockIssueStatus;
  issued_on: string;
  returned_at: string | null;
  created_at: string;
}

export interface StockIssuesResponse {
  results: StockIssueItem[];
  stock: StockOption[];
  summary: {
    active_issues: number;
    total_units_issued: number;
    total_units_outstanding: number;
  };
}

export type MaintenanceType = 'preventive' | 'corrective' | 'calibration' | 'inspection';
export type MaintenanceStatus = 'scheduled' | 'in_progress' | 'completed';

export interface AssetMaintenanceItem {
  id: string;
  asset: string;
  asset_tag: string;
  asset_name: string;
  location_room: string;
  asset_condition_status: string;
  maintenance_type: MaintenanceType;
  vendor_or_technician: string;
  reported_issue: string;
  resolution_notes: string;
  cost_inr: string;
  scheduled_date: string;
  completed_at: string | null;
  status: MaintenanceStatus;
  created_at: string;
}

export interface AssetMaintenanceResponse {
  results: AssetMaintenanceItem[];
  assets: AssetOption[];
  summary: {
    open_count: number;
    completed_count: number;
    total_cost_inr: string;
  };
}

export type DisposalMethod = 'auction' | 'scrap' | 'donation' | 'write_off' | 'recycle';

export interface InventoryDisposalItem {
  id: string;
  target_type: 'asset' | 'stock';
  asset: string | null;
  asset_tag: string | null;
  asset_name: string | null;
  stock_item: string | null;
  sku_code: string | null;
  stock_item_name: string | null;
  unit_label: string | null;
  quantity: number;
  disposal_method: DisposalMethod;
  disposal_date: string;
  salvage_value_inr: string;
  reason: string;
  approved_by_name: string;
  reference_code: string;
  created_at: string;
}

export interface InventoryDisposalsResponse {
  results: InventoryDisposalItem[];
  assets: AssetOption[];
  stock: StockOption[];
  summary: {
    total_records: number;
    assets_retired: number;
    stock_units_written_off: number;
    total_salvage_inr: string;
  };
}

export const FIELD_CLASS =
  'h-9 w-full min-w-0 rounded-[4px] border border-border bg-background px-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary';

export function localIsoDate(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 86_400_000);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function formatInr(value: string | number | null | undefined, locale: string): string {
  const num = Number(value ?? 0);
  return (Number.isFinite(num) ? num : 0).toLocaleString(locale, {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function extractApiError(error: unknown, fallback: string): string {
  const errObj = error as { response?: { data?: unknown } } | null;
  const data = errObj?.response?.data;
  if (!data) return fallback;
  if (typeof data === 'string') return data;
  if (Array.isArray(data) && data.length > 0) return String(data[0]);
  if (typeof data === 'object') {
    const record = data as Record<string, unknown>;
    if (typeof record.detail === 'string') return record.detail;
    if (typeof record.message === 'string') return record.message;
    for (const val of Object.values(record)) {
      if (typeof val === 'string' && val.trim()) return val;
      if (Array.isArray(val) && val.length > 0 && typeof val[0] === 'string') return val[0];
    }
  }
  return fallback;
}
