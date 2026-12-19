import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  BellRing,
  CheckCircle2,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import {
  getCategoryCuisineGroup,
  MENU_CATEGORIES,
  WAITER_CALL_REASONS,
} from '../types/cafe';
import type {
  CafeTable,
  CuisineGroup,
  MenuCategory,
  MenuItem,
  OrderItem,
  PaymentMethod,
  PublicBranding,
  WaiterCallReason,
} from '../types/cafe';
import {
  buildUpiPaymentUri,
  calculateCartTotals,
  formatCurrency,
} from '../utils/cafeLogic';
import { SmartImage } from './SmartImage';

interface PlacedReceipt {
  orderId: string;
  orderNumber: string;
  tableCode: string;
  customerName?: string;
  items: OrderItem[];
  subtotal: number;
  cgst: number;
  sgst: number;
  tax: number;
  total: number;
  gstRate: number;
}

interface CustomerQrMenuProps {
  branding: PublicBranding;
  menuItems: MenuItem[];
  tables: CafeTable[];
  initialTableCode?: string;
  standalone?: boolean;
  onPlaceOrder: (payload: {
    tableCode: string;
    customerName: string;
    items: OrderItem[];
    notes: string;
  }) => Promise<{ id: string; orderNumber: string }>;
  onMarkPaid?: (orderId: string, method: PaymentMethod) => Promise<void>;
  onCallWaiter?: (payload: {
    tableCode: string;
    reason: WaiterCallReason;
    note: string;
  }) => Promise<void>;
}

