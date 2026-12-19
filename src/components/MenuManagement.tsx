import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Boxes,
  ImagePlus,
  Link2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  getCategoryCuisineGroup,
  IMAGE_PRESETS,
  INVENTORY_UNITS,
  MENU_CATEGORIES,
  QUICK_MENU_TEMPLATES,
} from '../types/cafe';
import type {
  CuisineGroup,
  InventoryCategory,
  InventoryItem,
  MenuCategory,
  MenuItem,
  QuickMenuTemplate,
} from '../types/cafe';
import {
  formatCurrency,
  formatServingAmount,
  formatStockEquivalent,
  fromServingAmount,
  getInventoryStatus,
  getServingUnit,
  roundStock,
  suggestStockForMenuItem,
  toServingAmount,
  validateMenuItemInput,
} from '../utils/cafeLogic';
import { Modal } from './Modal';
import { SmartImage } from './SmartImage';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_DATA_URL_LEN = 240000;
const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

async function compressImageFile(file: File): Promise<string> {
  if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Please select a JPG, PNG, or WebP image file.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Photo must be smaller than 10 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read the selected image.'));
    };
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
    el.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image processing is not supported in this browser.');

  const attempts: Array<{ maxDim: number; quality: number }> = [
    { maxDim: 640, quality: 0.78 },
    { maxDim: 520, quality: 0.65 },
    { maxDim: 420, quality: 0.56 },
  ];

  for (const { maxDim, quality } of attempts) {
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const compressed = canvas.toDataURL('image/jpeg', quality);
    if (compressed.length <= MAX_DATA_URL_LEN) {
      return compressed;
    }
  }

  throw new Error('Photo is still too large after compression. Try a simpler image or paste a URL.');
}

export interface AutoStockRequest {
  name: string;
  category: InventoryCategory;
  unit: string;
  reorderLevel: number;
  usagePerOrder: number;
}

interface MenuManagementProps {
  menuItems: MenuItem[];
  inventory: InventoryItem[];
  onSaveItem: (
    data: Omit<MenuItem, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
    autoCreateStock?: AutoStockRequest
  ) => Promise<void>;
  onToggleAvailability: (item: MenuItem) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onAdjustStock?: (item: InventoryItem, newStock: number) => Promise<void>;
  modalOpen: boolean;
  onSetModalOpen: (open: boolean) => void;
  editingItem: MenuItem | null;
  onSetEditingItem: (item: MenuItem | null) => void;
}

