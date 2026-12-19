import {
  BUSINESS_TYPES,
  INVENTORY_CATEGORIES,
  MENU_CATEGORIES,
  STAFF_ROLES,
  STAFF_SHIFTS,
  STAFF_STATUSES,
  TABLE_STATUSES,
  TABLE_ZONES,
  WAITER_CALL_REASONS,
} from '../types/cafe';
import type {
  CafeProfile,
  CafeTable,
  InventoryCategory,
  InventoryItem,
  MenuCategory,
  MenuItem,
  Order,
  OrderItem,
  OrderStatus,
  StaffMember,
  WaiterCallReason,
} from '../types/cafe';

export const DEFAULT_GST_RATE = 0.05; // Standard 5% Indian restaurant GST (2.5% CGST + 2.5% SGST)
export const TABLE_CODE_PATTERN = /^[A-Z0-9-]+$/;
export const SKU_PATTERN = /^[A-Z0-9-]+$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const FSSAI_PATTERN = /^[0-9]{14}$/;
export const PINCODE_PATTERN = /^[0-9]{6}$/;

export type InventoryStockState = 'in_stock' | 'low_stock' | 'out_of_stock';

export interface SalesMetrics {
  todayRevenue: number;
  yesterdayRevenue: number;
  revenueDeltaPct: number | null;
  totalOrdersToday: number;
  completedOrdersToday: number;
  activeQueueCount: number;
  averageOrderValue: number;
  lowStockCount: number;
  outOfStockCount: number;
  inventoryValue: number;
}

export interface DailyRevenuePoint {
  dateKey: string;
  label: string;
  revenue: number;
  orders: number;
}

export interface CategoryRevenuePoint {
  category: MenuCategory;
  revenue: number;
  units: number;
  sharePct: number;
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundStock(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

export function getServingUnit(stockUnit: string): {
  unit: string;
  factor: number;
  step: number;
  min: number;
  placeholder: string;
} {
  const clean = stockUnit.trim();
  const lower = clean.toLowerCase();
  if (lower === 'kg') {
    return { unit: 'g', factor: 1000, step: 1, min: 1, placeholder: '10' };
  }
  if (lower === 'l' || lower === 'liter' || lower === 'litre') {
    return { unit: 'ml', factor: 1000, step: 5, min: 1, placeholder: '200' };
  }
  if (lower === 'g' || lower === 'ml') {
    return { unit: clean, factor: 1, step: 1, min: 1, placeholder: lower === 'g' ? '10' : '200' };
  }
  return { unit: clean || 'pcs', factor: 1, step: 0.5, min: 0.1, placeholder: '1' };
}

export function toServingAmount(stockAmount: number, stockUnit: string): number {
  const { factor } = getServingUnit(stockUnit);
  return roundStock(stockAmount * factor);
}

export function fromServingAmount(servingAmount: number, stockUnit: string): number {
  const { factor } = getServingUnit(stockUnit);
  return roundStock(servingAmount / factor);
}

export function formatServingAmount(stockAmount: number, stockUnit: string): string {
  const info = getServingUnit(stockUnit);
  const value = roundStock(stockAmount * info.factor);
  const formatted = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 }).format(value);
  return `${formatted} ${info.unit}`;
}

export function formatStockEquivalent(stockAmount: number, stockUnit: string): string | null {
  const lower = stockUnit.trim().toLowerCase();
  if (lower === 'kg') {
    const grams = roundStock(stockAmount * 1000);
    return `${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(grams)} g`;
  }
  if (lower === 'l' || lower === 'liter' || lower === 'litre') {
    const ml = roundStock(stockAmount * 1000);
    return `${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(ml)} ml`;
  }
  return null;
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatCompactDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
}

export function formatOrderTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

export function getDayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getInventoryStatus(currentStock: number, reorderLevel: number): InventoryStockState {
  if (currentStock <= 0) return 'out_of_stock';
  if (currentStock <= reorderLevel) return 'low_stock';
  return 'in_stock';
}

export function computeInventoryValue(items: Pick<InventoryItem, 'currentStock' | 'unitCost'>[]): number {
  const total = items.reduce(
    (sum, item) => sum + Math.max(0, item.currentStock) * Math.max(0, item.unitCost),
    0
  );
  return roundMoney(total);
}