function VegIndicator({ isVeg }: { isVeg?: boolean }) {
  const veg = isVeg !== false;
  return (
    <span
      className={`inline-flex items-center justify-center w-3.5 h-3.5 rounded-[3px] border shrink-0 ${
        veg ? 'border-[#1F5E43]' : 'border-[#B91C1C]'
      }`}
      title={veg ? 'Vegetarian' : 'Non-Vegetarian'}
      aria-label={veg ? 'Vegetarian' : 'Non-Vegetarian'}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          veg ? 'bg-[#1F5E43]' : 'bg-[#B91C1C]'
        }`}
      />
    </span>
  );
}

function UpiQrCode({ upiUri }: { upiUri: string }) {
  const [svg, setSvg] = useState('');

  useEffect(() => {
    let active = true;
    QRCode.toString(upiUri, {
      type: 'svg',
      width: 176,
      margin: 1,
      color: { dark: '#1F1916', light: '#FFFFFF' },
    })
      .then((out) => {
        if (active) setSvg(out);
      })
      .catch(() => {
        if (active) setSvg('');
      });
    return () => {
      active = false;
    };
  }, [upiUri]);

  if (!svg) return null;
  return (
    <div
      className="bg-white border border-[#E6DDD0] rounded-xl p-2.5 inline-flex items-center justify-center"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

export function CustomerQrMenu({
  branding,
  menuItems,
  tables,
  initialTableCode = 'T-01',
  standalone = false,
  onPlaceOrder,
  onMarkPaid,
  onCallWaiter,
}: CustomerQrMenuProps) {
  // Intentionally ephemeral per-scan state: never leaks previous customer details across QR scans or payment completion
  const [selectedTableCode, setSelectedTableCode] = useState(
    initialTableCode.toUpperCase() || tables[0]?.code || 'T-01'
  );
  const [cuisineFilter, setCuisineFilter] = useState<'all' | CuisineGroup>('all');
  const [category, setCategory] = useState<'all' | MenuCategory>('all');
  const [vegOnly, setVegOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PlacedReceipt | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [completingPayment, setCompletingPayment] = useState(false);

  // Call Waiter ephemeral state
  const [waiterModalOpen, setWaiterModalOpen] = useState(false);
  const [waiterReason, setWaiterReason] = useState<WaiterCallReason>('Water');
  const [waiterNote, setWaiterNote] = useState('');
  const [waiterSending, setWaiterSending] = useState(false);
  const [waiterSentReason, setWaiterSentReason] = useState<WaiterCallReason | null>(null);
  const [waiterError, setWaiterError] = useState<string | null>(null);

  const gstRate = Number.isFinite(branding.gstRate) ? branding.gstRate : 5;

  const activeTable = tables.find(
    (t) => t.code.toUpperCase() === selectedTableCode.toUpperCase()
  );

  const visibleCategories = useMemo(
    () =>
      cuisineFilter === 'all'
        ? MENU_CATEGORIES
        : MENU_CATEGORIES.filter((cat) => getCategoryCuisineGroup(cat) === cuisineFilter),
    [cuisineFilter]
  );

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (cuisineFilter !== 'all' && getCategoryCuisineGroup(item.category) !== cuisineFilter) {
        return false;
      }
      if (category !== 'all' && item.category !== category) return false;
      if (vegOnly && item.isVeg === false) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [menuItems, cuisineFilter, category, vegOnly, searchQuery]);

  const cartItems: OrderItem[] = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([menuId, qty]) => {
        const item = menuItems.find((m) => m.id === menuId);
        if (!item) return null;
        return {
          menuItemId: item.id,
          name: item.name,
          category: item.category,
          price: item.price,
          quantity: qty,
        };
      })
      .filter((x): x is OrderItem => x !== null);
  }, [cart, menuItems]);

  const totalCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  const totals = calculateCartTotals(cartItems, gstRate);

  const adjustQty = (menuItemId: string, delta: number) => {
    setCart((prev) => {
      const next = Math.max(0, (prev[menuItemId] ?? 0) + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[menuItemId];
        return copy;
      }
      return { ...prev, [menuItemId]: next };
    });
  };

  const resetGuestSession = () => {
    // Clears every trace of the previous customer so the next QR scan starts completely fresh
    setCart({});
    setCustomerName('');
    setOrderNotes('');
    setSearchQuery('');
    setCategory('all');
    setVegOnly(false);
    setReceipt(null);
    setCartOpen(false);
    setSubmitError(null);
    setWaiterModalOpen(false);
    setWaiterReason('Water');
    setWaiterNote('');
    setWaiterSentReason(null);
    setWaiterError(null);
  };

  const handleSubmitWaiterCall = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!onCallWaiter) return;
    setWaiterError(null);
    setWaiterSending(true);
    try {
      await onCallWaiter({
        tableCode: selectedTableCode,
        reason: waiterReason,
        note: waiterNote.trim(),
      });
      setWaiterSentReason(waiterReason);
      setWaiterNote('');
      setWaiterModalOpen(false);
    } catch (err) {
      setWaiterError(
        err instanceof Error ? err.message : 'Unable to notify waiter. Please try again.'
      );
    } finally {
      setWaiterSending(false);
    }
  };

  const handleCheckout = async (event: React.FormEvent) => {
    event.preventDefault();
    if (cartItems.length === 0) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      const created = await onPlaceOrder({
        tableCode: selectedTableCode,
        customerName: customerName.trim(),
        items: cartItems,
        notes: orderNotes.trim(),
      });
      setReceipt({
        orderId: created.id,
        orderNumber: created.orderNumber,
        tableCode: selectedTableCode,
        customerName: customerName.trim() || undefined,
        items: cartItems,
        subtotal: totals.subtotal,
        cgst: totals.cgst,
        sgst: totals.sgst,
        tax: totals.tax,
        total: totals.total,
        gstRate,
      });
      // Immediately clear form inputs so previous customer name/notes are never retained
      setCart({});
      setCustomerName('');
      setOrderNotes('');
      setCartOpen(false);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to place order. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinishPayment = async () => {
    if (!receipt) return;
    setCompletingPayment(true);
    try {
      if (onMarkPaid) {
        await onMarkPaid(receipt.orderId, paymentMethod);
      }
    } finally {
      setCompletingPayment(false);
      // Wipe receipt and show fresh empty menu for next guest
      resetGuestSession();
    }
  };

  // Post-order Payment & GST Bill Screen
  if (receipt) {
    const upiUri =
      branding.upiId && receipt.total > 0
        ? buildUpiPaymentUri({
            upiId: branding.upiId,
            payeeName: branding.cafeName,
            amount: receipt.total,
            orderNumber: receipt.orderNumber,
          })
        : null;

    return (
      <div className={standalone ? 'min-h-screen bg-[#FAF7F2] px-4 py-8' : 'py-4'}>
        <div className="max-w-md mx-auto bg-white border border-[#E6DDD0] rounded-2xl p-6 space-y-5">
          <div className="text-center space-y-1.5">
            <CheckCircle2 className="w-10 h-10 text-[#1F5E43] mx-auto" aria-hidden="true" />
            <h2 className="text-lg font-bold text-[#1F1916]">{branding.cafeName}</h2>
            <p className="text-xs font-medium text-[#1F5E43]">
              Order {receipt.orderNumber} sent to kitchen
            </p>
            <p className="text-xs text-[#665B53]">
              Table {receipt.tableCode}
              {receipt.customerName ? ` · ${receipt.customerName}` : ''}
            </p>
          </div>

          <div className="border-t border-b border-dashed border-[#D9CDBE] py-4 space-y-2 text-sm">
            {receipt.items.map((item) => (
              <div key={item.menuItemId} className="flex justify-between gap-2">
                <span className="text-[#1F1916]">
                  {item.quantity}x {item.name}
                </span>
                <span className="font-mono tabular-nums text-[#1F1916]">
                  {formatCurrency(item.price * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between text-[#665B53]">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatCurrency(receipt.subtotal)}</span>
            </div>
            {receipt.gstRate > 0 && (
              <>
                <div className="flex justify-between text-[#665B53] text-xs">
                  <span>CGST ({receipt.gstRate / 2}%)</span>
                  <span className="font-mono tabular-nums">{formatCurrency(receipt.cgst)}</span>
                </div>
                <div className="flex justify-between text-[#665B53] text-xs">
                  <span>SGST ({receipt.gstRate / 2}%)</span>
                  <span className="font-mono tabular-nums">{formatCurrency(receipt.sgst)}</span>
                </div>
              </>
            )}
            <div className="flex justify-between font-bold text-[#1F1916] pt-2 border-t border-[#E6DDD0]">
              <span>Total Payable</span>
              <span className="font-mono tabular-nums">{formatCurrency(receipt.total)}</span>
            </div>
          </div>

          {/* Payment Method & Optional UPI QR */}
          <div className="space-y-3 pt-2">
            <p className="text-xs font-medium text-[#1F1916]">Payment Method</p>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'upi', label: 'UPI QR' },
                { id: 'cash', label: 'Cash' },
                { id: 'card', label: 'Card' },
              ] as const).map((method) => (
                <button
                  key={method.id}
                  type="button"
                  onClick={() => setPaymentMethod(method.id)}
                  className={`py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    paymentMethod === method.id
                      ? 'bg-[#1F1916] text-white border-[#1F1916]'
                      : 'bg-white text-[#4D433B] border-[#D9CDBE] hover:bg-[#FAF7F2]'
                  }`}
                >
                  {method.label}
                </button>
              ))}
            </div>

            {paymentMethod === 'upi' && upiUri && (
              <div className="text-center pt-2 space-y-2">
                <UpiQrCode upiUri={upiUri} />
                <p className="text-xs font-mono text-[#665B53]">{branding.upiId}</p>
                <a
                  href={upiUri}
                  className="inline-block text-xs font-medium text-[#B45309] hover:underline"
                >
                  Open in UPI App
                </a>
              </div>
            )}
          </div>

          {(branding.gstin || branding.fssaiId) && (
            <div className="text-[11px] font-mono text-[#665B53] text-center space-y-0.5 pt-2 border-t border-[#EFE8DC]">
              {branding.gstin && <p>GSTIN: {branding.gstin}</p>}
              {branding.fssaiId && <p>FSSAI: {branding.fssaiId}</p>}
            </div>
          )}

          {onCallWaiter && (
            <button
              type="button"
              onClick={() => {
                setWaiterReason('Bring Bill');
                setWaiterModalOpen(true);
              }}
              className="w-full py-2.5 border border-[#D9CDBE] bg-[#FAF7F2] text-[#1F1916] text-xs font-medium rounded-lg hover:bg-[#F3ECE1] transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <BellRing className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
              Call Waiter for Assistance / Bill
            </button>
          )}

          {waiterSentReason && (
            <p className="text-xs font-medium text-[#1F5E43] text-center bg-[#EFF7F3] border border-[#1F5E43]/20 rounded-lg py-2 px-3">
              Waiter notified for Table {receipt.tableCode} ({waiterSentReason}).
            </p>
          )}

          <button
            type="button"
            disabled={completingPayment}
            onClick={() => void handleFinishPayment()}
            className="w-full py-3 bg-[#1F5E43] text-white text-sm font-semibold rounded-lg hover:bg-[#184B35] disabled:opacity-60 transition-colors cursor-pointer min-h-[44px]"
          >
            {completingPayment ? 'Completing...' : 'Payment Done · Return to Fresh Menu'}
          </button>
          <p className="text-[11px] text-[#665B53] text-center">
            Returning to menu clears all guest details for the next order.
          </p>
        </div>

        {/* Call Waiter Modal on Receipt Screen */}
        {waiterModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1F1916]/45 backdrop-blur-[2px] p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Call waiter"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setWaiterModalOpen(false);
            }}
          >
            <div className="w-full max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E6DDD0] flex items-center justify-between bg-[#FAF7F2]">
                <div>
                  <h2 className="text-base font-semibold text-[#1F1916]">Call Waiter</h2>
                  <p className="text-xs text-[#665B53]">Table {receipt.tableCode}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setWaiterModalOpen(false)}
                  aria-label="Close call waiter"
                  className="p-2 text-[#665B53] hover:text-[#1F1916] hover:bg-[#EFE8DC] rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <form onSubmit={(e) => void handleSubmitWaiterCall(e)} className="p-5 space-y-4">
                {waiterError && (
                  <p role="alert" className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#B91C1C]/20 rounded-lg p-2.5">
                    {waiterError}
                  </p>
                )}
                <div className="grid grid-cols-2 gap-2">
                  {WAITER_CALL_REASONS.map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => setWaiterReason(reason)}
                      className={`px-3 py-2.5 text-xs font-medium rounded-lg border text-left transition-colors cursor-pointer ${
                        waiterReason === reason
                          ? 'bg-[#B45309] text-white border-[#B45309]'
                          : 'bg-[#FAF7F2] text-[#1F1916] border-[#E6DDD0] hover:border-[#B45309]'
                      }`}
                    >
                      {reason}
                    </button>
                  ))}
                </div>
                <div>
                  <label htmlFor="waiter-note-receipt" className="block text-xs font-medium text-[#1F1916] mb-1">
                    Short Note (optional)
                  </label>
                  <input
                    id="waiter-note-receipt"
                    type="text"
                    maxLength={120}
                    autoComplete="off"
                    value={waiterNote}
                    onChange={(e) => setWaiterNote(e.target.value)}
                    placeholder="e.g. Warm water, extra spoon"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={waiterSending}
                  className="w-full py-3 bg-[#1F1916] text-white text-sm font-semibold rounded-lg hover:bg-[#332924] disabled:opacity-60 cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  <BellRing className="w-4 h-4" aria-hidden="true" />
                  {waiterSending ? 'Calling...' : `Notify Waiter · Table ${receipt.tableCode}`}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={standalone ? 'min-h-screen bg-[#FBF6EE] pb-28' : 'pb-28'}>
      {/* Standalone customer header — NO back button or link to login/admin! */}
      {standalone && (
        <div className="sticky top-0 z-30">
          <div className="indian-border-band" aria-hidden="true" />
          <header className="h-14 bg-[#24140D] border-b border-[#3E261A] px-4 sm:px-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-md bg-[#D97706]/25 border border-[#D97706]/45 text-[#FCD34D] flex items-center justify-center shrink-0">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                  <path d="M12 3c2.2 2.4 3.4 4.8 3.4 7.2 0 1.9-1.5 3.4-3.4 3.4s-3.4-1.5-3.4-3.4C8.6 7.8 9.8 5.4 12 3Z" />
                  <path d="M5 13c2.8-.2 5.3 1.2 7 3.8 1.7-2.6 4.2-4 7-3.8-.5 3.4-3.3 6.2-7 7-3.7-.8-6.5-3.6-7-7Z" />
                </svg>
              </div>
              <span
                className="text-base font-semibold tracking-tight text-[#FAF3E8] truncate"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {branding.cafeName}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onCallWaiter && (
                <button
                  type="button"
                  onClick={() => setWaiterModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#341E14] border border-[#5A3A28] text-[#FAF3E8] text-xs font-medium rounded-lg hover:border-[#FCD34D] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <BellRing className="w-3.5 h-3.5 text-[#FCD34D]" aria-hidden="true" />
                  <span>Call Waiter</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#C25E0C] text-[#FFFBF5] text-xs font-medium rounded-lg hover:bg-[#9A4307] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Order</span>
                <span className="font-mono tabular-nums">({totalCount})</span>
              </button>
            </div>
          </header>
        </div>
      )}

      <div className={standalone ? 'max-w-5xl mx-auto px-4 sm:px-6 pt-5 space-y-5' : 'space-y-5'}>
        {waiterSentReason && (
          <div
            role="status"
            className="bg-[#EFF7F3] border border-[#1F5E43]/25 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs text-[#1F5E43]"
          >
            <span className="font-medium">
              Waiter notified for Table {selectedTableCode} ({waiterSentReason}). Someone will be right with you.
            </span>
            <button
              type="button"
              onClick={() => setWaiterSentReason(null)}
              aria-label="Dismiss notification"
              className="p-1 hover:bg-[#1F5E43]/10 rounded cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Cafe & Table Welcome Card */}
        <section className="bg-white border border-[#E6DDD0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#B45309]">
              {branding.businessType} · Table {selectedTableCode}
            </p>
            <h2 className="text-xl font-semibold text-[#1F1916] mt-0.5">
              {activeTable ? `${activeTable.code} · ${activeTable.name}` : branding.cafeName}
            </h2>
            <p className="text-xs text-[#665B53] mt-1">
              {branding.tagline || 'Browse the menu below and place your order directly from your table.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {tables.length > 0 && !standalone && (
              <select
                aria-label="Preview table"
                value={selectedTableCode}
                onChange={(e) => setSelectedTableCode(e.target.value)}
                className="px-3 py-2 text-sm font-mono bg-[#FAF7F2] border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
              >
                {tables.map((t) => (
                  <option key={t.id} value={t.code}>
                    {t.code} ({t.zone})
                  </option>
                ))}
              </select>
            )}
            {!standalone && onCallWaiter && (
              <button
                type="button"
                onClick={() => setWaiterModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#FAF7F2] border border-[#D9CDBE] text-[#1F1916] text-xs font-medium rounded-lg hover:border-[#B45309] transition-colors cursor-pointer whitespace-nowrap"
              >
                <BellRing className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
                Call Waiter
              </button>
            )}
            {!standalone && (
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#1F1916] text-white text-xs font-medium rounded-lg hover:bg-[#332924] transition-colors cursor-pointer whitespace-nowrap"
              >
                <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                Order ({totalCount})
              </button>
            )}
          </div>
        </section>

        {/* Search, Veg Toggle, Cuisine Origin & Categories */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1 sm:max-w-xs">
              <Search
                className="w-4 h-4 text-[#66554A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chai, dosa, pizza, pasta..."
                aria-label="Search customer menu"
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E7DCCB] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1 p-1 bg-[#EFE7DA] rounded-lg">
                {([
                  { id: 'all', label: 'All Cuisines' },
                  { id: 'Indian', label: 'Indian' },
                  { id: 'Global', label: 'Global / Foreign' },
                ] as const).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setCuisineFilter(tab.id);
                      setCategory('all');
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      cuisineFilter === tab.id
                        ? 'bg-[#24140D] text-[#FAF3E8]'
                        : 'text-[#66554A] hover:text-[#221610]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setVegOnly((prev) => !prev)}
                className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 w-fit ${
                  vegOnly
                    ? 'bg-[#ECFDF5] border-[#1F5E43] text-[#1F5E43]'
                    : 'bg-white border-[#E7DCCB] text-[#4D433B] hover:border-[#1F5E43]'
                }`}
              >
                <VegIndicator isVeg />
                Veg Only
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#EFE7DA] rounded-lg overflow-x-auto">
            <button
              type="button"
              onClick={() => setCategory('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                category === 'all'
                  ? 'bg-white text-[#221610] shadow-xs'
                  : 'text-[#66554A] hover:text-[#221610]'
              }`}
            >
              All ({visibleCategories.length})
            </button>
            {visibleCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  category === cat
                    ? 'bg-white text-[#221610] shadow-xs'
                    : 'text-[#66554A] hover:text-[#221610]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Menu Grid */}
        {filteredMenu.length === 0 ? (
          <div className="bg-white border border-[#E6DDD0] rounded-xl p-12 text-center space-y-2">
            <p className="text-sm font-medium text-[#1F1916]">
              {menuItems.length === 0
                ? 'The menu is being updated.'
                : 'No dishes match your search.'}
            </p>
            <p className="text-xs text-[#665B53]">
              {menuItems.length === 0
                ? 'Please check back shortly or ask our staff for today’s specials.'
                : 'Try clearing filters or selecting another category.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredMenu.map((item) => {
              const qty = cart[item.id] ?? 0;
              return (
                <article
                  key={item.id}
                  className="bg-white border border-[#E6DDD0] rounded-xl overflow-hidden flex flex-col"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#F3ECE1]">
                    <SmartImage
                      src={item.imageUrl}
                      alt={item.name}
                      fallbackTitle={item.name}
                      className={`w-full h-full object-cover ${
                        !item.available ? 'opacity-50 grayscale' : ''
                      }`}
                    />
                  </div>
                  <div className="p-4 flex-1 flex flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs text-[#665B53]">
                          <VegIndicator isVeg={item.isVeg} />
                          <span>
                            {item.category} · {item.prepTimeMins} min
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-[#1F1916] mt-1 truncate">
                          {item.name}
                        </h3>
                      </div>
                      <span className="font-mono text-sm font-semibold text-[#1F1916] tabular-nums shrink-0">
                        {formatCurrency(item.price)}
                      </span>
                    </div>

                    <p className="text-xs text-[#665B53] mt-2 leading-relaxed line-clamp-2 flex-1">
                      {item.description}
                    </p>

                    {item.dietaryNotes && (
                      <p className="text-[11px] text-[#7A6F67] mt-2">{item.dietaryNotes}</p>
                    )}

                    <div className="mt-4 pt-3 border-t border-[#EFE8DC] flex items-center justify-between">
                      {!item.available ? (
                        <span className="text-xs font-medium text-[#B91C1C]">Currently unavailable</span>
                      ) : qty === 0 ? (
                        <button
                          type="button"
                          onClick={() => adjustQty(item.id, 1)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#B45309] text-white text-xs font-semibold rounded-lg hover:bg-[#92400E] transition-colors cursor-pointer min-h-[40px]"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          Add
                        </button>
                      ) : (
                        <div className="w-full flex items-center justify-between bg-[#FAF7F2] border border-[#E6DDD0] rounded-lg p-1">
                          <button
                            type="button"
                            onClick={() => adjustQty(item.id, -1)}
                            aria-label={`Remove one ${item.name}`}
                            className="w-8 h-8 rounded-md bg-white border border-[#E6DDD0] flex items-center justify-center hover:bg-[#EFE8DC] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <span className="font-mono text-sm font-semibold tabular-nums">
                            {qty} added
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustQty(item.id, 1)}
                            aria-label={`Add one more ${item.name}`}
                            className="w-8 h-8 rounded-md bg-[#B45309] text-white flex items-center justify-center hover:bg-[#92400E] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Quiet FSSAI / GST footer */}
        {(branding.fssaiId || branding.gstin) && (
          <footer className="pt-4 pb-2 text-center text-[11px] font-mono text-[#665B53] space-x-3">
            {branding.fssaiId && <span>FSSAI Lic. {branding.fssaiId}</span>}
            {branding.gstin && <span>GSTIN: {branding.gstin}</span>}
          </footer>
        )}
      </div>

      {/* Compact Sticky Bottom Cart Bar */}
      {totalCount > 0 && !cartOpen && (
        <div className="fixed bottom-4 inset-x-4 z-30 flex justify-center pointer-events-none">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="pointer-events-auto w-full max-w-md flex items-center justify-between gap-4 px-5 py-3.5 bg-[#1F5E43] text-white rounded-xl shadow-lg hover:bg-[#184B35] transition-colors cursor-pointer"
          >
            <span className="text-sm font-medium">
              View Order · {totalCount} {totalCount === 1 ? 'item' : 'items'}
            </span>
            <span className="font-mono text-sm font-semibold tabular-nums">
              {formatCurrency(totals.total)}
            </span>
          </button>
        </div>
      )}

      {/* Slide-over Cart Drawer */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#1F1916]/45 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Order cart"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCartOpen(false);
          }}
        >
          <div className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl">
            <div className="h-16 px-5 border-b border-[#E6DDD0] flex items-center justify-between bg-[#FAF7F2]/60">
              <div>
                <h2 className="text-base font-semibold text-[#1F1916]">Your Order</h2>
                <p className="text-xs text-[#665B53]">Table {selectedTableCode}</p>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close cart"
                className="p-2 text-[#665B53] hover:text-[#1F1916] hover:bg-[#EFE8DC] rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {cartItems.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[#665B53]">
                <ShoppingBag className="w-8 h-8 stroke-[1.5] mb-3 text-[#9B8E84]" aria-hidden="true" />
                <p className="text-sm font-medium text-[#1F1916]">Your plate is empty.</p>
                <p className="text-xs mt-1">Add dishes or drinks from the menu to place your order.</p>
              </div>
            ) : (
              <form onSubmit={(e) => void handleCheckout(e)} className="flex-1 flex flex-col min-h-0">
                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                  {submitError && (
                    <div
                      role="alert"
                      className="p-3 rounded-lg bg-[#FEF2F2] border border-[#B91C1C]/25 text-xs text-[#991B1B]"
                    >
                      {submitError}
                    </div>
                  )}

                  <ul className="divide-y divide-[#EFE8DC]">
                    {cartItems.map((item) => (
                      <li key={item.menuItemId} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#1F1916] truncate">{item.name}</p>
                          <p className="text-xs font-mono text-[#665B53] tabular-nums">
                            {formatCurrency(item.price)} each
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => adjustQty(item.menuItemId, -1)}
                            aria-label={`Decrease ${item.name} quantity`}
                            className="w-7 h-7 rounded-md border border-[#D9CDBE] flex items-center justify-center hover:bg-[#F3ECE1] cursor-pointer"
                          >
                            <Minus className="w-3 h-3" aria-hidden="true" />
                          </button>
                          <span className="w-5 text-center font-mono text-sm tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustQty(item.menuItemId, 1)}
                            aria-label={`Increase ${item.name} quantity`}
                            className="w-7 h-7 rounded-md bg-[#B45309] text-white flex items-center justify-center hover:bg-[#92400E] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>

                  <div className="pt-2 space-y-3">
                    <div>
                      <label htmlFor="cart-name" className="block text-xs font-medium text-[#1F1916] mb-1">
                        Your Name (optional)
                      </label>
                      <input
                        id="cart-name"
                        type="text"
                        autoComplete="off"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        maxLength={60}
                        placeholder="For greeting at your table"
                        className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
                      />
                    </div>
                    <div>
                      <label htmlFor="cart-notes" className="block text-xs font-medium text-[#1F1916] mb-1">
                        Cooking Notes (optional)
                      </label>
                      <input
                        id="cart-notes"
                        type="text"
                        autoComplete="off"
                        value={orderNotes}
                        onChange={(e) => setOrderNotes(e.target.value)}
                        maxLength={200}
                        placeholder="e.g. Less spicy, less sugar, Jain option"
                        className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
                      />
                    </div>
                  </div>
                </div>

                <div className="p-5 border-t border-[#E6DDD0] bg-[#FAF7F2] space-y-3">
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between text-[#665B53]">
                      <span>Subtotal</span>
                      <span className="font-mono tabular-nums">{formatCurrency(totals.subtotal)}</span>
                    </div>
                    {gstRate > 0 && (
                      <>
                        <div className="flex justify-between text-[#665B53] text-xs">
                          <span>CGST ({gstRate / 2}%)</span>
                          <span className="font-mono tabular-nums">{formatCurrency(totals.cgst)}</span>
                        </div>
                        <div className="flex justify-between text-[#665B53] text-xs">
                          <span>SGST ({gstRate / 2}%)</span>
                          <span className="font-mono tabular-nums">{formatCurrency(totals.sgst)}</span>
                        </div>
                      </>
                    )}
                    <div className="flex justify-between font-bold text-[#1F1916] pt-2 border-t border-[#E6DDD0]">
                      <span>Total</span>
                      <span className="font-mono tabular-nums">{formatCurrency(totals.total)}</span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 bg-[#B45309] text-white text-sm font-semibold rounded-lg hover:bg-[#92400E] disabled:opacity-60 transition-colors cursor-pointer min-h-[44px]"
                  >
                    {submitting ? 'Placing Order...' : `Place Order · Table ${selectedTableCode}`}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Call Waiter Bottom Sheet / Modal */}
      {waiterModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1F1916]/45 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Call waiter"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setWaiterModalOpen(false);
          }}
        >
          <div className="w-full max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E6DDD0] flex items-center justify-between bg-[#FAF7F2]">
              <div>
                <h2 className="text-base font-semibold text-[#1F1916]">Call Waiter</h2>
                <p className="text-xs text-[#665B53]">Table {selectedTableCode}</p>
              </div>
              <button
                type="button"
                onClick={() => setWaiterModalOpen(false)}
                aria-label="Close call waiter"
                className="p-2 text-[#665B53] hover:text-[#1F1916] hover:bg-[#EFE8DC] rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSubmitWaiterCall(e)} className="p-5 space-y-4">
              {waiterError && (
                <p role="alert" className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#B91C1C]/20 rounded-lg p-2.5">
                  {waiterError}
                </p>
              )}
              <div>
                <p className="text-xs font-medium text-[#665B53] mb-2">How can we help?</p>
                <div className="grid grid-cols-2 gap-2">
                  {WAITER_CALL_REASONS.map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => setWaiterReason(reason)}
                      className={`px-3 py-2.5 text-xs font-medium rounded-lg border text-left transition-colors cursor-pointer ${
                        waiterReason === reason
                          ? 'bg-[#B45309] text-white border-[#B45309]'
                          : 'bg-[#FAF7F2] text-[#1F1916] border-[#E6DDD0] hover:border-[#B45309]'
                      }`}
                    >
                      {reason}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label htmlFor="waiter-note" className="block text-xs font-medium text-[#1F1916] mb-1">
                  Short Note (optional)
                </label>
                <input
                  id="waiter-note"
                  type="text"
                  maxLength={120}
                  autoComplete="off"
                  value={waiterNote}
                  onChange={(e) => setWaiterNote(e.target.value)}
                  placeholder="e.g. Warm water, extra spoon"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
                />
              </div>
              <button
                type="submit"
                disabled={waiterSending}
                className="w-full py-3 bg-[#1F1916] text-white text-sm font-semibold rounded-lg hover:bg-[#332924] disabled:opacity-60 cursor-pointer inline-flex items-center justify-center gap-2 min-h-[44px]"
              >
                <BellRing className="w-4 h-4" aria-hidden="true" />
                {waiterSending ? 'Calling...' : `Notify Waiter · Table ${selectedTableCode}`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
