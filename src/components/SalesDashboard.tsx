import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, BellRing, Check, Plus, Search, X } from 'lucide-react';
import type {
  CafeTable,
  InventoryItem,
  MenuItem,
  Order,
  OrderItem,
  OrderStatus,
  WaiterCall,
} from '../types/cafe';
import {
  buildCategoryBreakdown,
  buildDailyRevenueSeries,
  calculateCartTotals,
  computeSalesMetrics,
  formatCurrency,
  formatOrderTime,
  formatRelativeTime,
  getNextOrderStatus,
} from '../utils/cafeLogic';
import { Modal } from './Modal';

interface SalesDashboardProps {
  gstRate: number;
  orders: Order[];
  waiterCalls: WaiterCall[];
  inventory: InventoryItem[];
  menuItems: MenuItem[];
  tables: CafeTable[];
  onAdvanceOrderStatus: (orderId: string, nextStatus: OrderStatus) => Promise<void>;
  onAttendWaiterCall: (callId: string) => Promise<void>;
  onCreatePosOrder: (payload: {
    tableCode: string;
    customerName: string;
    items: OrderItem[];
    notes: string;
  }) => Promise<void>;
  onNavigateInventory: () => void;
  onNavigateMenu: () => void;
  onNavigateTables: () => void;
  posModalOpen: boolean;
  onSetPosModalOpen: (open: boolean) => void;
}

const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: 'Pending',
  preparing: 'Preparing',
  ready: 'Ready',
  completed: 'Paid & Done',
  cancelled: 'Cancelled',
};

const NEXT_ACTION_LABEL: Record<OrderStatus, string | null> = {
  pending: 'Start Preparing',
  preparing: 'Mark Ready',
  ready: 'Mark Paid & Free Table',
  completed: null,
  cancelled: null,
};

const STATUS_COLOR: Record<OrderStatus, string> = {
  pending: 'text-[#B45309]',
  preparing: 'text-[#1D4ED8]',
  ready: 'text-[#1F5E43]',
  completed: 'text-[#665B53]',
  cancelled: 'text-[#B91C1C]',
};