export function calculateCartTotals(
  items: Pick<OrderItem, 'price' | 'quantity'>[],
  gstRatePercent: number = 5
): { subtotal: number; tax: number; cgst: number; sgst: number; total: number } {
  const subtotal = roundMoney(
    items.reduce((sum, item) => sum + Math.max(0, item.price) * Math.max(0, item.quantity), 0)
  );
  const rate = Math.max(0, Math.min(28, gstRatePercent)) / 100;
  const tax = roundMoney(subtotal * rate);
  const cgst = roundMoney(tax / 2);
  const sgst = roundMoney(tax - cgst);
  const total = roundMoney(subtotal + tax);
  return { subtotal, tax, cgst, sgst, total };
}

export function buildUpiPaymentUri(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  orderNumber: string;
}): string {
  const cleanUpi = params.upiId.trim();
  const pn = encodeURIComponent(params.payeeName.trim() || 'Cafe');
  const am = params.amount.toFixed(2);
  const tn = encodeURIComponent(`Order ${params.orderNumber}`);
  return `upi://pay?pa=${encodeURIComponent(cleanUpi)}&pn=${pn}&am=${am}&cu=INR&tn=${tn}`;
}

export function computeSalesMetrics(
  orders: Order[],
  inventory: InventoryItem[],
  now: Date = new Date()
): SalesMetrics {
  const todayKey = getDayKey(now);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = getDayKey(yesterday);

  let todayRevenue = 0;
  let yesterdayRevenue = 0;
  let totalOrdersToday = 0;
  let completedOrdersToday = 0;
  let nonCancelledTodayCount = 0;
  let activeQueueCount = 0;

  for (const order of orders) {
    if (order.status === 'pending' || order.status === 'preparing' || order.status === 'ready') {
      activeQueueCount += 1;
    }

    const orderDate = new Date(order.createdAt);
    if (Number.isNaN(orderDate.getTime())) continue;
    const key = getDayKey(orderDate);

    if (key === todayKey) {
      totalOrdersToday += 1;
      if (order.status !== 'cancelled') {
        todayRevenue += order.total;
        nonCancelledTodayCount += 1;
      }
      if (order.status === 'completed') {
        completedOrdersToday += 1;
      }
    } else if (key === yesterdayKey && order.status !== 'cancelled') {
      yesterdayRevenue += order.total;
    }
  }

  todayRevenue = roundMoney(todayRevenue);
  yesterdayRevenue = roundMoney(yesterdayRevenue);

  const revenueDeltaPct =
    yesterdayRevenue > 0
      ? Math.round(((todayRevenue - yesterdayRevenue) / yesterdayRevenue) * 100)
      : null;

  const averageOrderValue =
    nonCancelledTodayCount > 0 ? roundMoney(todayRevenue / nonCancelledTodayCount) : 0;

  let lowStockCount = 0;
  let outOfStockCount = 0;
  for (const item of inventory) {
    const status = getInventoryStatus(item.currentStock, item.reorderLevel);
    if (status === 'out_of_stock') outOfStockCount += 1;
    else if (status === 'low_stock') lowStockCount += 1;
  }

  return {
    todayRevenue,
    yesterdayRevenue,
    revenueDeltaPct,
    totalOrdersToday,
    completedOrdersToday,
    activeQueueCount,
    averageOrderValue,
    lowStockCount,
    outOfStockCount,
    inventoryValue: computeInventoryValue(inventory),
  };
}

export function buildDailyRevenueSeries(
  orders: Order[],
  days: number,
  now: Date = new Date()
): DailyRevenuePoint[] {
  const safeDays = Math.max(1, Math.min(90, Math.floor(days)));
  const buckets = new Map<string, DailyRevenuePoint>();

  for (let i = safeDays - 1; i >= 0; i -= 1) {
    const date = new Date(now);
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - i);
    const key = getDayKey(date);
    buckets.set(key, {
      dateKey: key,
      label: date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
      revenue: 0,
      orders: 0,
    });
  }

  for (const order of orders) {
    if (order.status === 'cancelled') continue;
    const orderDate = new Date(order.createdAt);
    if (Number.isNaN(orderDate.getTime())) continue;
    const bucket = buckets.get(getDayKey(orderDate));
    if (bucket) {
      bucket.revenue = roundMoney(bucket.revenue + order.total);
      bucket.orders += 1;
    }
  }

  return Array.from(buckets.values());
}

