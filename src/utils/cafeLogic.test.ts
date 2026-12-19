import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCategoryBreakdown,
  buildDailyRevenueSeries,
  buildInventoryCsv,
  buildSupplierReorderList,
  buildTableQrUrl,
  buildUpiPaymentUri,
  calculateCartTotals,
  canTransitionOrderStatus,
  computeInventoryValue,
  computeOrderStockDeductions,
  computeSalesMetrics,
  deductInventoryForOrder,
  formatCurrency,
  formatRelativeTime,
  formatServingAmount,
  formatStockEquivalent,
  fromServingAmount,
  generateSkuFromName,
  getInventoryStatus,
  getServingUnit,
  suggestStockForMenuItem,
  toServingAmount,
  validateCafeProfileInput,
  validateInventoryItemInput,
  validateMenuItemInput,
  validateStaffMemberInput,
  validateTableInput,
  validateWaiterCallInput,
} from './cafeLogic';
import type { InventoryItem, MenuItem, Order } from '../types/cafe';

const sampleNow = new Date('2026-12-18T14:00:00.000Z');

const sampleOrders: Order[] = [
  {
    id: 'o1',
    orderNumber: 'ORD-101',
    tableCode: 'T-01',
    source: 'qr_menu',
    status: 'completed',
    paymentStatus: 'paid',
    items: [
      { menuItemId: 'm1', name: 'Masala Chai', category: 'Chai & Coffee', price: 80, quantity: 2 },
      { menuItemId: 'm2', name: 'Bun Maska', category: 'Breakfast & Snacks', price: 60, quantity: 1 },
    ],
    subtotal: 220,
    tax: 11,
    total: 231,
    createdAt: '2026-12-18T10:15:00.000Z',
    updatedAt: '2026-12-18T10:25:00.000Z',
  },
  {
    id: 'o2',
    orderNumber: 'ORD-102',
    tableCode: 'T-02',
    source: 'pos',
    status: 'pending',
    paymentStatus: 'unpaid',
    items: [
      { menuItemId: 'm3', name: 'Masala Dosa', category: 'South Indian', price: 140, quantity: 1 },
    ],
    subtotal: 140,
    tax: 7,
    total: 147,
    createdAt: '2026-12-18T12:30:00.000Z',
    updatedAt: '2026-12-18T12:30:00.000Z',
  },
  {
    id: 'o3',
    orderNumber: 'ORD-103',
    tableCode: 'T-03',
    source: 'qr_menu',
    status: 'cancelled',
    items: [
      { menuItemId: 'm1', name: 'Masala Chai', category: 'Chai & Coffee', price: 80, quantity: 1 },
    ],
    subtotal: 80,
    tax: 4,
    total: 84,
    createdAt: '2026-12-18T13:00:00.000Z',
    updatedAt: '2026-12-18T13:05:00.000Z',
  },
  {
    id: 'o4',
    orderNumber: 'ORD-099',
    tableCode: 'T-01',
    source: 'pos',
    status: 'completed',
    items: [
      { menuItemId: 'm1', name: 'Masala Chai', category: 'Chai & Coffee', price: 80, quantity: 2 },
    ],
    subtotal: 160,
    tax: 8,
    total: 168,
    createdAt: '2026-12-17T11:00:00.000Z',
    updatedAt: '2026-12-17T11:10:00.000Z',
  },
];

const sampleInventory: InventoryItem[] = [
  {
    id: 'inv1',
    sku: 'TEA-ASSAM-01',
    name: 'Assam CTC Tea Leaves',
    category: 'Tea & Coffee Beans',
    currentStock: 10,
    reorderLevel: 4,
    unit: 'kg',
    unitCost: 420,
    supplier: 'Jorhat Estates',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-18T00:00:00.000Z',
  },
  {
    id: 'inv2',
    sku: 'MILK-FULL-01',
    name: 'Full Cream Milk',
    category: 'Dairy & Paneer',
    currentStock: 2,
    reorderLevel: 6,
    unit: 'L',
    unitCost: 68,
    supplier: 'Local Dairy Co.',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-18T00:00:00.000Z',
  },
  {
    id: 'inv3',
    sku: 'SPC-ELAI-01',
    name: 'Green Cardamom',
    category: 'Spices & Masala',
    currentStock: 0,
    reorderLevel: 1,
    unit: 'kg',
    unitCost: 2100,
    supplier: 'Idukki Spices',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-18T00:00:00.000Z',
  },
];