export function SalesDashboard({
  gstRate,
  orders,
  waiterCalls,
  inventory,
  menuItems,
  tables,
  onAdvanceOrderStatus,
  onAttendWaiterCall,
  onCreatePosOrder,
  onNavigateInventory,
  onNavigateMenu,
  onNavigateTables,
  posModalOpen,
  onSetPosModalOpen,
}: SalesDashboardProps) {
  const pendingWaiterCalls = useMemo(
    () =>
      waiterCalls
        .filter((call) => call.status === 'pending')
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()),
    [waiterCalls]
  );
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(14);
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [posTable, setPosTable] = useState(tables[0]?.code ?? 'TAKEAWAY');
  const [posCustomer, setPosCustomer] = useState('');
  const [posNotes, setPosNotes] = useState('');
  const [posCart, setPosCart] = useState<Record<string, number>>({});
  const [posError, setPosError] = useState<string | null>(null);
  const [posSubmitting, setPosSubmitting] = useState(false);

  const metrics = useMemo(() => computeSalesMetrics(orders, inventory), [orders, inventory]);
  const chartData = useMemo(() => buildDailyRevenueSeries(orders, rangeDays), [orders, rangeDays]);
  const categories = useMemo(() => buildCategoryBreakdown(orders), [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...orders]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .filter((order) => {
        if (statusFilter !== 'all' && order.status !== statusFilter) return false;
        if (!q) return true;
        return (
          order.orderNumber.toLowerCase().includes(q) ||
          order.tableCode.toLowerCase().includes(q) ||
          (order.customerName ?? '').toLowerCase().includes(q) ||
          order.items.some((item) => item.name.toLowerCase().includes(q))
        );
      })
      .slice(0, 20);
  }, [orders, statusFilter, searchQuery]);

  const availableMenu = useMemo(
    () => menuItems.filter((item) => item.available),
    [menuItems]
  );

  const posOrderItems: OrderItem[] = useMemo(() => {
    return Object.entries(posCart)
      .filter(([, qty]) => qty > 0)
      .map(([menuId, qty]) => {
        const m = menuItems.find((item) => item.id === menuId);
        if (!m) return null;
        return {
          menuItemId: m.id,
          name: m.name,
          category: m.category,
          price: m.price,
          quantity: qty,
        };
      })
      .filter((x): x is OrderItem => x !== null);
  }, [posCart, menuItems]);

  const posTotals = useMemo(
    () => calculateCartTotals(posOrderItems, gstRate),
    [posOrderItems, gstRate]
  );

  const handleSubmitPos = async (event: React.FormEvent) => {
    event.preventDefault();
    if (posOrderItems.length === 0) {
      setPosError('Add at least one menu item to create an order.');
      return;
    }
    setPosError(null);
    setPosSubmitting(true);
    try {
      await onCreatePosOrder({
        tableCode: posTable,
        customerName: posCustomer.trim(),
        items: posOrderItems,
        notes: posNotes.trim(),
      });
      setPosCart({});
      setPosCustomer('');
      setPosNotes('');
      onSetPosModalOpen(false);
    } catch (err) {
      setPosError(err instanceof Error ? err.message : 'Unable to record order.');
    } finally {
      setPosSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Guest Call-Waiter Alerts */}
      {pendingWaiterCalls.length > 0 && (
        <section
          aria-label="Waiter call requests"
          className="bg-[#FFFBEB] border border-[#B45309]/40 rounded-xl p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#92400E]">
              <BellRing className="w-4 h-4 shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-semibold">
                Waiter Requests ({pendingWaiterCalls.length} pending)
              </h2>
            </div>
            <span className="text-xs text-[#92400E]/80">Tap Attended once served</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {pendingWaiterCalls.map((call) => (
              <div
                key={call.id}
                className="bg-white border border-[#E6DDD0] rounded-lg p-3.5 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[#1F1916]">
                      {call.tableCode}
                    </span>
                    <span className="text-[11px] font-mono text-[#665B53]">
                      {formatRelativeTime(call.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-[#B45309] mt-0.5">{call.reason}</p>
                  {call.note && (
                    <p className="text-xs text-[#665B53] mt-1 line-clamp-2">{call.note}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void onAttendWaiterCall(call.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#1F5E43] text-white text-xs font-medium rounded-lg hover:bg-[#184B35] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Attended
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Quick Onboarding Checklist when workspace is fresh */}
      {(menuItems.length === 0 || tables.length === 0) && (
        <section className="bg-white border border-[#B45309]/30 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[#1F1916]">
              Welcome! Finish setting up your cafe in 2 steps
            </h2>
            <p className="text-xs text-[#665B53] mt-0.5">
              {menuItems.length === 0 && tables.length === 0
                ? 'Add your menu dishes and create your dining tables to generate live QR ordering cards.'
                : menuItems.length === 0
                  ? 'Add your menu dishes so customers can order when scanning your table QRs.'
                  : 'Create dining tables to generate printable table QR codes.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {menuItems.length === 0 && (
              <button
                type="button"
                onClick={onNavigateMenu}
                className="px-3.5 py-2 bg-[#B45309] text-white text-xs font-medium rounded-lg hover:bg-[#92400E] cursor-pointer whitespace-nowrap"
              >
                Add Menu Items
              </button>
            )}
            {tables.length === 0 && (
              <button
                type="button"
                onClick={onNavigateTables}
                className="px-3.5 py-2 bg-[#1F1916] text-white text-xs font-medium rounded-lg hover:bg-[#332924] cursor-pointer whitespace-nowrap"
              >
                Create Tables &amp; QR
              </button>
            )}
          </div>
        </section>
      )}

      {/* KPI Summary Strip */}
      <section aria-label="Key sales metrics" className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6DDD0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#665B53]">Today&apos;s Revenue</p>
          <p className="text-2xl sm:text-3xl font-semibold text-[#1F1916] font-mono tabular-nums mt-2">
            {formatCurrency(metrics.todayRevenue)}
          </p>
          <p className="text-xs text-[#665B53] mt-2 tabular-nums">
            {metrics.revenueDeltaPct === null
              ? 'Includes GST where applied'
              : `${metrics.revenueDeltaPct >= 0 ? '+' : ''}${metrics.revenueDeltaPct}% vs yesterday`}
          </p>
        </div>

        <div className="bg-white border border-[#E6DDD0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#665B53]">Orders Today</p>
          <p className="text-2xl sm:text-3xl font-semibold text-[#1F1916] font-mono tabular-nums mt-2">
            {metrics.totalOrdersToday}
          </p>
          <p className="text-xs text-[#665B53] mt-2 tabular-nums">
            {metrics.completedOrdersToday} paid · {metrics.activeQueueCount} in queue
          </p>
        </div>

        <div className="bg-white border border-[#E6DDD0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#665B53]">Average Bill</p>
          <p className="text-2xl sm:text-3xl font-semibold text-[#1F1916] font-mono tabular-nums mt-2">
            {formatCurrency(metrics.averageOrderValue)}
          </p>
          <p className="text-xs text-[#665B53] mt-2 tabular-nums">
            GST rate: {gstRate}%
          </p>
        </div>

        <button
          type="button"
          onClick={onNavigateInventory}
          className="text-left bg-white border border-[#E6DDD0] hover:border-[#B45309] rounded-xl p-5 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-[#665B53]">Stock Alerts</p>
          <p className="text-2xl sm:text-3xl font-semibold text-[#1F1916] font-mono tabular-nums mt-2">
            {metrics.lowStockCount + metrics.outOfStockCount}
          </p>
          <p
            className={`text-xs mt-2 tabular-nums inline-flex items-center gap-1 ${
              metrics.outOfStockCount > 0
                ? 'text-[#B91C1C]'
                : metrics.lowStockCount > 0
                  ? 'text-[#B45309]'
                  : 'text-[#1F5E43]'
            }`}
          >
            {metrics.outOfStockCount} out · {metrics.lowStockCount} low
            <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </p>
        </button>
      </section>

      {/* Revenue Chart + Category Mix */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white border border-[#E6DDD0] rounded-xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#1F1916]">Daily Sales (INR)</h2>
              <p className="text-xs text-[#665B53] mt-0.5">
                Active and settled orders excluding cancellations
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F3ECE1] rounded-lg" role="group" aria-label="Chart date range">
              {([7, 14, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setRangeDays(days)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    rangeDays === days
                      ? 'bg-white text-[#1F1916] shadow-xs'
                      : 'text-[#665B53] hover:text-[#1F1916]'
                  }`}
                >
                  {days}D
                </button>
              ))}
            </div>
          </div>

          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EFE8DC" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#665B53' }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={16}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#665B53' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(value: number) => `₹${value}`}
                />
                <Tooltip
                  cursor={{ fill: '#FAF7F2' }}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E6DDD0',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown) => [formatCurrency(Number(value)), 'Sales']}
                />
                <Bar dataKey="revenue" fill="#B45309" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E6DDD0] rounded-xl p-5 sm:p-6 flex flex-col">
          <h2 className="text-base font-semibold text-[#1F1916]">Category Mix</h2>
          <p className="text-xs text-[#665B53] mt-0.5 mb-5">
            Sales share by menu section
          </p>

          {categories.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-[#665B53] text-center px-4">
              Orders placed from your tables or counter will appear here automatically.
            </div>
          ) : (
            <div className="space-y-4 flex-1">
              {categories.map((entry) => (
                <div key={entry.category}>
                  <div className="flex items-baseline justify-between gap-2 text-sm mb-1.5">
                    <span className="font-medium text-[#1F1916] truncate">{entry.category}</span>
                    <span className="font-mono text-xs tabular-nums text-[#665B53] shrink-0">
                      {formatCurrency(entry.revenue)} · {entry.sharePct}%
                    </span>
                  </div>
                  <div className="h-2 bg-[#F3ECE1] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#B45309] rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(4, entry.sharePct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Live Orders Queue */}
      <section className="bg-white border border-[#E6DDD0] rounded-xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#E6DDD0] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#1F1916]">Live Orders Queue</h2>
            <p className="text-xs text-[#665B53] mt-0.5">
              Marking an order Paid automatically frees that table for the next fresh QR scan
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative">
              <Search
                className="w-4 h-4 text-[#665B53] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search order, table..."
                aria-label="Search orders"
                className="w-full sm:w-56 pl-9 pr-3 py-2 text-sm bg-[#FAF7F2] border border-[#E6DDD0] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#F3ECE1] rounded-lg overflow-x-auto">
              {(['all', 'pending', 'preparing', 'ready', 'completed'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    statusFilter === status
                      ? 'bg-white text-[#1F1916] shadow-xs'
                      : 'text-[#665B53] hover:text-[#1F1916]'
                  }`}
                >
                  {status === 'all' ? 'All' : STATUS_LABEL[status]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E6DDD0] text-xs font-medium text-[#665B53] bg-[#FAF7F2]">
                <th className="py-3 px-5 whitespace-nowrap">Order</th>
                <th className="py-3 px-4 whitespace-nowrap">Table &amp; Guest</th>
                <th className="py-3 px-4 min-w-[220px]">Items</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Bill Total</th>
                <th className="py-3 px-5 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE8DC] text-sm">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 px-5 text-center text-[#665B53]">
                    No orders yet. Incoming table QR orders and counter bills will show up here.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const next = getNextOrderStatus(order.status);
                  const nextLabel = NEXT_ACTION_LABEL[order.status];
                  return (
                    <tr key={order.id} className="hover:bg-[#FAF7F2] transition-colors">
                      <td className="py-3.5 px-5 align-top whitespace-nowrap">
                        <div className="font-mono font-medium text-[#1F1916] tabular-nums">
                          {order.orderNumber}
                        </div>
                        <div className="text-xs text-[#665B53] tabular-nums mt-0.5">
                          {formatOrderTime(order.createdAt)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        <div className="font-medium text-[#1F1916]">
                          {order.tableCode}
                          {order.customerName ? ` · ${order.customerName}` : ''}
                        </div>
                        <div className="text-xs text-[#665B53] mt-0.5">
                          {order.source === 'qr_menu' ? 'QR Order' : 'Counter POS'}
                          {order.paymentStatus === 'paid'
                            ? ` · Paid${order.paymentMethod ? ` (${order.paymentMethod.toUpperCase()})` : ''}`
                            : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <div className="text-[#1F1916] leading-snug">
                          {order.items
                            .map((item) => `${item.quantity}x ${item.name}`)
                            .join(', ')}
                        </div>
                        {order.notes && (
                          <div className="text-xs text-[#665B53] mt-0.5">
                            Note: {order.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        <span className={`text-xs font-medium ${STATUS_COLOR[order.status]}`}>
                          {STATUS_LABEL[order.status]}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 align-top text-right font-mono font-medium tabular-nums whitespace-nowrap">
                        {formatCurrency(order.total)}
                      </td>
                      <td className="py-3.5 px-5 align-top text-right whitespace-nowrap">
                        {next && nextLabel ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void onAdvanceOrderStatus(order.id, next)}
                              className="px-3 py-1.5 bg-[#1F1916] text-white text-xs font-medium rounded-lg hover:bg-[#332924] transition-colors cursor-pointer whitespace-nowrap"
                            >
                              {nextLabel}
                            </button>
                            {order.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() => void onAdvanceOrderStatus(order.id, 'cancelled')}
                                aria-label={`Cancel order ${order.orderNumber}`}
                                className="p-1.5 text-[#665B53] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-[#8E8278]">Settled</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Quick POS Order Modal */}
      <Modal
        open={posModalOpen}
        onClose={() => onSetPosModalOpen(false)}
        title="New Counter / POS Bill"
        description={`Calculates ${gstRate}% GST automatically and adds to live queue.`}
        maxWidthClass="max-w-xl"
      >
        {availableMenu.length === 0 ? (
          <div className="text-center py-6 space-y-3">
            <p className="text-sm text-[#665B53]">Add menu items before creating counter orders.</p>
            <button
              type="button"
              onClick={() => {
                onSetPosModalOpen(false);
                onNavigateMenu();
              }}
              className="px-4 py-2 bg-[#B45309] text-white text-sm font-medium rounded-lg hover:bg-[#92400E] cursor-pointer"
            >
              Go to Menu Catalog
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmitPos(e)} className="space-y-4">
            {posError && (
              <div role="alert" className="p-3 rounded-lg bg-[#FEF2F2] border border-[#B91C1C]/25 text-xs text-[#991B1B]">
                {posError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="pos-table" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                  Table / Parcel
                </label>
                <select
                  id="pos-table"
                  value={posTable}
                  onChange={(e) => setPosTable(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
                >
                  <option value="TAKEAWAY">Takeaway / Counter</option>
                  {tables.map((t) => (
                    <option key={t.id} value={t.code}>
                      {t.code} — {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="pos-customer" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                  Guest Name (optional)
                </label>
                <input
                  id="pos-customer"
                  type="text"
                  value={posCustomer}
                  onChange={(e) => setPosCustomer(e.target.value)}
                  maxLength={60}
                  placeholder="e.g. Rohan"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-[#1F1916] mb-2">Select Items</p>
              <div className="border border-[#E6DDD0] rounded-lg divide-y divide-[#EFE8DC] max-h-60 overflow-y-auto">
                {availableMenu.map((item) => {
                  const qty = posCart[item.id] ?? 0;
                  return (
                    <div key={item.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#1F1916] truncate">{item.name}</p>
                        <p className="text-xs text-[#665B53] font-mono tabular-nums">
                          {item.category} · {formatCurrency(item.price)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setPosCart((prev) => ({
                              ...prev,
                              [item.id]: Math.max(0, (prev[item.id] ?? 0) - 1),
                            }))
                          }
                          aria-label={`Remove one ${item.name}`}
                          className="w-7 h-7 rounded-md border border-[#D9CDBE] text-sm font-medium hover:bg-[#F3ECE1] cursor-pointer"
                        >
                          -
                        </button>
                        <span className="w-6 text-center font-mono text-sm tabular-nums">{qty}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setPosCart((prev) => ({
                              ...prev,
                              [item.id]: (prev[item.id] ?? 0) + 1,
                            }))
                          }
                          aria-label={`Add one ${item.name}`}
                          className="w-7 h-7 rounded-md bg-[#B45309] text-white text-sm font-medium hover:bg-[#92400E] cursor-pointer flex items-center justify-center"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="pos-notes" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Kitchen Notes (optional)
              </label>
              <input
                id="pos-notes"
                type="text"
                value={posNotes}
                onChange={(e) => setPosNotes(e.target.value)}
                maxLength={200}
                placeholder="e.g. Less sugar, Jain preparation"
                className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
            </div>

            <div className="pt-3 border-t border-[#EFE8DC] flex items-center justify-between">
              <div className="text-sm">
                <span className="text-[#665B53]">Total (incl. {gstRate}% GST): </span>
                <span className="font-mono font-semibold text-[#1F1916] tabular-nums">
                  {formatCurrency(posTotals.total)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSetPosModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#665B53] hover:text-[#1F1916] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={posSubmitting}
                  className="px-4 py-2 bg-[#B45309] text-white text-sm font-medium rounded-lg hover:bg-[#92400E] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {posSubmitting ? 'Saving...' : 'Create Order'}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