function VegBadge({ isVeg }: { isVeg?: boolean }) {
  const veg = isVeg !== false;
  return (
    <span
      title={veg ? 'Vegetarian' : 'Non-Vegetarian'}
      aria-label={veg ? 'Vegetarian' : 'Non-Vegetarian'}
      className={`inline-flex items-center justify-center w-3.5 h-3.5 border rounded-[2px] shrink-0 ${
        veg ? 'border-[#1F5E43]' : 'border-[#B91C1C]'
      }`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${veg ? 'bg-[#1F5E43]' : 'bg-[#B91C1C]'}`}
      />
    </span>
  );
}

export function MenuManagement({
  menuItems,
  inventory,
  onSaveItem,
  onToggleAvailability,
  onDeleteItem,
  onAdjustStock,
  modalOpen,
  onSetModalOpen,
  editingItem,
  onSetEditingItem,
}: MenuManagementProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [cuisineFilter, setCuisineFilter] = useState<'all' | CuisineGroup>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | MenuCategory>('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'available' | 'hidden'>('all');
  const [deleteTarget, setDeleteTarget] = useState<MenuItem | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [quickStockTarget, setQuickStockTarget] = useState<InventoryItem | null>(null);
  const [quickStockValue, setQuickStockValue] = useState('');

  const [name, setName] = useState('');
  const [category, setCategory] = useState<MenuCategory>('Chai & Coffee');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [prepTimeMins, setPrepTimeMins] = useState('5');
  const [dietaryNotes, setDietaryNotes] = useState('');
  const [imageUrl, setImageUrl] = useState(IMAGE_PRESETS[0].url);
  const [imageMode, setImageMode] = useState<'upload' | 'presets' | 'url'>('upload');
  const [imageProcessing, setImageProcessing] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [available, setAvailable] = useState(true);
  const [isVeg, setIsVeg] = useState(true);

  // Stock linking / auto-creation fields
  const [stockMode, setStockMode] = useState<'auto' | 'link' | 'none'>('auto');
  const [inventoryItemId, setInventoryItemId] = useState('');
  const [inventoryUsagePerOrder, setInventoryUsagePerOrder] = useState('10');
  const [autoStockName, setAutoStockName] = useState('');
  const [autoStockUnit, setAutoStockUnit] = useState('kg');
  const [autoStockCategory, setAutoStockCategory] = useState<InventoryCategory>('Tea & Coffee Beans');
  const [autoStockReorder, setAutoStockReorder] = useState('0.5');
  const [autoStockEdited, setAutoStockEdited] = useState(false);

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const selectedLinkedInv = useMemo(
    () => inventory.find((inv) => inv.id === inventoryItemId) ?? null,
    [inventory, inventoryItemId]
  );
  const autoServing = useMemo(() => getServingUnit(autoStockUnit), [autoStockUnit]);
  const linkServing = useMemo(
    () => getServingUnit(selectedLinkedInv?.unit ?? 'pcs'),
    [selectedLinkedInv]
  );

  useEffect(() => {
    if (!modalOpen) return;
    if (editingItem) {
      const linked = inventory.find((inv) => inv.id === editingItem.inventoryItemId);
      const baseUnit = linked?.unit ?? 'pcs';
      setName(editingItem.name);
      setCategory(editingItem.category);
      setPrice(editingItem.price.toFixed(2));
      setDescription(editingItem.description);
      setPrepTimeMins(String(editingItem.prepTimeMins));
      setDietaryNotes(editingItem.dietaryNotes ?? '');
      const existingImg = editingItem.imageUrl ?? '';
      setImageUrl(existingImg);
      if (existingImg.startsWith('data:image/')) {
        setImageMode('upload');
      } else if (existingImg && !IMAGE_PRESETS.some((p) => p.url === existingImg)) {
        setImageMode('url');
      } else {
        setImageMode('presets');
      }
      setAvailable(editingItem.available);
      setIsVeg(editingItem.isVeg !== false);
      setStockMode(editingItem.inventoryItemId ? 'link' : 'none');
      setInventoryItemId(editingItem.inventoryItemId ?? '');
      setInventoryUsagePerOrder(
        editingItem.inventoryUsagePerOrder !== undefined
          ? String(toServingAmount(editingItem.inventoryUsagePerOrder, baseUnit))
          : String(getServingUnit(baseUnit).placeholder)
      );
      setAutoStockEdited(true);
    } else {
      setName('');
      setCategory('Chai & Coffee');
      setPrice('');
      setDescription('');
      setPrepTimeMins('5');
      setDietaryNotes('');
      setImageUrl(IMAGE_PRESETS[0].url);
      setImageMode('upload');
      setAvailable(true);
      setIsVeg(true);
      setStockMode('auto');
      setInventoryItemId('');
      setAutoStockName('');
      setAutoStockUnit('kg');
      setAutoStockCategory('Tea & Coffee Beans');
      setAutoStockReorder('0.5');
      setInventoryUsagePerOrder('10');
      setAutoStockEdited(false);
    }
    setImageError(null);
    setImageProcessing(false);
    setFormErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalOpen, editingItem]);

  // Smart auto-suggestion for linked 0-stock ingredient when adding a new menu item
  useEffect(() => {
    if (!modalOpen || editingItem || stockMode !== 'auto' || autoStockEdited) return;
    if (!name.trim()) {
      setAutoStockName('');
      return;
    }
    const suggestion = suggestStockForMenuItem(name, category);
    setAutoStockName(suggestion.name);
    setAutoStockUnit(suggestion.unit);
    setAutoStockCategory(suggestion.category);
    setAutoStockReorder(String(suggestion.reorderLevel));
    setInventoryUsagePerOrder(String(toServingAmount(suggestion.usagePerOrder, suggestion.unit)));
  }, [name, category, modalOpen, editingItem, stockMode, autoStockEdited]);

  const openCreateModal = () => {
    onSetEditingItem(null);
    onSetModalOpen(true);
  };

  const applyTemplate = (tpl: QuickMenuTemplate) => {
    const suggestion = suggestStockForMenuItem(tpl.name, tpl.category);
    onSetEditingItem(null);
    setTemplatesOpen(false);
    onSetModalOpen(true);
    window.setTimeout(() => {
      setName(tpl.name);
      setCategory(tpl.category);
      setPrice(String(tpl.price));
      setPrepTimeMins(String(tpl.prepTimeMins));
      setIsVeg(tpl.isVeg);
      setDescription(tpl.description);
      setDietaryNotes(tpl.dietaryNotes ?? '');
      setImageUrl(tpl.imageUrl);
      setImageMode('presets');
      setImageError(null);
      setAvailable(true);
      setStockMode('auto');
      setAutoStockEdited(false);
      setAutoStockName(suggestion.name);
      setAutoStockUnit(suggestion.unit);
      setAutoStockCategory(suggestion.category);
      setAutoStockReorder(String(suggestion.reorderLevel));
      setInventoryUsagePerOrder(String(toServingAmount(suggestion.usagePerOrder, suggestion.unit)));
      setFormErrors({});
    }, 0);
  };

  const handlePhotoFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setImageError(null);
    setImageProcessing(true);
    try {
      const compressed = await compressImageFile(file);
      setImageUrl(compressed);
      setFormErrors((prev) => {
        if (!prev.imageUrl) return prev;
        const next = { ...prev };
        delete next.imageUrl;
        return next;
      });
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Could not process the image.');
    } finally {
      setImageProcessing(false);
    }
  };

  const openEditModal = (item: MenuItem) => {
    onSetEditingItem(item);
    onSetModalOpen(true);
  };

  const visibleCategories = useMemo(
    () =>
      cuisineFilter === 'all'
        ? MENU_CATEGORIES
        : MENU_CATEGORIES.filter((cat) => getCategoryCuisineGroup(cat) === cuisineFilter),
    [cuisineFilter]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (cuisineFilter !== 'all' && getCategoryCuisineGroup(item.category) !== cuisineFilter) {
        return false;
      }
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (availabilityFilter === 'available' && !item.available) return false;
      if (availabilityFilter === 'hidden' && item.available) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [menuItems, cuisineFilter, categoryFilter, availabilityFilter, searchQuery]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const numericPrice = Number.parseFloat(price);
    const numericPrep = Number.parseInt(prepTimeMins, 10);
    const numericUsage = Number.parseFloat(inventoryUsagePerOrder);
    const numericReorder = Number.parseFloat(autoStockReorder);

    const linkedUsageInStockUnit =
      stockMode === 'link' && inventoryItemId && !Number.isNaN(numericUsage) && numericUsage > 0
        ? fromServingAmount(numericUsage, selectedLinkedInv?.unit ?? 'pcs')
        : undefined;

    const payload: Omit<MenuItem, 'id' | 'createdAt' | 'updatedAt'> = {
      name: name.trim(),
      category,
      price: Number.isNaN(numericPrice) ? -1 : Math.round(numericPrice * 100) / 100,
      description: description.trim(),
      available,
      isVeg,
      prepTimeMins: Number.isNaN(numericPrep) ? -1 : numericPrep,
      dietaryNotes: dietaryNotes.trim() || undefined,
      imageUrl: imageUrl.trim() || undefined,
      inventoryItemId: stockMode === 'link' && inventoryItemId ? inventoryItemId : undefined,
      inventoryUsagePerOrder: linkedUsageInStockUnit,
    };

    const validation = validateMenuItemInput(payload);
    if (!validation.valid) {
      setFormErrors(validation.errors);
      return;
    }

    let autoCreateStock: AutoStockRequest | undefined;
    if (!editingItem && stockMode === 'auto') {
      const suggestion = suggestStockForMenuItem(payload.name, payload.category);
      const resolvedUnit = autoStockUnit.trim() || suggestion.unit;
      autoCreateStock = {
        name: autoStockName.trim() || suggestion.name,
        category: autoStockCategory || suggestion.category,
        unit: resolvedUnit,
        reorderLevel:
          !Number.isNaN(numericReorder) && numericReorder >= 0
            ? roundStock(numericReorder)
            : suggestion.reorderLevel,
        usagePerOrder:
          !Number.isNaN(numericUsage) && numericUsage > 0
            ? fromServingAmount(numericUsage, resolvedUnit)
            : suggestion.usagePerOrder,
      };
    }

    setFormErrors({});
    setSubmitting(true);
    try {
      await onSaveItem(payload, editingItem?.id, autoCreateStock);
      onSetModalOpen(false);
    } catch (err) {
      setFormErrors({ form: err instanceof Error ? err.message : 'Unable to save menu item.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickStockSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!quickStockTarget || !onAdjustStock) return;
    const nextVal = Number.parseFloat(quickStockValue);
    if (Number.isNaN(nextVal) || nextVal < 0) return;
    await onAdjustStock(quickStockTarget, roundStock(nextVal));
    setQuickStockTarget(null);
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-[#E7DCCB] rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
            <div className="relative flex-1 max-w-sm">
              <Search
                className="w-4 h-4 text-[#66554A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chai, dosa, pizza, noodles..."
                aria-label="Search menu items"
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#FBF6EE] border border-[#E7DCCB] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#EFE7DA] rounded-lg w-fit">
              {([
                { id: 'all', label: 'All' },
                { id: 'Indian', label: 'Indian' },
                { id: 'Global', label: 'Global / Foreign' },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setCuisineFilter(tab.id);
                    setCategoryFilter('all');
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

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | MenuCategory)}
              aria-label="Filter by category"
              className="px-3 py-2 text-sm bg-white border border-[#E7DCCB] rounded-lg focus:outline-none focus:border-[#B45309]"
            >
              <option value="all">All Categories ({visibleCategories.length})</option>
              {visibleCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#EFE7DA] rounded-lg">
              {([
                { id: 'all', label: 'All' },
                { id: 'available', label: 'Available' },
                { id: 'hidden', label: 'Sold Out' },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAvailabilityFilter(tab.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    availabilityFilter === tab.id
                      ? 'bg-white text-[#221610] shadow-xs'
                      : 'text-[#66554A] hover:text-[#221610]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setTemplatesOpen(true)}
              className="px-3 py-2 text-xs font-medium bg-[#FBF6EE] border border-[#D8CEC0] text-[#221610] rounded-lg hover:border-[#B45309] transition-colors cursor-pointer whitespace-nowrap"
            >
              Quick Templates
            </button>
          </div>
        </div>

        <p className="text-xs text-[#66554A] font-mono tabular-nums">
          {filteredItems.length} of {menuItems.length} items shown
        </p>
      </div>

      {/* Menu Grid / Empty States */}
      {menuItems.length === 0 ? (
        <div className="bg-white border border-[#E7DCCB] rounded-xl p-6 sm:p-10 space-y-6">
          <div className="text-center max-w-lg mx-auto">
            <div className="w-12 h-12 rounded-xl bg-[#F3ECE1] text-[#B45309] flex items-center justify-center mx-auto mb-3">
              <UtensilsCrossed className="w-6 h-6" aria-hidden="true" />
            </div>
            <h3 className="text-lg font-semibold text-[#221610]">Build your Indian &amp; Global menu</h3>
            <p className="text-sm text-[#66554A] mt-1.5">
              Tap any popular Indian or foreign dish below to pre-fill details and auto-create its stock at 0 (with gram/ml serving deduction), or add a custom item.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {QUICK_MENU_TEMPLATES.slice(0, 8).map((tpl) => {
              const origin = getCategoryCuisineGroup(tpl.category);
              return (
                <button
                  key={tpl.name}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="text-left p-3 rounded-xl border border-[#E7DCCB] bg-[#FBF6EE] hover:border-[#B45309] hover:bg-white transition-colors cursor-pointer flex items-center gap-3"
                >
                  <div className="w-12 h-12 rounded-lg overflow-hidden bg-[#EFE7DA] shrink-0">
                    <SmartImage
                      src={tpl.imageUrl}
                      alt={tpl.name}
                      fallbackTitle={tpl.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#221610] truncate">{tpl.name}</p>
                    <p className="text-[11px] text-[#66554A] truncate mt-0.5">
                      {origin} · <span className="font-mono tabular-nums">{formatCurrency(tpl.price)}</span>
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#B45309] text-white text-sm font-medium rounded-lg hover:bg-[#92400E] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Add Custom Dish / Beverage
            </button>
            <button
              type="button"
              onClick={() => setTemplatesOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-[#D8CEC0] text-[#221610] text-sm font-medium rounded-lg hover:border-[#B45309] transition-colors cursor-pointer"
            >
              View All {QUICK_MENU_TEMPLATES.length} Templates
            </button>
          </div>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white border border-[#E7DCCB] rounded-xl p-12 text-center">
          <p className="text-sm text-[#66554A] mb-4">No menu items match your search or filters.</p>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#24140D] text-white text-sm font-medium rounded-lg hover:bg-[#3A2217] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add Menu Item
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredItems.map((item) => {
            const linkedInv = inventory.find((inv) => inv.id === item.inventoryItemId);
            const invStatus = linkedInv
              ? getInventoryStatus(linkedInv.currentStock, linkedInv.reorderLevel)
              : null;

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
                    className={`w-full h-full object-cover transition-transform duration-300 ${
                      !item.available ? 'opacity-50 grayscale-[40%]' : ''
                    }`}
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-[#66554A]">
                        {getCategoryCuisineGroup(item.category)} · {item.category} · {item.prepTimeMins} min
                      </p>
                      <div className="flex items-center gap-2 mt-1 min-w-0">
                        <VegBadge isVeg={item.isVeg} />
                        <h3 className="text-base font-semibold text-[#1F1916] truncate">
                          {item.name}
                        </h3>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-semibold text-[#1F1916] tabular-nums shrink-0">
                      {formatCurrency(item.price)}
                    </span>
                  </div>

                  <p className="text-sm text-[#665B53] mt-2 line-clamp-2 flex-1 leading-relaxed">
                    {item.description || 'No description provided.'}
                  </p>

                  {linkedInv && (
                    <div className="mt-3 p-2.5 rounded-lg bg-[#FAF7F2] border border-[#E6DDD0] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-[#1F1916] truncate">
                          {linkedInv.name}
                        </p>
                        <p
                          className={`text-[11px] font-mono tabular-nums ${
                            invStatus === 'out_of_stock'
                              ? 'text-[#B91C1C]'
                              : invStatus === 'low_stock'
                                ? 'text-[#B45309]'
                                : 'text-[#1F5E43]'
                          }`}
                        >
                          {(() => {
                            const equiv = formatStockEquivalent(linkedInv.currentStock, linkedInv.unit);
                            if (equiv && linkedInv.currentStock > 0 && linkedInv.currentStock < 1) {
                              return `Stock: ${equiv} (${linkedInv.currentStock} ${linkedInv.unit})`;
                            }
                            if (equiv && linkedInv.currentStock >= 1) {
                              return `Stock: ${linkedInv.currentStock} ${linkedInv.unit} (${equiv})`;
                            }
                            return `Stock: ${linkedInv.currentStock} ${linkedInv.unit}`;
                          })()}
                        </p>
                        {item.inventoryUsagePerOrder ? (
                          <p className="text-[10px] font-mono tabular-nums text-[#665B53] mt-0.5">
                            Deducts {formatServingAmount(item.inventoryUsagePerOrder, linkedInv.unit)} / order
                          </p>
                        ) : null}
                      </div>
                      {onAdjustStock && (
                        <button
                          type="button"
                          onClick={() => {
                            setQuickStockTarget(linkedInv);
                            setQuickStockValue(String(linkedInv.currentStock));
                          }}
                          className="px-2.5 py-1 text-[11px] font-medium bg-white border border-[#D8CEC0] text-[#1F1916] rounded-md hover:border-[#B45309] cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Set Stock
                        </button>
                      )}
                    </div>
                  )}

                  {!linkedInv && item.dietaryNotes && (
                    <p className="text-xs text-[#7A6F66] mt-3 truncate">{item.dietaryNotes}</p>
                  )}

                  <div className="mt-4 pt-3 border-t border-[#F0E8DC] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void onToggleAvailability(item)}
                      className={`text-xs font-medium cursor-pointer hover:underline ${
                        item.available ? 'text-[#1F5E43]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {item.available ? 'In stock · Mark sold out' : 'Sold out · Mark available'}
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        aria-label={`Edit ${item.name}`}
                        className="p-2 text-[#665B53] hover:text-[#1F1916] hover:bg-[#F3ECE1] rounded-lg transition-colors cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        aria-label={`Delete ${item.name}`}
                        className="p-2 text-[#665B53] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Menu Item Modal */}
      <Modal
        open={modalOpen}
        onClose={() => onSetModalOpen(false)}
        title={editingItem ? `Edit ${editingItem.name}` : 'Add Menu Item'}
        description="Adding a new item automatically creates its linked stock at 0 so you can adjust quantity and auto-deduct on orders."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {formErrors.form && (
            <div role="alert" className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/25 text-xs text-[#991B1B]">
              {formErrors.form}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="menu-name" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Item Name
              </label>
              <input
                id="menu-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
                placeholder="e.g. Adrak Masala Chai or Butter Paneer Dosa"
                className="w-full px-3 py-2 text-sm bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
              {formErrors.name && <p className="text-xs text-[#B91C1C] mt-1">{formErrors.name}</p>}
            </div>

            <div>
              <label htmlFor="menu-category" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Category
              </label>
              <select
                id="menu-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as MenuCategory)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
              >
                {MENU_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="menu-price" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                  Price (₹ INR)
                </label>
                <input
                  id="menu-price"
                  type="number"
                  step="0.50"
                  min="1"
                  max="50000"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="60"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
                />
                {formErrors.price && <p className="text-xs text-[#B91C1C] mt-1">{formErrors.price}</p>}
              </div>
              <div>
                <label htmlFor="menu-prep" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                  Prep (min)
                </label>
                <input
                  id="menu-prep"
                  type="number"
                  min="0"
                  max="120"
                  value={prepTimeMins}
                  onChange={(e) => setPrepTimeMins(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
                />
                {formErrors.prepTimeMins && <p className="text-xs text-[#B91C1C] mt-1">{formErrors.prepTimeMins}</p>}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="menu-description" className="block text-xs font-medium text-[#1F1916] mb-1.5">
              Description
            </label>
            <textarea
              id="menu-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={280}
              placeholder="Ingredients, spice level, or serving style..."
              className="w-full px-3 py-2 text-sm bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309] resize-none"
            />
          </div>

          <div>
            <label htmlFor="menu-dietary" className="block text-xs font-medium text-[#1F1916] mb-1.5">
              Dietary Notes (optional)
            </label>
            <input
              id="menu-dietary"
              type="text"
              value={dietaryNotes}
              onChange={(e) => setDietaryNotes(e.target.value)}
              maxLength={80}
              placeholder="e.g. Jain option · Less sugar · Extra spicy"
              className="w-full px-3 py-2 text-sm bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
            />
          </div>

          {/* Item Image Picker (Upload / Visual Presets / URL) */}
          <div className="rounded-xl border border-[#E7DCCB] bg-[#FBF6EE] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#221610]">
                <ImagePlus className="w-3.5 h-3.5 text-[#C25E0C]" aria-hidden="true" />
                Item Photo
              </div>
              <div className="flex items-center gap-1 p-0.5 bg-[#EFE7DA] rounded-lg">
                {(
                  [
                    { id: 'upload', label: 'Upload', icon: Upload },
                    { id: 'presets', label: 'Presets', icon: Sparkles },
                    { id: 'url', label: 'Image URL', icon: Link2 },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = imageMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setImageMode(tab.id);
                        setImageError(null);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                        active ? 'bg-white text-[#221610] shadow-xs' : 'text-[#66554A] hover:text-[#221610]'
                      }`}
                    >
                      <Icon className="w-3 h-3" aria-hidden="true" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3.5 items-start">
              {/* Live Preview */}
              <div className="w-full sm:w-32 shrink-0">
                <div className="relative aspect-[4/3] rounded-lg overflow-hidden border border-[#E7DCCB] bg-[#EFE7DA]">
                  <SmartImage
                    src={imageUrl.trim() || undefined}
                    alt={name.trim() || 'Dish photo preview'}
                    fallbackTitle={name.trim() || 'No Photo'}
                    className="w-full h-full object-cover"
                  />
                  {imageUrl.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setImageUrl('');
                        setImageError(null);
                      }}
                      title="Remove photo"
                      aria-label="Remove photo"
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#24140D]/80 text-white hover:bg-[#B91C1C] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <p className="text-[10px] text-[#66554A] text-center mt-1 truncate">
                  {!imageUrl.trim()
                    ? 'Monogram fallback'
                    : imageUrl.startsWith('data:image/')
                      ? 'Uploaded photo'
                      : IMAGE_PRESETS.some((p) => p.url === imageUrl)
                        ? IMAGE_PRESETS.find((p) => p.url === imageUrl)?.label ?? 'Preset photo'
                        : 'Custom link'}
                </p>
              </div>

              {/* Mode Panel */}
              <div className="flex-1 min-w-0 w-full space-y-2">
                {imageMode === 'upload' && (
                  <div>
                    <input
                      ref={fileInputRef}
                      id="menu-image-upload"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => void handlePhotoFileChange(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={imageProcessing}
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full flex flex-col items-center justify-center gap-1.5 px-4 py-4 rounded-lg border-2 border-dashed border-[#D8C6B0] bg-white hover:border-[#C25E0C] hover:bg-[#FFFBF4] transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <Upload className="w-5 h-5 text-[#C25E0C]" aria-hidden="true" />
                      <span className="text-xs font-medium text-[#221610]">
                        {imageProcessing ? 'Optimizing photo...' : 'Choose photo from device'}
                      </span>
                      <span className="text-[11px] text-[#66554A]">
                        JPG, PNG, or WebP · auto-sized for fast QR loading
                      </span>
                    </button>
                  </div>
                )}

                {imageMode === 'presets' && (
                  <div className="grid grid-cols-5 gap-1.5 max-h-[124px] overflow-y-auto pr-0.5">
                    {IMAGE_PRESETS.map((preset) => {
                      const selected = imageUrl === preset.url;
                      return (
                        <button
                          key={preset.url}
                          type="button"
                          onClick={() => {
                            setImageUrl(preset.url);
                            setImageError(null);
                            setFormErrors((prev) => {
                              if (!prev.imageUrl) return prev;
                              const next = { ...prev };
                              delete next.imageUrl;
                              return next;
                            });
                          }}
                          title={preset.label}
                          aria-label={`Select preset ${preset.label}`}
                          aria-pressed={selected}
                          className={`group relative aspect-[4/3] rounded-md overflow-hidden border-2 transition-all cursor-pointer ${
                            selected
                              ? 'border-[#C25E0C] ring-2 ring-[#C25E0C]/25'
                              : 'border-transparent hover:border-[#D8C6B0]'
                          }`}
                        >
                          <SmartImage
                            src={preset.url}
                            alt={preset.label}
                            fallbackTitle={preset.label}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}

                {imageMode === 'url' && (
                  <div className="space-y-1.5">
                    <label htmlFor="menu-image-url" className="block text-[11px] font-medium text-[#221610]">
                      Direct Image URL (HTTPS)
                    </label>
                    <input
                      id="menu-image-url"
                      type="url"
                      value={imageUrl.startsWith('data:') ? '' : imageUrl}
                      onChange={(e) => {
                        setImageUrl(e.target.value);
                        setImageError(null);
                        setFormErrors((prev) => {
                          if (!prev.imageUrl) return prev;
                          const next = { ...prev };
                          delete next.imageUrl;
                          return next;
                        });
                      }}
                      placeholder="https://example.com/your-dish.jpg"
                      className="w-full px-3 py-2 text-xs bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#C25E0C]"
                    />
                    <p className="text-[11px] text-[#66554A]">
                      Paste any public dish image link. Preview updates instantly on the left.
                    </p>
                  </div>
                )}

                {(imageError || formErrors.imageUrl) && (
                  <p role="alert" className="text-[11px] text-[#B91C1C]">
                    {imageError || formErrors.imageUrl}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Stock & Auto-Deduction Section */}
          <div className="rounded-xl border border-[#E6DDD0] bg-[#FAF7F2] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1F1916]">
                <Boxes className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
                Stock &amp; Auto-Deduction on Orders
              </div>
              <div className="flex items-center gap-1 p-0.5 bg-[#EFE8DC] rounded-lg">
                {!editingItem && (
                  <button
                    type="button"
                    onClick={() => setStockMode('auto')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer ${
                      stockMode === 'auto' ? 'bg-white text-[#1F1916] shadow-xs' : 'text-[#665B53]'
                    }`}
                  >
                    Auto-Create (0)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStockMode('link')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer ${
                    stockMode === 'link' ? 'bg-white text-[#1F1916] shadow-xs' : 'text-[#665B53]'
                  }`}
                >
                  Link Existing
                </button>
                <button
                  type="button"
                  onClick={() => setStockMode('none')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer ${
                    stockMode === 'none' ? 'bg-white text-[#1F1916] shadow-xs' : 'text-[#665B53]'
                  }`}
                >
                  None
                </button>
              </div>
            </div>

            {stockMode === 'auto' && !editingItem && (
              <div className="space-y-3">
                <p className="text-[11px] text-[#665B53]">
                  A matching stock item starts at <strong>0</strong> so you can update your real stock right after adding. Every order automatically deducts the amount below.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="auto-stock-name" className="block text-[11px] font-medium text-[#1F1916] mb-1">
                      Stock Item / Ingredient Name
                    </label>
                    <input
                      id="auto-stock-name"
                      type="text"
                      value={autoStockName}
                      onChange={(e) => {
                        setAutoStockEdited(true);
                        setAutoStockName(e.target.value);
                      }}
                      maxLength={80}
                      placeholder="e.g. Masala Chai (Chai Patti)"
                      className="w-full px-3 py-1.5 text-xs bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
                    />
                  </div>
                  <div>
                    <label htmlFor="auto-stock-unit" className="block text-[11px] font-medium text-[#1F1916] mb-1">
                      Unit
                    </label>
                    <select
                      id="auto-stock-unit"
                      value={autoStockUnit}
                      onChange={(e) => {
                        const nextUnit = e.target.value;
                        const prevServing = getServingUnit(autoStockUnit).unit;
                        const nextServing = getServingUnit(nextUnit);
                        setAutoStockEdited(true);
                        setAutoStockUnit(nextUnit);
                        if (prevServing !== nextServing.unit) {
                          setInventoryUsagePerOrder(nextServing.placeholder);
                        }
                      }}
                      className="w-full px-3 py-1.5 text-xs bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
                    >
                      {INVENTORY_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="menu-inv-usage-auto" className="block text-[11px] font-medium text-[#1F1916] mb-1">
                      Deduct per Order ({autoServing.unit})
                    </label>
                    <input
                      id="menu-inv-usage-auto"
                      type="number"
                      step={autoServing.step}
                      min={autoServing.min}
                      max="10000"
                      value={inventoryUsagePerOrder}
                      onChange={(e) => {
                        setAutoStockEdited(true);
                        setInventoryUsagePerOrder(e.target.value);
                      }}
                      className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
                    />
                    {autoServing.factor > 1 && Number(inventoryUsagePerOrder) > 0 && (
                      <p className="text-[10px] text-[#665B53] mt-1 font-mono tabular-nums">
                        = {fromServingAmount(Number(inventoryUsagePerOrder), autoStockUnit)} {autoStockUnit} per serving
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="auto-stock-reorder" className="block text-[11px] font-medium text-[#1F1916] mb-1">
                      Low Stock Alert Below ({autoStockUnit})
                    </label>
                    <input
                      id="auto-stock-reorder"
                      type="number"
                      step="0.1"
                      min="0"
                      value={autoStockReorder}
                      onChange={(e) => {
                        setAutoStockEdited(true);
                        setAutoStockReorder(e.target.value);
                      }}
                      className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
                    />
                  </div>
                </div>
              </div>
            )}

            {stockMode === 'link' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="menu-inv-link" className="block text-[11px] font-medium text-[#1F1916] mb-1">
                    Choose Existing Stock Item
                  </label>
                  <select
                    id="menu-inv-link"
                    value={inventoryItemId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setInventoryItemId(nextId);
                      const nextInv = inventory.find((inv) => inv.id === nextId);
                      if (nextInv) {
                        setInventoryUsagePerOrder(getServingUnit(nextInv.unit).placeholder);
                      }
                    }}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
                  >
                    <option value="">Select ingredient...</option>
                    {inventory.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.name} ({inv.currentStock} {inv.unit})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="menu-inv-usage" className="block text-[11px] font-medium text-[#1F1916] mb-1">
                    Deduct / Order ({linkServing.unit})
                  </label>
                  <input
                    id="menu-inv-usage"
                    type="number"
                    step={linkServing.step}
                    min={linkServing.min}
                    max="10000"
                    disabled={!inventoryItemId}
                    value={inventoryUsagePerOrder}
                    onChange={(e) => setInventoryUsagePerOrder(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#D8CEC0] rounded-lg disabled:bg-[#F3ECE1] focus:outline-none focus:border-[#B45309]"
                  />
                </div>
              </div>
            )}

            {stockMode === 'none' && (
              <p className="text-[11px] text-[#665B53]">
                Orders for this item will not deduct from inventory.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsVeg(true)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  isVeg
                    ? 'border-[#1F5E43] bg-[#EFF7F3] text-[#1F5E43]'
                    : 'border-[#E6DDD0] bg-white text-[#665B53]'
                }`}
              >
                <VegBadge isVeg />
                Pure Veg
              </button>
              <button
                type="button"
                onClick={() => setIsVeg(false)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  !isVeg
                    ? 'border-[#B91C1C] bg-[#FEF2F2] text-[#B91C1C]'
                    : 'border-[#E6DDD0] bg-white text-[#665B53]'
                }`}
              >
                <VegBadge isVeg={false} />
                Non-Veg
              </button>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[#1F1916] cursor-pointer">
              <input
                type="checkbox"
                checked={available}
                onChange={(e) => setAvailable(e.target.checked)}
                className="w-4 h-4 rounded accent-[#1F5E43]"
              />
              Available on QR Menu
            </label>
          </div>

          <div className="pt-3 border-t border-[#E6DDD0] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => onSetModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-[#665B53] hover:text-[#1F1916] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-[#B45309] text-white text-sm font-medium rounded-lg hover:bg-[#92400E] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Saving...' : editingItem ? 'Save Changes' : 'Add Item'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Quick Adjust Stock Modal right from Menu card */}
      <Modal
        open={Boolean(quickStockTarget)}
        onClose={() => setQuickStockTarget(null)}
        title={quickStockTarget ? `Adjust Stock · ${quickStockTarget.name}` : 'Adjust Stock'}
        description={
          quickStockTarget
            ? `Enter the exact quantity you have in hand (${quickStockTarget.unit}). Future orders auto-deduct from this count.`
            : undefined
        }
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={(e) => void handleQuickStockSave(e)} className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[1, 2, 5, 10].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setQuickStockValue(String(val))}
                className={`px-3 py-1.5 text-xs font-mono font-medium rounded-lg border cursor-pointer ${
                  Number(quickStockValue) === val
                    ? 'bg-[#B45309] text-white border-[#B45309]'
                    : 'bg-[#FAF7F2] text-[#1F1916] border-[#E6DDD0] hover:border-[#B45309]'
                }`}
              >
                {val} {quickStockTarget?.unit}
              </button>
            ))}
          </div>
          <div>
            <label htmlFor="quick-menu-stock" className="block text-xs font-medium text-[#1F1916] mb-1.5">
              Stock in Hand ({quickStockTarget?.unit})
            </label>
            <input
              id="quick-menu-stock"
              type="number"
              step="0.001"
              min="0"
              value={quickStockValue}
              onChange={(e) => setQuickStockValue(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
            />
            {quickStockTarget &&
              formatStockEquivalent(Number(quickStockValue) || 0, quickStockTarget.unit) && (
                <p className="text-[11px] text-[#665B53] mt-1 font-mono tabular-nums">
                  = {formatStockEquivalent(Number(quickStockValue) || 0, quickStockTarget.unit)}
                </p>
              )}
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setQuickStockTarget(null)}
              className="px-4 py-2 text-sm font-medium text-[#665B53] hover:text-[#1F1916] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[#B45309] text-white text-sm font-medium rounded-lg hover:bg-[#92400E] cursor-pointer"
            >
              Save Stock
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Remove menu item"
        description={
          deleteTarget
            ? `Delete "${deleteTarget.name}" from the catalog and QR menu?`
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
            className="px-4 py-2 bg-[#B91C1C] text-white text-sm font-medium rounded-lg hover:bg-[#991B1B] transition-colors cursor-pointer"
          >
            Delete Item
          </button>
        </div>
      </Modal>
      {/* Quick-Add Indian & Global Dish Templates Modal */}
      <Modal
        open={templatesOpen}
        onClose={() => setTemplatesOpen(false)}
        title="Quick-Add Indian & Foreign Dishes"
        description="Tap any dish to pre-fill the Add Menu Item form with photo, price, and gram/ml stock auto-deduction. Nothing is added until you click Add Item."
        maxWidthClass="max-w-2xl"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto pr-1">
          {QUICK_MENU_TEMPLATES.map((tpl) => {
            const origin = getCategoryCuisineGroup(tpl.category);
            return (
              <button
                key={tpl.name}
                type="button"
                onClick={() => applyTemplate(tpl)}
                className="text-left p-3 rounded-xl border border-[#E7DCCB] bg-[#FBF6EE] hover:border-[#B45309] hover:bg-white transition-colors cursor-pointer flex items-center gap-3"
              >
                <div className="w-14 h-14 rounded-lg overflow-hidden bg-[#EFE7DA] shrink-0">
                  <SmartImage
                    src={tpl.imageUrl}
                    alt={tpl.name}
                    fallbackTitle={tpl.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <VegBadge isVeg={tpl.isVeg} />
                    <p className="text-sm font-semibold text-[#221610] truncate">{tpl.name}</p>
                  </div>
                  <p className="text-xs text-[#66554A] truncate mt-0.5">
                    {origin} · {tpl.category}
                  </p>
                  <p className="text-xs font-mono tabular-nums font-medium text-[#B45309] mt-0.5">
                    {formatCurrency(tpl.price)} · {tpl.prepTimeMins} min
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </Modal>
    </div>
  );
}
