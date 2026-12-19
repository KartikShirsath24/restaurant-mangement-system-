import { useEffect, useMemo, useState } from 'react';
import {
  Boxes,
  Check,
  Copy,
  Download,
  Minus,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  INVENTORY_CATEGORIES,
  INVENTORY_UNITS,
  QUICK_INVENTORY_TEMPLATES,
} from '../types/cafe';
import type { InventoryCategory, InventoryItem } from '../types/cafe';
import {
  buildInventoryCsv,
  buildSupplierReorderList,
  computeInventoryValue,
  formatCurrency,
  formatStockEquivalent,
  generateSkuFromName,
  getInventoryStatus,
  getSuggestedRestockQty,
  roundStock,
  validateInventoryItemInput,
} from '../utils/cafeLogic';
import { Modal } from './Modal';

interface InventoryViewProps {
  cafeName?: string;
  inventory: InventoryItem[];
  onSaveItem: (
    data: Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  onAdjustStock: (item: InventoryItem, newStock: number) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  modalOpen: boolean;
  onSetModalOpen: (open: boolean) => void;
}

export function InventoryView({
  cafeName,
  inventory,
  onSaveItem,
  onAdjustStock,
  onDeleteItem,
  modalOpen,
  onSetModalOpen,
}: InventoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | InventoryCategory>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'need_order' | 'out_of_stock'>('all');
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [restockTarget, setRestockTarget] = useState<InventoryItem | null>(null);
  const [restockAmount, setRestockAmount] = useState('10');
  const [deleteTarget, setDeleteTarget] = useState<InventoryItem | null>(null);
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineStockVal, setInlineStockVal] = useState('');
  const [copiedOrderList, setCopiedOrderList] = useState(false);

  const [sku, setSku] = useState('');
  const [skuManuallyEdited, setSkuManuallyEdited] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<InventoryCategory>('Tea & Coffee Beans');
  const [currentStock, setCurrentStock] = useState('0');
  const [reorderLevel, setReorderLevel] = useState('5');
  const [unit, setUnit] = useState('kg');
  const [unitCost, setUnitCost] = useState('0');
  const [supplier, setSupplier] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const existingSkus = useMemo(() => inventory.map((i) => i.sku), [inventory]);

  useEffect(() => {
    if (!modalOpen || editingItem || skuManuallyEdited) return;
    if (name.trim().length >= 2) {
      setSku(generateSkuFromName(name, existingSkus));
    }
  }, [name, modalOpen, editingItem, skuManuallyEdited, existingSkus]);

  const applyTemplate = (tpl: (typeof QUICK_INVENTORY_TEMPLATES)[number]) => {
    setEditingItem(null);
    setName(tpl.name);
    setCategory(tpl.category);
    setUnit(tpl.unit);
    setReorderLevel(String(tpl.reorderLevel));
    setUnitCost(String(tpl.unitCost));
    setCurrentStock('');
    setSupplier('');
    setSku(generateSkuFromName(tpl.name, existingSkus));
    setSkuManuallyEdited(false);
    setFormErrors({});
    onSetModalOpen(true);
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setSku('');
    setSkuManuallyEdited(false);
    setName('');
    setCategory('Tea & Coffee Beans');
    setCurrentStock('');
    setReorderLevel('5');
    setUnit('kg');
    setUnitCost('');
    setSupplier('');
    setFormErrors({});
    onSetModalOpen(true);
  };

  const openEditModal = (item: InventoryItem) => {
    setEditingItem(item);
    setSku(item.sku);
    setSkuManuallyEdited(true);
    setName(item.name);
    setCategory(item.category);
    setCurrentStock(String(item.currentStock));
    setReorderLevel(String(item.reorderLevel));
    setUnit(item.unit);
    setUnitCost(String(item.unitCost));
    setSupplier(item.supplier);
    setFormErrors({});
    onSetModalOpen(true);
  };