export function buildCategoryBreakdown(orders: Order[]): CategoryRevenuePoint[] {
  const map = new Map<MenuCategory, { revenue: number; units: number }>();

  for (const order of orders) {
    if (order.status === 'cancelled') continue;
    for (const item of order.items) {
      const existing = map.get(item.category) ?? { revenue: 0, units: 0 };
      existing.revenue = roundMoney(existing.revenue + item.price * item.quantity);
      existing.units += item.quantity;
      map.set(item.category, existing);
    }
  }

  const totalRevenue = Array.from(map.values()).reduce((sum, entry) => sum + entry.revenue, 0);

  return Array.from(map.entries())
    .map(([category, entry]) => ({
      category,
      revenue: entry.revenue,
      units: entry.units,
      sharePct: totalRevenue > 0 ? Math.round((entry.revenue / totalRevenue) * 100) : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);
}

const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  return VALID_TRANSITIONS[from].includes(to);
}

export function getNextOrderStatus(status: OrderStatus): OrderStatus | null {
  if (status === 'pending') return 'preparing';
  if (status === 'preparing') return 'ready';
  if (status === 'ready') return 'completed';
  return null;
}

export function buildTableQrUrl(
  origin: string,
  tableCode: string,
  cafeId?: string
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanCode = tableCode.trim().toUpperCase();
  const base = `${cleanOrigin}/?view=menu&table=${encodeURIComponent(cleanCode)}`;
  if (cafeId && cafeId.trim()) {
    return `${base}&cafe=${encodeURIComponent(cafeId.trim())}`;
  }
  return base;
}

export function validateCafeProfileInput(
  input: Partial<Omit<CafeProfile, 'createdAt' | 'updatedAt'>>
): ValidationResult {
  const errors: Record<string, string> = {};

  const cafeName = (input.cafeName ?? '').trim();
  if (!cafeName) errors.cafeName = 'Cafe / Hotel name is required.';
  else if (cafeName.length > 80) errors.cafeName = 'Name must be 80 characters or fewer.';

  if (!input.businessType || !BUSINESS_TYPES.includes(input.businessType)) {
    errors.businessType = 'Select a business type.';
  }

  const ownerName = (input.ownerName ?? '').trim();
  if (!ownerName) errors.ownerName = 'Owner name is required.';
  else if (ownerName.length > 80) errors.ownerName = 'Owner name must be 80 characters or fewer.';

  const email = (input.email ?? '').trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email) || email.length > 120) {
    errors.email = 'Enter a valid email address.';
  }

  const phoneDigits = (input.phone ?? '').replace(/\D/g, '');
  if (phoneDigits.length < 10 || phoneDigits.length > 13) {
    errors.phone = 'Enter a valid 10-digit mobile number.';
  }

  const gstin = (input.gstin ?? '').trim().toUpperCase();
  if (gstin && !GSTIN_PATTERN.test(gstin)) {
    errors.gstin = 'GSTIN must be 15 characters (e.g. 27AABCU9603R1ZM).';
  }

  const fssai = (input.fssaiId ?? '').trim();
  if (fssai && !FSSAI_PATTERN.test(fssai)) {
    errors.fssaiId = 'FSSAI ID must be exactly 14 digits.';
  }

  const pincode = (input.pincode ?? '').trim();
  if (pincode && !PINCODE_PATTERN.test(pincode)) {
    errors.pincode = 'PIN code must be 6 digits.';
  }

  const upiId = (input.upiId ?? '').trim();
  if (upiId && !upiId.includes('@')) {
    errors.upiId = 'Enter a valid UPI ID (e.g. cafe@upi).';
  }

  if (
    typeof input.gstRate !== 'number' ||
    Number.isNaN(input.gstRate) ||
    input.gstRate < 0 ||
    input.gstRate > 28
  ) {
    errors.gstRate = 'GST rate must be between 0% and 28%.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateMenuItemInput(
  input: Partial<Omit<MenuItem, 'id' | 'createdAt' | 'updatedAt'>>
): ValidationResult {
  const errors: Record<string, string> = {};
  const name = (input.name ?? '').trim();
  if (!name) errors.name = 'Item name is required.';
  else if (name.length > 80) errors.name = 'Name must be 80 characters or fewer.';

  if (!input.category || !MENU_CATEGORIES.includes(input.category)) {
    errors.category = 'Select a valid menu category.';
  }

  if (
    typeof input.price !== 'number' ||
    Number.isNaN(input.price) ||
    input.price <= 0 ||
    input.price > 50000
  ) {
    errors.price = 'Price must be between ₹1 and ₹50,000.';
  }

  const description = (input.description ?? '').trim();
  if (description.length > 280) {
    errors.description = 'Description must be 280 characters or fewer.';
  }

  if (
    typeof input.prepTimeMins !== 'number' ||
    Number.isNaN(input.prepTimeMins) ||
    input.prepTimeMins < 0 ||
    input.prepTimeMins > 120
  ) {
    errors.prepTimeMins = 'Prep time must be between 0 and 120 minutes.';
  }

  if (input.dietaryNotes && input.dietaryNotes.length > 80) {
    errors.dietaryNotes = 'Notes must be 80 characters or fewer.';
  }

  if (input.imageUrl) {
    const trimmedUrl = input.imageUrl.trim();
    if (trimmedUrl.length > 250000) {
      errors.imageUrl = 'Image is too large. Please choose a smaller photo or paste an HTTPS link.';
    } else if (!isSafeImageUrl(trimmedUrl)) {
      errors.imageUrl = 'Use a valid photo upload (JPG/PNG/WebP) or an http(s):// image URL.';
    }
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed);
}