test('formatCurrency formats INR amounts cleanly', () => {
  assert.ok(formatCurrency(1250).includes('1,250.00'));
  assert.ok(formatCurrency(1250).includes('₹'));
});

test('computeSalesMetrics excludes cancelled orders and computes INR totals accurately', () => {
  const metrics = computeSalesMetrics(sampleOrders, sampleInventory, sampleNow);
  assert.equal(metrics.todayRevenue, 378);
  assert.equal(metrics.yesterdayRevenue, 168);
  assert.equal(metrics.totalOrdersToday, 3);
  assert.equal(metrics.completedOrdersToday, 1);
  assert.equal(metrics.activeQueueCount, 1);
  assert.equal(metrics.averageOrderValue, 189);
  assert.equal(metrics.lowStockCount, 1);
  assert.equal(metrics.outOfStockCount, 1);
  assert.equal(metrics.inventoryValue, 4336);
  assert.equal(metrics.revenueDeltaPct, 125);
});

test('calculateCartTotals splits 5% GST into CGST and SGST accurately', () => {
  const totals = calculateCartTotals(
    [
      { price: 120, quantity: 2 },
      { price: 60, quantity: 1 },
    ],
    5
  );
  assert.equal(totals.subtotal, 300);
  assert.equal(totals.tax, 15);
  assert.equal(totals.cgst, 7.5);
  assert.equal(totals.sgst, 7.5);
  assert.equal(totals.total, 315);
});

test('buildUpiPaymentUri builds valid INR UPI deep link', () => {
  const uri = buildUpiPaymentUri({
    upiId: 'chaihouse@upi',
    payeeName: 'Chai House',
    amount: 315,
    orderNumber: 'ORD-101',
  });
  assert.ok(uri.startsWith('upi://pay?pa=chaihouse%40upi'));
  assert.ok(uri.includes('am=315.00'));
  assert.ok(uri.includes('cu=INR'));
});

