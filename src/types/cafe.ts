export const MENU_CATEGORIES = [
  'Chai & Coffee',
  'Cold Beverages',
  'Breakfast & Snacks',
  'North Indian',
  'South Indian',
  'Italian (Pasta & Pizza)',
  'Chinese & Pan-Asian',
  'Continental & Burgers',
  'Mexican & Wraps',
  'Desserts & Bakery',
] as const;

export type MenuCategory = (typeof MENU_CATEGORIES)[number];

export type CuisineGroup = 'Indian' | 'Global';

export const GLOBAL_MENU_CATEGORIES: readonly MenuCategory[] = [
  'Italian (Pasta & Pizza)',
  'Chinese & Pan-Asian',
  'Continental & Burgers',
  'Mexican & Wraps',
  'Desserts & Bakery',
];

export function getCategoryCuisineGroup(category: MenuCategory): CuisineGroup {
  return GLOBAL_MENU_CATEGORIES.includes(category) ? 'Global' : 'Indian';
}

export const TABLE_ZONES = [
  'Main Hall',
  'AC Dining',
  'Terrace / Lawn',
  'Bar Counter',
  'Family Booth',
] as const;

export type TableZone = (typeof TABLE_ZONES)[number];

export const TABLE_STATUSES = ['available', 'occupied', 'reserved'] as const;
export type TableStatus = (typeof TABLE_STATUSES)[number];

export const INVENTORY_CATEGORIES = [
  'Tea & Coffee Beans',
  'Dairy & Paneer',
  'Spices & Masala',
  'Flours & Dry Goods',
  'Packaging & Cups',
] as const;

export type InventoryCategory = (typeof INVENTORY_CATEGORIES)[number];