export function validateTableInput(
  input: Partial<Omit<CafeTable, 'id' | 'createdAt' | 'updatedAt'>>,
  existingCodes: string[] = []
): ValidationResult {
  const errors: Record<string, string> = {};
  const code = (input.code ?? '').trim().toUpperCase();

  if (code.length < 2 || code.length > 20 || !TABLE_CODE_PATTERN.test(code)) {
    errors.code = 'Code must be 2–20 uppercase letters, numbers, or hyphens (e.g. T-01).';
  } else if (existingCodes.map((c) => c.toUpperCase()).includes(code)) {
    errors.code = `Table code ${code} already exists.`;
  }

  const name = (input.name ?? '').trim();
  if (!name) errors.name = 'Table name is required.';
  else if (name.length > 60) errors.name = 'Table name must be 60 characters or fewer.';

  if (!input.zone || !TABLE_ZONES.includes(input.zone)) {
    errors.zone = 'Select a valid seating area.';
  }

  if (
    typeof input.capacity !== 'number' ||
    !Number.isInteger(input.capacity) ||
    input.capacity < 1 ||
    input.capacity > 30
  ) {
    errors.capacity = 'Capacity must be a whole number between 1 and 30.';
  }

  if (!input.status || !TABLE_STATUSES.includes(input.status)) {
    errors.status = 'Select a valid table status.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateInventoryItemInput(
  input: Partial<Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt'>>
): ValidationResult {
  const errors: Record<string, string> = {};
  const sku = (input.sku ?? '').trim().toUpperCase();

  if (sku.length < 2 || sku.length > 32 || !SKU_PATTERN.test(sku)) {
    errors.sku = 'SKU must be 2–32 uppercase letters, numbers, or hyphens.';
  }

  const name = (input.name ?? '').trim();
  if (!name) errors.name = 'Item name is required.';
  else if (name.length > 80) errors.name = 'Name must be 80 characters or fewer.';

  if (!input.category || !INVENTORY_CATEGORIES.includes(input.category)) {
    errors.category = 'Select a valid inventory category.';
  }

  if (
    typeof input.currentStock !== 'number' ||
    Number.isNaN(input.currentStock) ||
    input.currentStock < 0 ||
    input.currentStock > 100000
  ) {
    errors.currentStock = 'Current stock must be between 0 and 1,00,000.';
  }

  if (
    typeof input.reorderLevel !== 'number' ||
    Number.isNaN(input.reorderLevel) ||
    input.reorderLevel < 0 ||
    input.reorderLevel > 100000
  ) {
    errors.reorderLevel = 'Par level must be between 0 and 1,00,000.';
  }

  const unit = (input.unit ?? '').trim();
  if (!unit || unit.length > 16) {
    errors.unit = 'Unit is required (max 16 chars, e.g. kg, L, pcs).';
  }

  if (
    typeof input.unitCost !== 'number' ||
    Number.isNaN(input.unitCost) ||
    input.unitCost < 0 ||
    input.unitCost > 100000
  ) {
    errors.unitCost = 'Unit cost must be between ₹0 and ₹1,00,000.';
  }

  if ((input.supplier ?? '').trim().length > 80) {
    errors.supplier = 'Supplier must be 80 characters or fewer.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateStaffMemberInput(
  input: Partial<Omit<StaffMember, 'id' | 'createdAt' | 'updatedAt'>>
): ValidationResult {
  const errors: Record<string, string> = {};
  const name = (input.name ?? '').trim();
  if (!name) errors.name = 'Full name is required.';
  else if (name.length > 80) errors.name = 'Name must be 80 characters or fewer.';

  const email = (input.email ?? '').trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email) || email.length > 120) {
    errors.email = 'Enter a valid email address.';
  }

  if (input.phone && input.phone.length > 30) {
    errors.phone = 'Phone must be 30 characters or fewer.';
  }

  if (!input.role || !STAFF_ROLES.includes(input.role)) {
    errors.role = 'Select a valid role.';
  }

  if (!input.shift || !STAFF_SHIFTS.includes(input.shift)) {
    errors.shift = 'Select a valid shift.';
  }

  if (!input.status || !STAFF_STATUSES.includes(input.status)) {
    errors.status = 'Select a valid status.';
  }

  if (
    typeof input.hourlyRate !== 'number' ||
    Number.isNaN(input.hourlyRate) ||
    input.hourlyRate < 0 ||
    input.hourlyRate > 5000
  ) {
    errors.hourlyRate = 'Rate must be between ₹0 and ₹5,000/hr.';
  }

  if (!(input.hireDate ?? '').trim()) {
    errors.hireDate = 'Joining date is required.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function deductInventoryForOrder(
  inventory: InventoryItem[],
  menuItems: MenuItem[],
  orderItems: OrderItem[]
): InventoryItem[] {
  const usageMap = new Map<string, number>();

  for (const orderItem of orderItems) {
    const menuItem = menuItems.find((m) => m.id === orderItem.menuItemId);
    if (
      menuItem?.inventoryItemId &&
      menuItem.inventoryUsagePerOrder &&
      menuItem.inventoryUsagePerOrder > 0
    ) {
      const prev = usageMap.get(menuItem.inventoryItemId) ?? 0;
      usageMap.set(
        menuItem.inventoryItemId,
        roundStock(prev + menuItem.inventoryUsagePerOrder * orderItem.quantity)
      );
    }
  }

  if (usageMap.size === 0) return inventory;

  const nowIso = new Date().toISOString();
  return inventory.map((inv) => {
    const used = usageMap.get(inv.id);
    if (!used) return inv;
    return {
      ...inv,
      currentStock: Math.max(0, roundStock(inv.currentStock - used)),
      updatedAt: nowIso,
    };
  });
}

function csvEscape(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildInventoryCsv(items: InventoryItem[]): string {
  const headers = [
    'SKU',
    'Item Name',
    'Category',
    'Current Stock',
    'Par Level',
    'Unit',
    'Unit Cost (INR)',
    'Total Value (INR)',
    'Status',
    'Supplier',
  ];
  const rows = items.map((item) => {
    const status = getInventoryStatus(item.currentStock, item.reorderLevel);
    const statusLabel =
      status === 'out_of_stock' ? 'Out of Stock' : status === 'low_stock' ? 'Low Stock' : 'In Stock';
    return [
      csvEscape(item.sku),
      csvEscape(item.name),
      csvEscape(item.category),
      csvEscape(item.currentStock),
      csvEscape(item.reorderLevel),
      csvEscape(item.unit),
      csvEscape(item.unitCost.toFixed(2)),
      csvEscape(roundMoney(item.currentStock * item.unitCost).toFixed(2)),
      csvEscape(statusLabel),
      csvEscape(item.supplier),
    ].join(',');
  });
  return [headers.join(','), ...rows].join('\n');
}

export function generateSkuFromName(name: string, existingSkus: string[] = []): string {
  const words = name
    .toUpperCase()
    .replace(/[^A-Z0-9\s]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const stem =
    words.length === 0
      ? 'ITEM'
      : words.length === 1
        ? words[0].slice(0, 6)
        : `${words[0].slice(0, 3)}-${words[1].slice(0, 3)}`;
  const normalizedExisting = new Set(existingSkus.map((s) => s.toUpperCase()));
  for (let i = 1; i <= 99; i += 1) {
    const candidate = `${stem}-${String(i).padStart(2, '0')}`.slice(0, 32);
    if (!normalizedExisting.has(candidate)) return candidate;
  }
  return `${stem}-${Date.now().toString(36).toUpperCase().slice(-4)}`.slice(0, 32);
}

export function getSuggestedRestockQty(item: Pick<InventoryItem, 'currentStock' | 'reorderLevel'>): number {
  const target = Math.max(item.reorderLevel * 2, item.reorderLevel + 1, 5);
  return Math.max(1, roundMoney(target - item.currentStock));
}

export function buildSupplierReorderList(items: InventoryItem[], cafeName?: string): string {
  const needed = items.filter(
    (item) => getInventoryStatus(item.currentStock, item.reorderLevel) !== 'in_stock'
  );
  if (needed.length === 0) return 'All stock items are currently above par level.';
  const title = cafeName ? `${cafeName} — Restock Order List` : 'Restock Order List';
  const lines = needed.map((item) => {
    const qty = getSuggestedRestockQty(item);
    const status = getInventoryStatus(item.currentStock, item.reorderLevel) === 'out_of_stock' ? 'OUT' : 'LOW';
    const vendor = item.supplier ? ` (${item.supplier})` : '';
    return `• ${item.name} — Order ${qty} ${item.unit} [${status}, left: ${item.currentStock} ${item.unit}]${vendor}`;
  });
  return `${title}\n${lines.join('\n')}`;
}

export function validateWaiterCallInput(input: {
  tableCode?: string;
  reason?: WaiterCallReason;
  note?: string;
}): ValidationResult {
  const errors: Record<string, string> = {};
  const tableCode = (input.tableCode ?? '').trim().toUpperCase();
  if (tableCode.length < 2 || tableCode.length > 20) {
    errors.tableCode = 'Valid table code is required.';
  }
  if (!input.reason || !WAITER_CALL_REASONS.includes(input.reason)) {
    errors.reason = 'Please select what you need help with.';
  }
  if ((input.note ?? '').trim().length > 120) {
    errors.note = 'Note must be 120 characters or fewer.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function formatRelativeTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const diffSec = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return formatCompactDate(iso);
}

export function mapMenuCategoryToInventoryCategory(
  category: MenuCategory
): InventoryCategory {
  if (category === 'Chai & Coffee' || category === 'Cold Beverages') {
    return 'Tea & Coffee Beans';
  }
  if (category === 'North Indian' || category === 'South Indian') {
    return 'Spices & Masala';
  }
  if (category === 'Italian (Pasta & Pizza)' || category === 'Mexican & Wraps') {
    return 'Dairy & Paneer';
  }
  return 'Flours & Dry Goods';
}

export function suggestStockForMenuItem(
  menuName: string,
  menuCategory: MenuCategory
): {
  name: string;
  category: InventoryCategory;
  unit: string;
  usagePerOrder: number;
  reorderLevel: number;
} {
  const lower = menuName.trim().toLowerCase();
  const baseName = menuName.trim() || 'Menu Item';

  if (/\bchai\b|\btea\b/.test(lower)) {
    return {
      name: `${baseName} (Chai Patti)`,
      category: 'Tea & Coffee Beans',
      unit: 'kg',
      usagePerOrder: 0.01,
      reorderLevel: 0.5,
    };
  }
  if (/\bcoffee\b|\bespresso\b|\blatte\b|\bcappuccino\b|\bamericano\b/.test(lower)) {
    return {
      name: `${baseName} Beans`,
      category: 'Tea & Coffee Beans',
      unit: 'kg',
      usagePerOrder: 0.018,
      reorderLevel: 0.5,
    };
  }
  if (/\b(matcha|boba|mojito|smoothie|milk|lassi|shake|cold coffee|butter milk|chaas)\b/.test(lower)) {
    return {
      name: `${baseName} Base / Milk`,
      category: 'Dairy & Paneer',
      unit: 'L',
      usagePerOrder: 0.2,
      reorderLevel: 2,
    };
  }
  if (/\b(pasta|penne|spaghetti|mac|alfredo|arrabbiata|noodles|hakka|ramen|chowmein)\b/.test(lower)) {
    const isNoodle = /\b(noodles|hakka|ramen|chowmein)\b/.test(lower);
    const stockName = isNoodle
      ? lower.includes('noodle')
        ? `${baseName} (Dry)`
        : `${baseName} Noodles`
      : lower.includes('pasta')
        ? `${baseName} (Dry)`
        : `${baseName} Pasta`;
    return {
      name: stockName,
      category: 'Flours & Dry Goods',
      unit: 'kg',
      usagePerOrder: 0.12,
      reorderLevel: 1,
    };
  }
  if (/\b(pizza|margherita|focaccia|flatbread)\b/.test(lower)) {
    return {
      name: `${baseName} Dough & Cheese`,
      category: 'Dairy & Paneer',
      unit: 'kg',
      usagePerOrder: 0.18,
      reorderLevel: 1,
    };
  }
  if (/\b(burger|sandwich|panini|wrap|roll|taco|quesadilla|burrito)\b/.test(lower)) {
    return {
      name: `${baseName} Bun / Tortilla`,
      category: 'Flours & Dry Goods',
      unit: 'pcs',
      usagePerOrder: 1,
      reorderLevel: 10,
    };
  }
  if (/\b(fries|wedges|nachos)\b/.test(lower)) {
    return {
      name: `${baseName} Pack`,
      category: 'Flours & Dry Goods',
      unit: 'kg',
      usagePerOrder: 0.15,
      reorderLevel: 1,
    };
  }
  if (/\b(momo|momos|dimsum|dumpling)\b/.test(lower)) {
    return {
      name: `${baseName} Pieces`,
      category: 'Flours & Dry Goods',
      unit: 'pcs',
      usagePerOrder: 6,
      reorderLevel: 24,
    };
  }
  if (/\b(fried rice|risotto|biryani|pulao)\b/.test(lower)) {
    return {
      name: `${baseName} Rice`,
      category: 'Flours & Dry Goods',
      unit: 'kg',
      usagePerOrder: 0.14,
      reorderLevel: 2,
    };
  }
  if (/\b(croissant|brownie|tiramisu|cheesecake|pastry|muffin|donut)\b/.test(lower)) {
    return {
      name: `${baseName} Units`,
      category: 'Flours & Dry Goods',
      unit: 'pcs',
      usagePerOrder: 1,
      reorderLevel: 6,
    };
  }
  if (/\bpaneer\b/.test(lower)) {
    return {
      name: `${baseName} Paneer`,
      category: 'Dairy & Paneer',
      unit: 'kg',
      usagePerOrder: 0.12,
      reorderLevel: 1,
    };
  }
  if (/\b(dosa|idli|uttapam|vada)\b/.test(lower)) {
    return {
      name: `${baseName} Batter`,
      category: 'Flours & Dry Goods',
      unit: 'kg',
      usagePerOrder: 0.15,
      reorderLevel: 2,
    };
  }

  return {
    name: `${baseName} Stock`,
    category: mapMenuCategoryToInventoryCategory(menuCategory),
    unit: 'pcs',
    usagePerOrder: 1,
    reorderLevel: 5,
  };
}

export interface StockDeductionSummary {
  inventoryItemId: string;
  name: string;
  unit: string;
  deductedQty: number;
  previousStock: number;
  newStock: number;
}

export function computeOrderStockDeductions(
  inventory: InventoryItem[],
  menuItems: MenuItem[],
  orderItems: OrderItem[]
): { updatedInventory: InventoryItem[]; deductions: StockDeductionSummary[] } {
  const usageMap = new Map<string, number>();

  for (const orderItem of orderItems) {
    const menuItem = menuItems.find((m) => m.id === orderItem.menuItemId);
    if (
      menuItem?.inventoryItemId &&
      menuItem.inventoryUsagePerOrder &&
      menuItem.inventoryUsagePerOrder > 0
    ) {
      const prev = usageMap.get(menuItem.inventoryItemId) ?? 0;
      usageMap.set(
        menuItem.inventoryItemId,
        roundStock(prev + menuItem.inventoryUsagePerOrder * orderItem.quantity)
      );
    }
  }

  if (usageMap.size === 0) {
    return { updatedInventory: inventory, deductions: [] };
  }

  const nowIso = new Date().toISOString();
  const deductions: StockDeductionSummary[] = [];

  const updatedInventory = inventory.map((inv) => {
    const used = usageMap.get(inv.id);
    if (!used) return inv;
    const nextStock = Math.max(0, roundStock(inv.currentStock - used));
    deductions.push({
      inventoryItemId: inv.id,
      name: inv.name,
      unit: inv.unit,
      deductedQty: used,
      previousStock: inv.currentStock,
      newStock: nextStock,
    });
    return {
      ...inv,
      currentStock: nextStock,
      updatedAt: nowIso,
    };
  });

  return { updatedInventory, deductions };
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}