test('validateCafeProfileInput checks GSTIN, FSSAI, PIN, and phone', () => {
  const valid = validateCafeProfileInput({
    cafeName: 'Kesar Chai House',
    businessType: 'Cafe',
    ownerName: 'Kartik Shirsath',
    email: 'kartik@example.com',
    phone: '9876543210',
    gstin: '27AABCU9603R1ZM',
    fssaiId: '11523001000123',
    pincode: '411001',
    upiId: 'kesarchai@okaxis',
    gstRate: 5,
  });
  assert.equal(valid.valid, true);

  const invalid = validateCafeProfileInput({
    cafeName: '',
    businessType: 'Cafe',
    ownerName: '',
    email: 'bad',
    phone: '123',
    gstin: 'INVALID',
    fssaiId: '12345',
    pincode: '4110',
    upiId: 'invalid-upi',
    gstRate: 40,
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.gstin);
  assert.ok(invalid.errors.fssaiId);
  assert.ok(invalid.errors.phone);
});

test('other validators and helpers operate correctly for Indian cafe categories', () => {
  assert.equal(getInventoryStatus(0, 5), 'out_of_stock');
  assert.equal(getInventoryStatus(5, 5), 'low_stock');
  assert.equal(getInventoryStatus(6, 5), 'in_stock');
  assert.equal(buildDailyRevenueSeries(sampleOrders, 7, sampleNow).length, 7);
  assert.equal(buildCategoryBreakdown(sampleOrders)[0].category, 'Chai & Coffee');
  assert.equal(canTransitionOrderStatus('pending', 'preparing'), true);
  assert.equal(canTransitionOrderStatus('completed', 'pending'), false);
  assert.equal(
    buildTableQrUrl('https://cafe.in/', 't-04'),
    'https://cafe.in/?view=menu&table=T-04'
  );
  assert.equal(
    buildTableQrUrl('https://cafe.in/', 't-04', 'owner-abc-123'),
    'https://cafe.in/?view=menu&table=T-04&cafe=owner-abc-123'
  );
  assert.equal(
    validateMenuItemInput({
      name: 'Filter Coffee',
      category: 'Chai & Coffee',
      price: 90,
      description: 'South Indian brass davara',
      prepTimeMins: 3,
    }).valid,
    true
  );
  assert.equal(
    validateMenuItemInput({
      name: 'Filter Coffee',
      category: 'Chai & Coffee',
      price: 90,
      description: 'Photo upload test',
      prepTimeMins: 3,
      imageUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/',
    }).valid,
    true
  );
  assert.equal(
    validateMenuItemInput({
      name: 'Filter Coffee',
      category: 'Chai & Coffee',
      price: 90,
      description: 'Relative asset test',
      prepTimeMins: 3,
      imageUrl: '/src/assets/images/menu_indian_masala_chai_1797666999861.jpg',
    }).valid,
    true
  );
  assert.equal(
    validateMenuItemInput({
      name: 'Filter Coffee',
      category: 'Chai & Coffee',
      price: 90,
      description: 'HTTPS image test',
      prepTimeMins: 3,
      imageUrl: 'https://example.com/chai.jpg',
    }).valid,
    true
  );
  assert.equal(
    validateMenuItemInput({
      name: 'Filter Coffee',
      category: 'Chai & Coffee',
      price: 90,
      description: 'Invalid scheme test',
      prepTimeMins: 3,
      imageUrl: 'javascript:alert(1)',
    }).valid,
    false
  );
  assert.equal(
    validateMenuItemInput({
      name: 'Filter Coffee',
      category: 'Chai & Coffee',
      price: 90,
      description: 'SVG data URL rejected',
      prepTimeMins: 3,
      imageUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
    }).valid,
    false
  );
  assert.equal(
    validateMenuItemInput({
      name: 'Filter Coffee',
      category: 'Chai & Coffee',
      price: 90,
      description: 'Oversized image rejected',
      prepTimeMins: 3,
      imageUrl: `data:image/jpeg;base64,${'A'.repeat(250001)}`,
    }).valid,
    false
  );
  assert.equal(
    validateTableInput(
      { code: 'T-05', name: 'Verandah Table', zone: 'Terrace / Lawn', capacity: 4, status: 'available' },
      ['T-01']
    ).valid,
    true
  );
  assert.equal(
    validateInventoryItemInput({
      sku: 'CUP-KULHAD-01',
      name: 'Clay Kulhads',
      category: 'Packaging & Cups',
      currentStock: 200,
      reorderLevel: 50,
      unit: 'pcs',
      unitCost: 4.5,
      supplier: 'Jaipur Potteries',
    }).valid,
    true
  );
  assert.equal(
    validateStaffMemberInput({
      name: 'Aarav Sharma',
      email: 'aarav@cafe.in',
      role: 'Chef',
      shift: 'Morning',
      status: 'active',
      hourlyRate: 250,
      hireDate: '2026-01-15',
    }).valid,
    true
  );
  const menuItems: MenuItem[] = [
    {
      id: 'm1',
      name: 'Masala Chai',
      category: 'Chai & Coffee',
      price: 80,
      description: 'Freshly brewed',
      available: true,
      isVeg: true,
      prepTimeMins: 3,
      inventoryItemId: 'inv2',
      inventoryUsagePerOrder: 0.8,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ];
  const updated = deductInventoryForOrder(sampleInventory, menuItems, [
    { menuItemId: 'm1', name: 'Masala Chai', category: 'Chai & Coffee', price: 80, quantity: 4 },
  ]);
  assert.equal(updated.find((i) => i.id === 'inv2')?.currentStock, 0);
  assert.ok(buildInventoryCsv([sampleInventory[0]]).includes('Unit Cost (INR)'));
  assert.equal(computeInventoryValue(sampleInventory), 4336);
});

test('inventory quick helpers and waiter call validation work cleanly', () => {
  assert.equal(generateSkuFromName('Assam Chai Patti', []), 'ASS-CHA-01');
  assert.equal(generateSkuFromName('Assam Chai Patti', ['ASS-CHA-01']), 'ASS-CHA-02');
  const reorderText = buildSupplierReorderList(sampleInventory, 'Chai Baithak');
  assert.ok(reorderText.includes('Chai Baithak'));
  assert.ok(reorderText.includes('Full Cream Milk'));
  assert.ok(reorderText.includes('Green Cardamom'));
  assert.ok(!reorderText.includes('Assam CTC Tea Leaves'));

  assert.equal(validateWaiterCallInput({ tableCode: 'T-01', reason: 'Water', note: 'Warm water' }).valid, true);
  assert.equal(validateWaiterCallInput({ tableCode: '', reason: 'Water' }).valid, false);
  assert.equal(formatRelativeTime('2026-12-18T13:59:40.000Z', sampleNow), 'Just now');
  assert.equal(formatRelativeTime('2026-12-18T13:55:00.000Z', sampleNow), '5m ago');
});

test('smart stock suggestion and gram/ml per-serving deduction work accurately', () => {
  const suggestion = suggestStockForMenuItem('Masala Chai', 'Chai & Coffee');
  assert.ok(suggestion.name.includes('Chai Patti'));
  assert.equal(suggestion.unit, 'kg');
  assert.equal(suggestion.usagePerOrder, 0.01);
  assert.equal(getServingUnit('kg').unit, 'g');
  assert.equal(toServingAmount(0.01, 'kg'), 10);
  assert.equal(fromServingAmount(10, 'kg'), 0.01);
  assert.equal(fromServingAmount(5, 'kg'), 0.005);
  assert.equal(formatServingAmount(0.018, 'kg'), '18 g');
  assert.equal(formatServingAmount(0.2, 'L'), '200 ml');
  assert.equal(formatStockEquivalent(0.97, 'kg'), '970 g');
  assert.equal(formatStockEquivalent(1.5, 'L'), '1,500 ml');
  assert.equal(formatStockEquivalent(12, 'pcs'), null);

  const chaiInventory: InventoryItem[] = [
    {
      id: 'inv-chai',
      sku: 'MAS-CHA-01',
      name: 'Masala Chai (Chai Patti)',
      category: 'Tea & Coffee Beans',
      currentStock: 1,
      reorderLevel: 0.5,
      unit: 'kg',
      unitCost: 0,
      supplier: '',
      createdAt: '2026-12-18T00:00:00.000Z',
      updatedAt: '2026-12-18T00:00:00.000Z',
    },
  ];
  const chaiMenu: MenuItem[] = [
    {
      id: 'm-chai',
      name: 'Masala Chai',
      category: 'Chai & Coffee',
      price: 40,
      description: '',
      available: true,
      isVeg: true,
      prepTimeMins: 5,
      inventoryItemId: 'inv-chai',
      inventoryUsagePerOrder: 0.01,
      createdAt: '2026-12-18T00:00:00.000Z',
      updatedAt: '2026-12-18T00:00:00.000Z',
    },
  ];
  const result = computeOrderStockDeductions(chaiInventory, chaiMenu, [
    { menuItemId: 'm-chai', name: 'Masala Chai', category: 'Chai & Coffee', price: 40, quantity: 3 },
  ]);
  assert.equal(result.updatedInventory[0].currentStock, 0.97);
  assert.equal(result.deductions.length, 1);
  assert.equal(result.deductions[0].deductedQty, 0.03);
  assert.equal(formatServingAmount(result.deductions[0].deductedQty, 'kg'), '30 g');

  // Verify 5g single serving precision (0.005 kg) does not round to 0.01 kg
  const fiveGramMenu: MenuItem[] = [{ ...chaiMenu[0], inventoryUsagePerOrder: 0.005 }];
  const fiveGramRes = computeOrderStockDeductions(chaiInventory, fiveGramMenu, [
    { menuItemId: 'm-chai', name: 'Masala Chai', category: 'Chai & Coffee', price: 40, quantity: 1 },
  ]);
  assert.equal(fiveGramRes.updatedInventory[0].currentStock, 0.995);
  assert.equal(formatServingAmount(fiveGramRes.deductions[0].deductedQty, 'kg'), '5 g');

  // Verify foreign / global dish suggestions
  const pasta = suggestStockForMenuItem('Creamy Alfredo Pasta', 'Italian (Pasta & Pizza)');
  assert.equal(pasta.unit, 'kg');
  assert.equal(formatServingAmount(pasta.usagePerOrder, pasta.unit), '120 g');
  const pizza = suggestStockForMenuItem('Margherita Pizza', 'Italian (Pasta & Pizza)');
  assert.equal(formatServingAmount(pizza.usagePerOrder, pizza.unit), '180 g');
  const noodles = suggestStockForMenuItem('Veg Hakka Noodles', 'Chinese & Pan-Asian');
  assert.equal(formatServingAmount(noodles.usagePerOrder, noodles.unit), '120 g');
  const momos = suggestStockForMenuItem('Steamed Veg Momos', 'Chinese & Pan-Asian');
  assert.equal(momos.unit, 'pcs');
  assert.equal(momos.usagePerOrder, 6);
});