export const ORDER_STATUSES = [
  'pending',
  'preparing',
  'ready',
  'completed',
  'cancelled',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type OrderSource = 'qr_menu' | 'pos';
export type PaymentStatus = 'unpaid' | 'paid';
export type PaymentMethod = 'upi' | 'cash' | 'card';

export const BUSINESS_TYPES = [
  'Cafe',
  'Restaurant',
  'Hotel',
  'Bakery',
  'Cloud Kitchen',
] as const;

export type BusinessType = (typeof BUSINESS_TYPES)[number];

export const STAFF_ROLES = [
  'Owner',
  'Manager',
  'Barista',
  'Chef',
  'Server',
  'Cashier',
] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

export const STAFF_SHIFTS = [
  'Morning',
  'Afternoon',
  'Evening',
  'All Day',
] as const;

export type StaffShift = (typeof STAFF_SHIFTS)[number];

export const STAFF_STATUSES = ['active', 'on_leave', 'inactive'] as const;
export type StaffStatus = (typeof STAFF_STATUSES)[number];

export interface CafeProfile {
  cafeName: string;
  tagline?: string;
  businessType: BusinessType;
  ownerName: string;
  email: string;
  phone: string;
  gstin?: string;
  fssaiId?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  upiId?: string;
  gstRate: number;
  createdAt: string;
  updatedAt: string;
}

export interface PublicBranding {
  cafeName: string;
  tagline?: string;
  businessType: BusinessType;
  gstin?: string;
  fssaiId?: string;
  city?: string;
  state?: string;
  upiId?: string;
  gstRate: number;
}

export interface MenuItem {
  id: string;
  name: string;
  category: MenuCategory;
  price: number;
  description: string;
  imageUrl?: string;
  available: boolean;
  isVeg?: boolean;
  prepTimeMins: number;
  dietaryNotes?: string;
  inventoryItemId?: string;
  inventoryUsagePerOrder?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CafeTable {
  id: string;
  code: string;
  name: string;
  zone: TableZone;
  capacity: number;
  status: TableStatus;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  category: InventoryCategory;
  currentStock: number;
  reorderLevel: number;
  unit: string;
  unitCost: number;
  supplier: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  category: MenuCategory;
  price: number;
  quantity: number;
  notes?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  tableCode: string;
  customerName?: string;
  source: OrderSource;
  status: OrderStatus;
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  items: OrderItem[];
  subtotal: number;
  tax: number;
  total: number;
  notes?: string;
  inventoryDeducted?: boolean;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: StaffRole;
  shift: StaffShift;
  status: StaffStatus;
  hourlyRate: number;
  hireDate: string;
  createdAt: string;
  updatedAt: string;
}

export type AppView =
  | 'dashboard'
  | 'menu'
  | 'tables'
  | 'qr_preview'
  | 'inventory'
  | 'staff'
  | 'profile';

export type WorkspaceMode = 'firebase' | 'local';

export interface ActiveSession {
  mode: WorkspaceMode;
  uid: string;
  displayName: string;
  email: string;
  role: StaffRole;
  photoURL?: string;
}

export const IMAGE_PRESETS: { label: string; url: string }[] = [
  { label: 'Kulhad Masala Chai', url: '/src/assets/images/menu_indian_masala_chai_1797666999861.jpg' },
  { label: 'Masala Dosa & Chutney', url: '/src/assets/images/menu_indian_dosa_1797667002726.jpg' },
  { label: 'Wood-Fired Margherita Pizza', url: '/src/assets/images/menu_italian_pizza_1797667001647.jpg' },
  { label: 'Creamy Alfredo Pasta', url: '/src/assets/images/menu_italian_pasta_1797667002619.jpg' },
  { label: 'Veg Hakka Noodles', url: '/src/assets/images/menu_pan_asian_noodles_1797667002040.jpg' },
  { label: 'Latte / Filter Coffee', url: '/src/assets/images/menu_latte_art_1797662832280.jpg' },
  { label: 'Cold Beverage / Matcha', url: '/src/assets/images/menu_iced_matcha_1797662833138.jpg' },
  { label: 'Iced Coffee Tonic', url: '/src/assets/images/menu_cold_brew_1797662834200.jpg' },
  { label: 'Butter Croissant / Bakery', url: '/src/assets/images/menu_croissant_pastry_1797662833646.jpg' },
  { label: 'Savoury Toast / Continental', url: '/src/assets/images/menu_sourdough_toast_1797662834038.jpg' },
];

export interface QuickMenuTemplate {
  name: string;
  category: MenuCategory;
  price: number;
  prepTimeMins: number;
  isVeg: boolean;
  description: string;
  imageUrl: string;
  dietaryNotes?: string;
}

export const QUICK_MENU_TEMPLATES: QuickMenuTemplate[] = [
  // Indian Classics
  {
    name: 'Adrak Masala Chai',
    category: 'Chai & Coffee',
    price: 50,
    prepTimeMins: 5,
    isVeg: true,
    description: 'Slow-brewed Assam CTC chai with crushed ginger, green cardamom, and fresh milk.',
    imageUrl: '/src/assets/images/menu_indian_masala_chai_1797666999861.jpg',
    dietaryNotes: 'Less sugar option',
  },
  {
    name: 'Masala Dosa',
    category: 'South Indian',
    price: 140,
    prepTimeMins: 10,
    isVeg: true,
    description: 'Crisp golden crepe filled with spiced potato masala, served with sambar and chutneys.',
    imageUrl: '/src/assets/images/menu_indian_dosa_1797667002726.jpg',
    dietaryNotes: 'Gluten-free · Jain option',
  },
  {
    name: 'South Indian Filter Coffee',
    category: 'Chai & Coffee',
    price: 70,
    prepTimeMins: 4,
    isVeg: true,
    description: 'Strong chicory-blend decoction frothed with hot milk.',
    imageUrl: '/src/assets/images/menu_latte_art_1797662832280.jpg',
  },
  {
    name: 'Paneer Butter Masala',
    category: 'North Indian',
    price: 280,
    prepTimeMins: 15,
    isVeg: true,
    description: 'Soft cottage cheese simmered in rich tomato-cashew makhani gravy with butter.',
    imageUrl: '/src/assets/images/menu_sourdough_toast_1797662834038.jpg',
    dietaryNotes: 'Jain option available',
  },
  // Foreign / Global Dishes
  {
    name: 'Margherita Pizza',
    category: 'Italian (Pasta & Pizza)',
    price: 290,
    prepTimeMins: 14,
    isVeg: true,
    description: 'Wood-fired thin crust pizza with San Marzano tomato sauce, mozzarella, and fresh basil.',
    imageUrl: '/src/assets/images/menu_italian_pizza_1797667001647.jpg',
    dietaryNotes: 'Italian classic',
  },
  {
    name: 'Creamy Alfredo Pasta',
    category: 'Italian (Pasta & Pizza)',
    price: 260,
    prepTimeMins: 12,
    isVeg: true,
    description: 'Al dente penne tossed in garlic parmesan cream sauce with sauteed mushrooms and herbs.',
    imageUrl: '/src/assets/images/menu_italian_pasta_1797667002619.jpg',
    dietaryNotes: 'Italian classic',
  },
  {
    name: 'Veg Hakka Noodles',
    category: 'Chinese & Pan-Asian',
    price: 210,
    prepTimeMins: 10,
    isVeg: true,
    description: 'Wok-tossed noodles with crisp bell peppers, spring onions, garlic, and toasted sesame.',
    imageUrl: '/src/assets/images/menu_pan_asian_noodles_1797667002040.jpg',
    dietaryNotes: 'Pan-Asian favorite',
  },
  {
    name: 'Classic Butter Croissant',
    category: 'Desserts & Bakery',
    price: 130,
    prepTimeMins: 3,
    isVeg: true,
    description: 'Flaky, golden French-style laminated pastry baked fresh every morning.',
    imageUrl: '/src/assets/images/menu_croissant_pastry_1797662833646.jpg',
    dietaryNotes: 'Eggless option',
  },
  {
    name: 'Avocado Sourdough Toast',
    category: 'Continental & Burgers',
    price: 240,
    prepTimeMins: 8,
    isVeg: true,
    description: 'Toasted artisan sourdough topped with smashed avocado, chilli flakes, and herbs.',
    imageUrl: '/src/assets/images/menu_sourdough_toast_1797662834038.jpg',
    dietaryNotes: 'Continental breakfast',
  },
  {
    name: 'Loaded Veg Quesadilla',
    category: 'Mexican & Wraps',
    price: 220,
    prepTimeMins: 10,
    isVeg: true,
    description: 'Crisp grilled tortilla stuffed with spiced beans, sweet corn, jalapenos, and cheese.',
    imageUrl: '/src/assets/images/menu_sourdough_toast_1797662834038.jpg',
    dietaryNotes: 'Served with salsa',
  },
  {
    name: 'Iced Matcha Latte',
    category: 'Cold Beverages',
    price: 180,
    prepTimeMins: 4,
    isVeg: true,
    description: 'Ceremonial Japanese green tea whisked over chilled milk and ice.',
    imageUrl: '/src/assets/images/menu_iced_matcha_1797662833138.jpg',
    dietaryNotes: 'Dairy-free option',
  },
  {
    name: 'Cold Brew Espresso Tonic',
    category: 'Cold Beverages',
    price: 165,
    prepTimeMins: 4,
    isVeg: true,
    description: '18-hour cold brew poured over crisp tonic water and citrus peel.',
    imageUrl: '/src/assets/images/menu_cold_brew_1797662834200.jpg',
  },
];

export const WAITER_CALL_REASONS = [
  'Water',
  'Extra Plates & Napkins',
  'Help with Order',
  'Bring Bill',
  'Clean Table',
  'Other',
] as const;

export type WaiterCallReason = (typeof WAITER_CALL_REASONS)[number];
export type WaiterCallStatus = 'pending' | 'attended';

export interface WaiterCall {
  id: string;
  tableCode: string;
  reason: WaiterCallReason;
  note?: string;
  status: WaiterCallStatus;
  createdAt: string;
  updatedAt: string;
}

export const INVENTORY_UNITS = ['kg', 'g', 'L', 'ml', 'pcs', 'pkt', 'box', 'btl'] as const;

export const QUICK_INVENTORY_TEMPLATES: {
  name: string;
  category: InventoryCategory;
  unit: string;
  reorderLevel: number;
  unitCost: number;
}[] = [
  { name: 'Assam CTC Chai Patti', category: 'Tea & Coffee Beans', unit: 'kg', reorderLevel: 2, unitCost: 480 },
  { name: 'Coffee Beans', category: 'Tea & Coffee Beans', unit: 'kg', reorderLevel: 2, unitCost: 950 },
  { name: 'Full Cream Milk', category: 'Dairy & Paneer', unit: 'L', reorderLevel: 10, unitCost: 66 },
  { name: 'Fresh Paneer', category: 'Dairy & Paneer', unit: 'kg', reorderLevel: 2, unitCost: 420 },
  { name: 'Chai Masala / Cardamom', category: 'Spices & Masala', unit: 'pkt', reorderLevel: 3, unitCost: 180 },
  { name: 'Sugar', category: 'Flours & Dry Goods', unit: 'kg', reorderLevel: 5, unitCost: 46 },
  { name: 'Paper Cups (180 ml)', category: 'Packaging & Cups', unit: 'pcs', reorderLevel: 100, unitCost: 2.5 },
  { name: 'Takeaway Boxes', category: 'Packaging & Cups', unit: 'pcs', reorderLevel: 50, unitCost: 8 },
];

export const DEFAULT_BRANDING: PublicBranding = {
  cafeName: 'Your Cafe',
  businessType: 'Cafe',
  gstRate: 5,
};