  const resetAndCloseModal = () => {
    setEditingItem(null);
    setSku('');
    setSkuManuallyEdited(false);
    setName('');
    setCategory('Tea & Coffee Beans');
    setCurrentStock('');
    setReorderLevel('5');
    setUnit('kg');
    setUnitCost('');
    setSupplier('');
    setFormErrors({});
    onSetModalOpen(false);
  };

  const stats = useMemo(() => {
    let low = 0;
    let out = 0;
    for (const item of inventory) {
      const state = getInventoryStatus(item.currentStock, item.reorderLevel);
      if (state === 'out_of_stock') out += 1;
      else if (state === 'low_stock') low += 1;
    }
    return {
      low,
      out,
      needOrder: low + out,
      totalValue: computeInventoryValue(inventory),
    };
  }, [inventory]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inventory.filter((item) => {
      const state = getInventoryStatus(item.currentStock, item.reorderLevel);
      if (stockFilter === 'need_order' && state === 'in_stock') return false;
      if (stockFilter === 'out_of_stock' && state !== 'out_of_stock') return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.supplier.toLowerCase().includes(q)
      );
    });
  }, [inventory, searchQuery, categoryFilter, stockFilter]);

  const handleExportCsv = () => {
    const csv = buildInventoryCsv(inventory);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `inventory-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyReorderList = async () => {
    const text = buildSupplierReorderList(inventory, cafeName);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard fallback in restricted iframes
    }
    setCopiedOrderList(true);
    window.setTimeout(() => setCopiedOrderList(false), 2500);
  };

  const commitInlineStock = async (item: InventoryItem) => {
    const parsed = Number.parseFloat(inlineStockVal);
    setInlineEditId(null);
    if (Number.isNaN(parsed) || parsed < 0 || parsed > 100000) return;
    const rounded = roundStock(parsed);
    if (rounded !== item.currentStock) {
      await onAdjustStock(item, rounded);
    }
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    const resolvedName = name.trim();
    const resolvedSku = (
      sku.trim().toUpperCase() || generateSkuFromName(resolvedName, existingSkus)
    ).replace(/[^A-Z0-9-]+/g, '-');
    const parsedStock = Number.parseFloat(currentStock);
    const parsedPar = Number.parseFloat(reorderLevel);
    const parsedCost = Number.parseFloat(unitCost);

    const payload: Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt'> = {
      sku: resolvedSku,
      name: resolvedName,
      category,
      currentStock: Number.isNaN(parsedStock) ? 0 : parsedStock,
      reorderLevel: Number.isNaN(parsedPar) ? 0 : parsedPar,
      unit: unit.trim() || 'pcs',
      unitCost: Number.isNaN(parsedCost) ? 0 : parsedCost,
      supplier: supplier.trim(),
    };

    const validation = validateInventoryItemInput(payload);
    if (!validation.valid) {
      setFormErrors(validation.errors);
      return;
    }

    setFormErrors({});
    setSubmitting(true);
    try {
      await onSaveItem(payload, editingItem?.id);
      resetAndCloseModal();
    } catch (err) {
      setFormErrors({ form: err instanceof Error ? err.message : 'Unable to save stock item.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRestockSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!restockTarget) return;
    const addQty = Number.parseFloat(restockAmount);
    if (Number.isNaN(addQty) || addQty <= 0) return;
    const nextStock = roundStock(restockTarget.currentStock + addQty);
    await onAdjustStock(restockTarget, nextStock);
    setRestockTarget(null);
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <section className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6DDD0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#665B53]">Total Items</p>
          <p className="text-2xl sm:text-3xl font-semibold text-[#1F1916] font-mono tabular-nums mt-2">
            {inventory.length}
          </p>
        </div>
        <div className="bg-white border border-[#E6DDD0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#665B53]">Stock Value</p>
          <p className="text-2xl sm:text-3xl font-semibold text-[#1F1916] font-mono tabular-nums mt-2">
            {formatCurrency(stats.totalValue)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setStockFilter(stockFilter === 'need_order' ? 'all' : 'need_order')}
          className={`text-left bg-white border rounded-xl p-5 transition-colors cursor-pointer ${
            stockFilter === 'need_order' ? 'border-[#B45309]' : 'border-[#E6DDD0] hover:border-[#B45309]'
          }`}
        >
          <p className="text-xs font-medium text-[#665B53]">Need to Order</p>
          <p className="text-2xl sm:text-3xl font-semibold text-[#B45309] font-mono tabular-nums mt-2">
            {stats.needOrder}
          </p>
          <p className="text-[11px] text-[#665B53] mt-1">Low or finished</p>
        </button>
        <button
          type="button"
          onClick={() => setStockFilter(stockFilter === 'out_of_stock' ? 'all' : 'out_of_stock')}
          className={`text-left bg-white border rounded-xl p-5 transition-colors cursor-pointer ${
            stockFilter === 'out_of_stock' ? 'border-[#B91C1C]' : 'border-[#E6DDD0] hover:border-[#B91C1C]'
          }`}
        >
          <p className="text-xs font-medium text-[#665B53]">Out of Stock</p>
          <p className="text-2xl sm:text-3xl font-semibold text-[#B91C1C] font-mono tabular-nums mt-2">
            {stats.out}
          </p>
          <p className="text-[11px] text-[#665B53] mt-1">Urgent refill</p>
        </button>
      </section>

      {inventory.length === 0 ? (
        <section className="bg-white border border-[#E6DDD0] rounded-xl p-6 sm:p-10 space-y-6">
          <div className="text-center max-w-md mx-auto">
            <div className="w-12 h-12 rounded-xl bg-[#F3ECE1] text-[#B45309] flex items-center justify-center mx-auto mb-3">
              <Boxes className="w-6 h-6" aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-[#1F1916]">Quick-start your kitchen stock</h3>
            <p className="text-sm text-[#665B53] mt-1">
              Tap any common item below to pre-fill details, or add your own custom ingredient.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-w-3xl mx-auto">
            {QUICK_INVENTORY_TEMPLATES.map((tpl) => (
              <button
                key={tpl.name}
                type="button"
                onClick={() => applyTemplate(tpl)}
                className="text-left p-3 rounded-xl border border-[#E6DDD0] bg-[#FAF7F2] hover:border-[#B45309] hover:bg-white transition-colors cursor-pointer"
              >
                <p className="text-xs font-semibold text-[#1F1916] leading-snug">{tpl.name}</p>
                <p className="text-[11px] text-[#665B53] mt-1 font-mono tabular-nums">
                  {formatCurrency(tpl.unitCost)} / {tpl.unit}
                </p>
              </button>
            ))}
          </div>

          <div className="text-center pt-1">
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#B45309] text-white text-sm font-medium rounded-lg hover:bg-[#92400E] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Add Custom Stock Item
            </button>
          </div>
        </section>
      ) : (
        <section className="bg-white border border-[#E6DDD0] rounded-xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[#E6DDD0] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
              <div className="relative flex-1 max-w-xs">
                <Search
                  className="w-4 h-4 text-[#665B53] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search item, SKU, supplier..."
                  aria-label="Search inventory"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-[#FAF7F2] border border-[#E6DDD0] rounded-lg focus:outline-none focus:border-[#B45309]"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'all' | InventoryCategory)}
                aria-label="Filter inventory category"
                className="px-3 py-2 text-sm bg-white border border-[#E6DDD0] rounded-lg focus:outline-none focus:border-[#B45309]"
              >
                <option value="all">All Categories</option>
                {INVENTORY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 p-1 bg-[#F3ECE1] rounded-lg w-fit">
                {([
                  { id: 'all', label: 'All' },
                  { id: 'need_order', label: `Need to Order (${stats.needOrder})` },
                  { id: 'out_of_stock', label: 'Out' },
                ] as const).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStockFilter(tab.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      stockFilter === tab.id
                        ? 'bg-white text-[#1F1916] shadow-xs'
                        : 'text-[#665B53] hover:text-[#1F1916]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {stats.needOrder > 0 && (
                <button
                  type="button"
                  onClick={() => void handleCopyReorderList()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-[#1F5E43] text-white text-xs font-medium rounded-lg hover:bg-[#184B35] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedOrderList ? (
                    <>
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      Order List Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      Copy Order List
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 border border-[#D8CEC0] text-[#1F1916] text-xs font-medium rounded-lg hover:bg-[#F3ECE1] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                CSV
              </button>
            </div>
          </div>

          <div className="px-4 sm:px-5 py-2.5 bg-[#FBF8F3] border-b border-[#E6DDD0] text-xs text-[#665B53]">
            Tip: Click any stock number to type the exact count, or tap <strong>+</strong> / <strong>-</strong> / <strong>Restock</strong> for fast updates.
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6DDD0] text-xs font-medium text-[#665B53] bg-[#FAF7F2]">
                  <th className="py-3 px-5 whitespace-nowrap">Item</th>
                  <th className="py-3 px-4 whitespace-nowrap">Category &amp; Supplier</th>
                  <th className="py-3 px-4 min-w-[210px]">Current Stock (click to edit)</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Value</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0E8DC] text-sm">
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 px-5 text-center text-[#665B53]">
                      {stockFilter === 'need_order'
                        ? 'All stock items are comfortably above minimum level.'
                        : 'No inventory items match the selected filters.'}
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => {
                    const status = getInventoryStatus(item.currentStock, item.reorderLevel);
                    const pct =
                      item.reorderLevel > 0
                        ? Math.min(100, Math.round((item.currentStock / (item.reorderLevel * 2)) * 100))
                        : 100;
                    const barColor =
                      status === 'out_of_stock'
                        ? 'bg-[#B91C1C]'
                        : status === 'low_stock'
                          ? 'bg-[#B45309]'
                          : 'bg-[#1F5E43]';
                    const statusLabel =
                      status === 'out_of_stock'
                        ? 'Out of Stock'
                        : status === 'low_stock'
                          ? `Low · Order ${getSuggestedRestockQty(item)} ${item.unit}`
                          : 'In Stock';
                    const statusTextClass =
                      status === 'out_of_stock'
                        ? 'text-[#B91C1C]'
                        : status === 'low_stock'
                          ? 'text-[#B45309]'
                          : 'text-[#1F5E43]';

                    return (
                      <tr key={item.id} className="hover:bg-[#FBF8F3] transition-colors">
                        <td className="py-3.5 px-5 align-middle">
                          <div className="font-medium text-[#1F1916]">{item.name}</div>
                          <div className="font-mono text-[11px] text-[#665B53] mt-0.5">{item.sku}</div>
                        </td>
                        <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                          <div className="text-[#1F1916]">{item.category}</div>
                          <div className="text-xs text-[#665B53] mt-0.5">{item.supplier || 'No vendor'}</div>
                        </td>
                        <td className="py-3.5 px-4 align-middle">
                          <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                            {inlineEditId === item.id ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  step="0.001"
                                  min="0"
                                  autoFocus
                                  aria-label={`Set stock count for ${item.name}`}
                                  value={inlineStockVal}
                                  onChange={(e) => setInlineStockVal(e.target.value)}
                                  onBlur={() => void commitInlineStock(item)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      void commitInlineStock(item);
                                    } else if (e.key === 'Escape') {
                                      setInlineEditId(null);
                                    }
                                  }}
                                  className="w-20 px-2 py-0.5 text-xs font-mono tabular-nums bg-white border border-[#B45309] rounded focus:outline-none"
                                />
                                <span className="text-[#665B53]">{item.unit}</span>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setInlineEditId(item.id);
                                  setInlineStockVal(String(item.currentStock));
                                }}
                                title="Click to enter exact stock count"
                                className="font-mono font-semibold text-[#1F1916] tabular-nums hover:text-[#B45309] hover:underline cursor-pointer text-left"
                              >
                                {item.currentStock} {item.unit}
                                {formatStockEquivalent(item.currentStock, item.unit) && (
                                  <span className="ml-1.5 font-normal text-[11px] text-[#665B53]">
                                    ({formatStockEquivalent(item.currentStock, item.unit)})
                                  </span>
                                )}
                              </button>
                            )}
                            <span className="text-[#665B53] font-mono tabular-nums">
                              Min {item.reorderLevel}
                            </span>
                          </div>
                          <div className="h-1.5 bg-[#F0E8DC] rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColor} transition-all duration-300`}
                              style={{ width: `${status === 'out_of_stock' ? 0 : Math.max(6, pct)}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                          <span className={`text-xs font-medium ${statusTextClass}`}>
                            {statusLabel}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 align-middle text-right font-mono tabular-nums whitespace-nowrap">
                          {formatCurrency(item.currentStock * item.unitCost)}
                        </td>
                        <td className="py-3.5 px-5 align-middle text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                void onAdjustStock(item, Math.max(0, Math.round((item.currentStock - 1) * 100) / 100))
                              }
                              aria-label={`Decrease stock for ${item.name}`}
                              className="w-8 h-8 inline-flex items-center justify-center border border-[#E6DDD0] rounded-lg hover:bg-[#F3ECE1] cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void onAdjustStock(item, Math.round((item.currentStock + 1) * 100) / 100)
                              }
                              aria-label={`Increase stock for ${item.name}`}
                              className="w-8 h-8 inline-flex items-center justify-center border border-[#E6DDD0] rounded-lg hover:bg-[#F3ECE1] cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRestockTarget(item);
                                setRestockAmount(String(getSuggestedRestockQty(item)));
                              }}
                              className="px-3 h-8 bg-[#1F1916] text-white text-xs font-medium rounded-lg hover:bg-[#3A2E27] cursor-pointer"
                            >
                              Restock
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              aria-label={`Edit ${item.name}`}
                              className="w-8 h-8 inline-flex items-center justify-center text-[#665B53] hover:text-[#1F1916] hover:bg-[#F3ECE1] rounded-lg cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              aria-label={`Delete ${item.name}`}
                              className="w-8 h-8 inline-flex items-center justify-center text-[#665B53] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Restock Modal with 1-Tap Presets */}
      <Modal
        open={Boolean(restockTarget)}
        onClose={() => setRestockTarget(null)}
        title={restockTarget ? `Restock ${restockTarget.name}` : 'Restock Item'}
        description={
          restockTarget
            ? `Currently ${restockTarget.currentStock} ${restockTarget.unit} · Min level ${restockTarget.reorderLevel} ${restockTarget.unit}`
            : undefined
        }
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={(e) => void handleRestockSubmit(e)} className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[2, 5, 10, 25].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setRestockAmount(String(preset))}
                className={`px-3 py-1.5 text-xs font-mono font-medium rounded-lg border transition-colors cursor-pointer ${
                  Number(restockAmount) === preset
                    ? 'bg-[#B45309] text-white border-[#B45309]'
                    : 'bg-[#FAF7F2] text-[#1F1916] border-[#E6DDD0] hover:border-[#B45309]'
                }`}
              >
                +{preset} {restockTarget?.unit}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="restock-qty" className="block text-xs font-medium text-[#1F1916] mb-1.5">
              Quantity to Add ({restockTarget?.unit})
            </label>
            <input
              id="restock-qty"
              type="number"
              step="0.1"
              min="0.1"
              value={restockAmount}
              onChange={(e) => setRestockAmount(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setRestockTarget(null)}
              className="px-4 py-2 text-sm font-medium text-[#665B53] hover:text-[#1F1916] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[#B45309] text-white text-sm font-medium rounded-lg hover:bg-[#92400E] cursor-pointer"
            >
              Add Stock
            </button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Inventory Modal with Quick Templates */}
      <Modal
        open={modalOpen}
        onClose={resetAndCloseModal}
        title={editingItem ? `Edit ${editingItem.name}` : 'Add Stock Item'}
        description="SKU auto-fills from the item name so adding stock takes seconds."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          {formErrors.form && (
            <div role="alert" className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/25 text-xs text-[#991B1B]">
              {formErrors.form}
            </div>
          )}

          {!editingItem && (
            <div>
              <p className="text-[11px] font-medium text-[#665B53] mb-1.5">Quick Fill</p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_INVENTORY_TEMPLATES.slice(0, 6).map((tpl) => (
                  <button
                    key={tpl.name}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-[#E6DDD0] bg-[#FAF7F2] text-[#4D433B] hover:border-[#B45309] hover:text-[#1F1916] cursor-pointer"
                  >
                    {tpl.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="inv-name" className="block text-xs font-medium text-[#1F1916] mb-1.5">
              Item Name *
            </label>
            <input
              id="inv-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              placeholder="e.g. Assam CTC Chai Patti"
              className="w-full px-3 py-2 text-sm bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
            />
            {formErrors.name && <p className="text-xs text-[#B91C1C] mt-1">{formErrors.name}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="inv-category" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Category
              </label>
              <select
                id="inv-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as InventoryCategory)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
              >
                {INVENTORY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="inv-sku" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Code / SKU (auto-filled)
              </label>
              <input
                id="inv-sku"
                type="text"
                value={sku}
                onChange={(e) => {
                  setSkuManuallyEdited(true);
                  setSku(e.target.value.toUpperCase());
                }}
                placeholder="ASS-CHA-01"
                maxLength={32}
                className="w-full px-3 py-2 text-sm font-mono uppercase bg-[#FAF7F2] border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
              {formErrors.sku && <p className="text-xs text-[#B91C1C] mt-1">{formErrors.sku}</p>}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="inv-stock" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                In Hand *
              </label>
              <input
                id="inv-stock"
                type="number"
                step="0.01"
                min="0"
                value={currentStock}
                onChange={(e) => setCurrentStock(e.target.value)}
                placeholder="10"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
              {formErrors.currentStock && (
                <p className="text-xs text-[#B91C1C] mt-1">{formErrors.currentStock}</p>
              )}
            </div>
            <div>
              <label htmlFor="inv-par" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Alert Below
              </label>
              <input
                id="inv-par"
                type="number"
                step="0.01"
                min="0"
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                placeholder="2"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
              {formErrors.reorderLevel && (
                <p className="text-xs text-[#B91C1C] mt-1">{formErrors.reorderLevel}</p>
              )}
            </div>
            <div>
              <label htmlFor="inv-unit" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Unit
              </label>
              <select
                id="inv-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
              >
                {INVENTORY_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
              {formErrors.unit && <p className="text-xs text-[#B91C1C] mt-1">{formErrors.unit}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="inv-cost" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Cost per {unit} (₹ INR)
              </label>
              <input
                id="inv-cost"
                type="number"
                step="0.50"
                min="0"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                placeholder="480"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
              {formErrors.unitCost && (
                <p className="text-xs text-[#B91C1C] mt-1">{formErrors.unitCost}</p>
              )}
            </div>
            <div>
              <label htmlFor="inv-supplier" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Vendor / Supplier (optional)
              </label>
              <input
                id="inv-supplier"
                type="text"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                maxLength={80}
                placeholder="e.g. Local Dairy Vendor"
                className="w-full px-3 py-2 text-sm bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#E6DDD0] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={resetAndCloseModal}
              className="px-4 py-2 text-sm font-medium text-[#665B53] hover:text-[#1F1916] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-[#B45309] text-white text-sm font-medium rounded-lg hover:bg-[#92400E] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Saving...' : editingItem ? 'Save Changes' : 'Add Stock Item'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Remove inventory item"
        description={
          deleteTarget
            ? `Delete "${deleteTarget.name}" (${deleteTarget.sku}) from inventory tracking?`
            : undefined
        }
        maxWidthClass="max-w-sm"
      >
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 text-sm font-medium text-[#665B53] hover:text-[#1F1916] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (deleteTarget) {
                void onDeleteItem(deleteTarget.id).then(() => setDeleteTarget(null));
              }
            }}
            className="px-4 py-2 bg-[#B91C1C] text-white text-sm font-medium rounded-lg hover:bg-[#991B1B] cursor-pointer"
          >
            Delete
          </button>
        </div>
      </Modal>
    </div>
  );
}
