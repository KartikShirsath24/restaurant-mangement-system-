import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { Plus } from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase/config';
import { DEFAULT_BRANDING } from './types/cafe';
import type {
  ActiveSession,
  AppView,
  CafeProfile,
  CafeTable,
  InventoryItem,
  MenuItem,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  PublicBranding,
  StaffMember,
  TableStatus,
  WaiterCall,
  WaiterCallReason,
} from './types/cafe';
import {
  calculateCartTotals,
  computeOrderStockDeductions,
  formatServingAmount,
  formatStockEquivalent,
  generateSkuFromName,
  getInventoryStatus,
  makeSafeId,
  validateWaiterCallInput,
} from './utils/cafeLogic';
import type { StockDeductionSummary } from './utils/cafeLogic';
import { CustomerQrMenu } from './components/CustomerQrMenu';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InventoryView } from './components/InventoryView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { LoginView } from './components/LoginView';
import { MenuManagement } from './components/MenuManagement';
import type { AutoStockRequest } from './components/MenuManagement';
import { OwnerProfileView } from './components/OwnerProfileView';
import { SalesDashboard } from './components/SalesDashboard';
import { SidebarLayout } from './components/SidebarLayout';
import { StaffView } from './components/StaffView';
import { TablesQrView } from './components/TablesQrView';

const LEGACY_SESSION_KEY = 'roastledger_local_session';
const LEGACY_GLOBAL_KEYS = [
  'roastledger_local_profile',
  'roastledger_local_menu',
  'roastledger_local_tables',
  'roastledger_local_inventory',
  'roastledger_local_orders',
  'roastledger_local_staff',
  'roastledger_local_waiter_calls',
];
const ORIGINAL_ADMIN_EMAIL = 'kartikshirsath2812@gmail.com';

type LocalBucket = 'profile' | 'menu' | 'tables' | 'inventory' | 'orders' | 'staff' | 'waiterCalls';

function makeLocalOwnerId(email: string): string {
  const clean = email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `local-${clean || 'workspace'}`;
}

function getScopedStorageKey(ownerId: string, bucket: LocalBucket): string {
  return `roastledger_ws_${ownerId}_${bucket}`;
}

function clearLegacyGlobalStorage(): void {
  for (const key of LEGACY_GLOBAL_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
  }
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors silently
  }
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function toPublicBranding(profile: CafeProfile | null): PublicBranding {
  if (!profile) return DEFAULT_BRANDING;
  return {
    cafeName: profile.cafeName,
    tagline: profile.tagline,
    businessType: profile.businessType,
    gstin: profile.gstin,
    fssaiId: profile.fssaiId,
    city: profile.city,
    state: profile.state,
    upiId: profile.upiId,
    gstRate: profile.gstRate,
  };
}

function buildCafeProfileDoc(
  data: Omit<CafeProfile, 'createdAt' | 'updatedAt'>
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    cafeName: data.cafeName,
    businessType: data.businessType,
    ownerName: data.ownerName,
    email: data.email,
    phone: data.phone,
    gstRate: data.gstRate,
    updatedAt: serverTimestamp(),
  };
  if (data.tagline) payload.tagline = data.tagline;
  if (data.gstin) payload.gstin = data.gstin;
  if (data.fssaiId) payload.fssaiId = data.fssaiId;
  if (data.address) payload.address = data.address;
  if (data.city) payload.city = data.city;
  if (data.state) payload.state = data.state;
  if (data.pincode) payload.pincode = data.pincode;
  if (data.upiId) payload.upiId = data.upiId;
  return payload;
}

function buildPublicBrandingDoc(
  data: Omit<CafeProfile, 'createdAt' | 'updatedAt'>
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    cafeName: data.cafeName,
    businessType: data.businessType,
    gstRate: data.gstRate,
    updatedAt: serverTimestamp(),
  };
  if (data.tagline) payload.tagline = data.tagline;
  if (data.gstin) payload.gstin = data.gstin;
  if (data.fssaiId) payload.fssaiId = data.fssaiId;
  if (data.city) payload.city = data.city;
  if (data.state) payload.state = data.state;
  if (data.upiId) payload.upiId = data.upiId;
  return payload;
}

function parseProfileSnapshot(data: Record<string, unknown>): CafeProfile {
  return {
    cafeName: String(data.cafeName ?? ''),
    tagline: data.tagline ? String(data.tagline) : undefined,
    businessType: (data.businessType as CafeProfile['businessType']) || 'Cafe',
    ownerName: String(data.ownerName ?? ''),
    email: String(data.email ?? ''),
    phone: String(data.phone ?? ''),
    gstin: data.gstin ? String(data.gstin) : undefined,
    fssaiId: data.fssaiId ? String(data.fssaiId) : undefined,
    address: data.address ? String(data.address) : undefined,
    city: data.city ? String(data.city) : undefined,
    state: data.state ? String(data.state) : undefined,
    pincode: data.pincode ? String(data.pincode) : undefined,
    upiId: data.upiId ? String(data.upiId) : undefined,
    gstRate: typeof data.gstRate === 'number' ? data.gstRate : 5,
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

function CafeAppContent() {
  const initialParams = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      viewParam: params.get('view'),
      tableParam: (params.get('table') || 'T-01').toUpperCase(),
      cafeParam: (params.get('cafe') || '').trim(),
    };
  }, []);

  const isStandaloneQr = initialParams.viewParam === 'menu';
  const isCloudQr =
    isStandaloneQr &&
    Boolean(initialParams.cafeParam) &&
    !initialParams.cafeParam.startsWith('local-');

  const initialLocalSession = useMemo(() => {
    const saved = readStorage<ActiveSession | null>(LEGACY_SESSION_KEY, null);
    return saved?.mode === 'local' && saved.uid ? saved : null;
  }, []);

  const localQrOwnerId =
    isStandaloneQr && initialParams.cafeParam.startsWith('local-')
      ? initialParams.cafeParam
      : initialLocalSession?.uid || null;

  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [session, setSession] = useState<ActiveSession | null>(() =>
    isStandaloneQr ? null : initialLocalSession
  );

  const [cafeProfile, setCafeProfile] = useState<CafeProfile | null>(() => {
    if (isCloudQr) return null;
    const ownerId = isStandaloneQr ? localQrOwnerId : initialLocalSession?.uid;
    return ownerId ? readStorage<CafeProfile | null>(getScopedStorageKey(ownerId, 'profile'), null) : null;
  });
  const [publicBranding, setPublicBranding] = useState<PublicBranding>(() => {
    if (isCloudQr) return DEFAULT_BRANDING;
    const ownerId = isStandaloneQr ? localQrOwnerId : initialLocalSession?.uid;
    const prof = ownerId
      ? readStorage<CafeProfile | null>(getScopedStorageKey(ownerId, 'profile'), null)
      : null;
    return toPublicBranding(prof);
  });

  const [previewTableCode, setPreviewTableCode] = useState(initialParams.tableParam);
  const [activeView, setActiveView] = useState<AppView>('dashboard');

  // Datasets are strictly scoped per owner — never leak across accounts
  const [menuItems, setMenuItems] = useState<MenuItem[]>(() => {
    if (isCloudQr) return [];
    const ownerId = isStandaloneQr ? localQrOwnerId : initialLocalSession?.uid;
    return ownerId ? readStorage<MenuItem[]>(getScopedStorageKey(ownerId, 'menu'), []) : [];
  });
  const [tables, setTables] = useState<CafeTable[]>(() => {
    if (isCloudQr) return [];
    const ownerId = isStandaloneQr ? localQrOwnerId : initialLocalSession?.uid;
    return ownerId ? readStorage<CafeTable[]>(getScopedStorageKey(ownerId, 'tables'), []) : [];
  });
  const [inventory, setInventory] = useState<InventoryItem[]>(() => {
    if (isCloudQr) return [];
    const ownerId = isStandaloneQr ? localQrOwnerId : initialLocalSession?.uid;
    return ownerId ? readStorage<InventoryItem[]>(getScopedStorageKey(ownerId, 'inventory'), []) : [];
  });
  const [orders, setOrders] = useState<Order[]>(() => {
    if (isCloudQr) return [];
    const ownerId = isStandaloneQr ? localQrOwnerId : initialLocalSession?.uid;
    return ownerId ? readStorage<Order[]>(getScopedStorageKey(ownerId, 'orders'), []) : [];
  });
  const [staff, setStaff] = useState<StaffMember[]>(() => {
    if (isCloudQr) return [];
    const ownerId = isStandaloneQr ? localQrOwnerId : initialLocalSession?.uid;
    return ownerId ? readStorage<StaffMember[]>(getScopedStorageKey(ownerId, 'staff'), []) : [];
  });
  const [waiterCalls, setWaiterCalls] = useState<WaiterCall[]>(() => {
    if (isCloudQr) return [];
    const ownerId = isStandaloneQr ? localQrOwnerId : initialLocalSession?.uid;
    return ownerId ? readStorage<WaiterCall[]>(getScopedStorageKey(ownerId, 'waiterCalls'), []) : [];
  });

  // Modal controls triggered by top bar primary CTA
  const [posModalOpen, setPosModalOpen] = useState(false);
  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [editingMenuItem, setEditingMenuItem] = useState<MenuItem | null>(null);
  const [addTableModalOpen, setAddTableModalOpen] = useState(false);
  const [inventoryModalOpen, setInventoryModalOpen] = useState(false);
  const [staffModalOpen, setStaffModalOpen] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const deductedOrderIdsRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 3000);
  }, []);

  const effectiveBranding = useMemo<PublicBranding>(
    () => (cafeProfile ? toPublicBranding(cafeProfile) : publicBranding),
    [cafeProfile, publicBranding]
  );

  // Listen to Firebase auth state (clear any stale local data immediately on sign-in)
  useEffect(() => {
    if (isStandaloneQr) {
      setAuthReady(true);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        clearLegacyGlobalStorage();
        localStorage.removeItem(LEGACY_SESSION_KEY);
        // Reset in-memory state immediately so previous user data can never flash
        setCafeProfile(null);
        setPublicBranding(DEFAULT_BRANDING);
        setMenuItems([]);
        setTables([]);
        setInventory([]);
        setOrders([]);
        setStaff([]);
        setWaiterCalls([]);
        deductedOrderIdsRef.current.clear();
        setSession({
          mode: 'firebase',
          uid: user.uid,
          displayName: user.displayName || user.email?.split('@')[0] || 'Cafe Owner',
          email: user.email || '',
          role: 'Owner',
          photoURL: user.photoURL || undefined,
        });
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [isStandaloneQr]);

  // Load owner profile from Firestore when signed in via Firebase
  useEffect(() => {
    if (!authReady || session?.mode !== 'firebase' || isStandaloneQr) return;
    let active = true;
    setProfileLoading(true);
    const loadProfile = async () => {
      try {
        const snap = await getDoc(doc(db, 'cafeProfiles', session.uid));
        if (!active) return;
        if (snap.exists()) {
          const parsed = parseProfileSnapshot(snap.data() as Record<string, unknown>);
          setCafeProfile(parsed);
          setPublicBranding(toPublicBranding(parsed));
          // Ensure public branding doc exists at /cafes/{uid} for QR scans
          try {
            await setDoc(doc(db, 'cafes', session.uid), buildPublicBrandingDoc(parsed), {
              merge: true,
            });
          } catch {
            // Non-blocking
          }
        } else {
          setCafeProfile(null);
          setPublicBranding(DEFAULT_BRANDING);
        }
      } catch {
        if (active) {
          setCafeProfile(null);
          setPublicBranding(DEFAULT_BRANDING);
        }
      } finally {
        if (active) setProfileLoading(false);
      }
    };
    void loadProfile();
    return () => {
      active = false;
    };
  }, [authReady, session?.mode, session?.uid, isStandaloneQr]);

  // Persist local workspace state strictly under this owner's scoped storage keys
  useEffect(() => {
    if (session?.mode === 'local' && !isStandaloneQr) {
      writeStorage(getScopedStorageKey(session.uid, 'menu'), menuItems);
    }
  }, [menuItems, session?.mode, session?.uid, isStandaloneQr]);

  useEffect(() => {
    if (session?.mode === 'local' && !isStandaloneQr) {
      writeStorage(getScopedStorageKey(session.uid, 'tables'), tables);
    }
  }, [tables, session?.mode, session?.uid, isStandaloneQr]);

  useEffect(() => {
    if (session?.mode === 'local' && !isStandaloneQr) {
      writeStorage(getScopedStorageKey(session.uid, 'inventory'), inventory);
    }
  }, [inventory, session?.mode, session?.uid, isStandaloneQr]);

  useEffect(() => {
    if (session?.mode === 'local' && !isStandaloneQr) {
      writeStorage(getScopedStorageKey(session.uid, 'orders'), orders);
    }
  }, [orders, session?.mode, session?.uid, isStandaloneQr]);

  useEffect(() => {
    if (session?.mode === 'local' && !isStandaloneQr) {
      writeStorage(getScopedStorageKey(session.uid, 'staff'), staff);
    }
  }, [staff, session?.mode, session?.uid, isStandaloneQr]);

  useEffect(() => {
    if (session?.mode === 'local' && !isStandaloneQr) {
      writeStorage(getScopedStorageKey(session.uid, 'waiterCalls'), waiterCalls);
    }
  }, [waiterCalls, session?.mode, session?.uid, isStandaloneQr]);

  // Cross-tab live sync in local mode (scoped strictly to the active local owner ID)
  useEffect(() => {
    if (session?.mode !== 'local') return;
    const ownerId = session.uid;
    const waiterKey = getScopedStorageKey(ownerId, 'waiterCalls');
    const ordersKey = getScopedStorageKey(ownerId, 'orders');
    const invKey = getScopedStorageKey(ownerId, 'inventory');
    const handleStorage = (event: StorageEvent) => {
      if (event.key === waiterKey && event.newValue) {
        try {
          setWaiterCalls(JSON.parse(event.newValue) as WaiterCall[]);
        } catch {
          // ignore malformed payload
        }
      } else if (event.key === ordersKey && event.newValue) {
        try {
          setOrders(JSON.parse(event.newValue) as Order[]);
        } catch {
          // ignore malformed payload
        }
      } else if (event.key === invKey && event.newValue) {
        try {
          setInventory(JSON.parse(event.newValue) as InventoryItem[]);
        } catch {
          // ignore malformed payload
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [session?.mode, session?.uid]);

  useEffect(() => {
    if (session?.mode === 'local' && cafeProfile) {
      writeStorage(getScopedStorageKey(session.uid, 'profile'), cafeProfile);
      setPublicBranding(toPublicBranding(cafeProfile));
    }
  }, [cafeProfile, session?.mode, session?.uid]);

  // Live multi-tenant Firestore subscriptions strictly scoped to /cafes/{session.uid}/...
  useEffect(() => {
    if (!authReady || session?.mode !== 'firebase' || !cafeProfile || isStandaloneQr) return;
    const ownerId = session.uid;
    const cafeRef = (col: string) => collection(db, 'cafes', ownerId, col);

    // One-time safe migration for original admin account only (never runs for other users)
    if (session.email.toLowerCase() === ORIGINAL_ADMIN_EMAIL) {
      const migrateLegacy = async () => {
        try {
          const existingScopedMenu = await getDocs(query(cafeRef('menuItems'), limit(1)));
          if (!existingScopedMenu.empty) return;
          const legacyNames = ['menuItems', 'tables', 'inventory', 'orders', 'staff', 'waiterCalls'];
          for (const colName of legacyNames) {
            const legacySnap = await getDocs(query(collection(db, colName), limit(100)));
            for (const d of legacySnap.docs) {
              const targetRef = doc(db, 'cafes', ownerId, colName, d.id);
              const existingDoc = await getDoc(targetRef);
              if (!existingDoc.exists()) {
                await setDoc(targetRef, d.data());
              }
            }
          }
        } catch {
          // Ignore if legacy root collections are empty or unavailable
        }
      };
      void migrateLegacy();
    }

    const unsubMenu = onSnapshot(
      query(cafeRef('menuItems'), limit(100)),
      (snapshot) => {
        const docs = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ''),
            category: data.category,
            price: Number(data.price ?? 0),
            description: String(data.description ?? ''),
            imageUrl: data.imageUrl ? String(data.imageUrl) : undefined,
            available: Boolean(data.available),
            isVeg: data.isVeg !== false,
            prepTimeMins: Number(data.prepTimeMins ?? 0),
            dietaryNotes: data.dietaryNotes ? String(data.dietaryNotes) : undefined,
            inventoryItemId: data.inventoryItemId ? String(data.inventoryItemId) : undefined,
            inventoryUsagePerOrder:
              data.inventoryUsagePerOrder !== undefined
                ? Number(data.inventoryUsagePerOrder)
                : undefined,
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          } as MenuItem;
        });
        setMenuItems(docs);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `cafes/${ownerId}/menuItems`)
    );

    const unsubTables = onSnapshot(
      query(cafeRef('tables'), limit(100)),
      (snapshot) => {
        const docs = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            code: String(data.code ?? ''),
            name: String(data.name ?? ''),
            zone: data.zone,
            capacity: Number(data.capacity ?? 2),
            status: data.status,
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          } as CafeTable;
        });
        setTables(docs.sort((a, b) => a.code.localeCompare(b.code)));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `cafes/${ownerId}/tables`)
    );

    const unsubOrders = onSnapshot(
      query(cafeRef('orders'), orderBy('createdAt', 'desc'), limit(100)),
      (snapshot) => {
        const docs = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            orderNumber: String(data.orderNumber ?? ''),
            tableCode: String(data.tableCode ?? ''),
            customerName: data.customerName ? String(data.customerName) : undefined,
            source: data.source,
            status: data.status,
            paymentStatus: data.paymentStatus === 'paid' ? 'paid' : 'unpaid',
            paymentMethod: data.paymentMethod ? (data.paymentMethod as PaymentMethod) : undefined,
            items: Array.isArray(data.items) ? (data.items as OrderItem[]) : [],
            subtotal: Number(data.subtotal ?? 0),
            tax: Number(data.tax ?? 0),
            total: Number(data.total ?? 0),
            notes: data.notes ? String(data.notes) : undefined,
            createdBy: data.createdBy ? String(data.createdBy) : undefined,
            inventoryDeducted: Boolean(data.inventoryDeducted),
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          } as Order;
        });
        setOrders(docs);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `cafes/${ownerId}/orders`)
    );

    const unsubInventory = onSnapshot(
      query(cafeRef('inventory'), limit(100)),
      (snapshot) => {
        setInventory(
          snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              sku: String(data.sku ?? ''),
              name: String(data.name ?? ''),
              category: data.category,
              currentStock: Number(data.currentStock ?? 0),
              reorderLevel: Number(data.reorderLevel ?? 0),
              unit: String(data.unit ?? 'pcs'),
              unitCost: Number(data.unitCost ?? 0),
              supplier: String(data.supplier ?? ''),
              updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
              createdAt: timestampToIso(data.createdAt),
              updatedAt: timestampToIso(data.updatedAt),
            } as InventoryItem;
          })
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `cafes/${ownerId}/inventory`)
    );

    const unsubStaff = onSnapshot(
      query(cafeRef('staff'), limit(100)),
      (snapshot) => {
        setStaff(
          snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: String(data.name ?? ''),
              email: String(data.email ?? ''),
              phone: data.phone ? String(data.phone) : undefined,
              role: data.role,
              shift: data.shift,
              status: data.status,
              hourlyRate: Number(data.hourlyRate ?? 0),
              hireDate: String(data.hireDate ?? ''),
              createdAt: timestampToIso(data.createdAt),
              updatedAt: timestampToIso(data.updatedAt),
            } as StaffMember;
          })
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `cafes/${ownerId}/staff`)
    );

    const unsubWaiterCalls = onSnapshot(
      query(cafeRef('waiterCalls'), orderBy('createdAt', 'desc'), limit(50)),
      (snapshot) => {
        const docs = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            tableCode: String(data.tableCode ?? ''),
            reason: (data.reason as WaiterCallReason) || 'Help with Order',
            note: data.note ? String(data.note) : undefined,
            status: data.status === 'attended' ? 'attended' : 'pending',
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          } as WaiterCall;
        });
        setWaiterCalls(docs);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `cafes/${ownerId}/waiterCalls`)
    );

    return () => {
      unsubMenu();
      unsubTables();
      unsubOrders();
      unsubInventory();
      unsubStaff();
      unsubWaiterCalls();
    };
  }, [authReady, session?.mode, session?.uid, session?.email, cafeProfile, isStandaloneQr]);

  // Public standalone QR menu read strictly scoped to ?cafe={ownerId}
  useEffect(() => {
    if (!isCloudQr) return;
    const targetCafeId = initialParams.cafeParam;
    let active = true;
    const loadPublic = async () => {
      try {
        const [brandSnap, menuSnap, tableSnap] = await Promise.all([
          getDoc(doc(db, 'cafes', targetCafeId)),
          getDocs(query(collection(db, 'cafes', targetCafeId, 'menuItems'), limit(100))),
          getDocs(query(collection(db, 'cafes', targetCafeId, 'tables'), limit(100))),
        ]);
        if (!active) return;
        if (brandSnap.exists()) {
          const b = brandSnap.data();
          setPublicBranding({
            cafeName: String(b.cafeName ?? DEFAULT_BRANDING.cafeName),
            tagline: b.tagline ? String(b.tagline) : undefined,
            businessType: (b.businessType as PublicBranding['businessType']) || 'Cafe',
            gstin: b.gstin ? String(b.gstin) : undefined,
            fssaiId: b.fssaiId ? String(b.fssaiId) : undefined,
            city: b.city ? String(b.city) : undefined,
            state: b.state ? String(b.state) : undefined,
            upiId: b.upiId ? String(b.upiId) : undefined,
            gstRate: typeof b.gstRate === 'number' ? b.gstRate : 5,
          });
        }
        setMenuItems(
          menuSnap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: String(data.name ?? ''),
              category: data.category,
              price: Number(data.price ?? 0),
              description: String(data.description ?? ''),
              imageUrl: data.imageUrl ? String(data.imageUrl) : undefined,
              available: Boolean(data.available),
              isVeg: data.isVeg !== false,
              prepTimeMins: Number(data.prepTimeMins ?? 0),
              dietaryNotes: data.dietaryNotes ? String(data.dietaryNotes) : undefined,
              createdAt: timestampToIso(data.createdAt),
              updatedAt: timestampToIso(data.updatedAt),
            } as MenuItem;
          })
        );
        setTables(
          tableSnap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              code: String(data.code ?? ''),
              name: String(data.name ?? ''),
              zone: data.zone,
              capacity: Number(data.capacity ?? 2),
              status: data.status,
              createdAt: timestampToIso(data.createdAt),
              updatedAt: timestampToIso(data.updatedAt),
            } as CafeTable;
          })
        );
      } catch {
        if (active) setPublicBranding(DEFAULT_BRANDING);
      }
    };
    void loadPublic();
    return () => {
      active = false;
    };
  }, [isCloudQr, initialParams.cafeParam]);

  // Auth & Profile Handlers
  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message.replace(/^Firebase:\s*/, '')
          : 'Google sign-in could not be completed.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRegisterLocal = (profileData: Omit<CafeProfile, 'createdAt' | 'updatedAt'>) => {
    clearLegacyGlobalStorage();
    const ownerId = makeLocalOwnerId(profileData.email);
    const nowIso = new Date().toISOString();
    const profile: CafeProfile = {
      ...profileData,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const localSession: ActiveSession = {
      mode: 'local',
      uid: ownerId,
      displayName: profile.ownerName,
      email: profile.email,
      role: 'Owner',
    };
    setCafeProfile(profile);
    setPublicBranding(toPublicBranding(profile));
    setSession(localSession);
    writeStorage(getScopedStorageKey(ownerId, 'profile'), profile);
    writeStorage(LEGACY_SESSION_KEY, localSession);
    setMenuItems(readStorage<MenuItem[]>(getScopedStorageKey(ownerId, 'menu'), []));
    setTables(readStorage<CafeTable[]>(getScopedStorageKey(ownerId, 'tables'), []));
    setInventory(readStorage<InventoryItem[]>(getScopedStorageKey(ownerId, 'inventory'), []));
    setOrders(readStorage<Order[]>(getScopedStorageKey(ownerId, 'orders'), []));
    setStaff(readStorage<StaffMember[]>(getScopedStorageKey(ownerId, 'staff'), []));
    setWaiterCalls(readStorage<WaiterCall[]>(getScopedStorageKey(ownerId, 'waiterCalls'), []));
    deductedOrderIdsRef.current.clear();
    showToast(`Welcome to ${profile.cafeName}.`);
  };

  const handleSaveProfile = async (data: Omit<CafeProfile, 'createdAt' | 'updatedAt'>) => {
    const nowIso = new Date().toISOString();
    if (session?.mode === 'firebase') {
      try {
        const ref = doc(db, 'cafeProfiles', session.uid);
        const existing = await getDoc(ref);
        const payload = buildCafeProfileDoc(data);
        if (existing.exists()) {
          await updateDoc(ref, payload);
        } else {
          await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
        }
        // Sync this owner's non-PII public branding to /cafes/{uid} for QR menu scans
        await setDoc(doc(db, 'cafes', session.uid), buildPublicBrandingDoc(data));
        const saved: CafeProfile = {
          ...data,
          createdAt: cafeProfile?.createdAt || nowIso,
          updatedAt: nowIso,
        };
        setCafeProfile(saved);
        setPublicBranding(toPublicBranding(saved));
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `cafeProfiles/${session.uid}`);
      }
    } else if (session?.mode === 'local') {
      const saved: CafeProfile = {
        ...data,
        createdAt: cafeProfile?.createdAt || nowIso,
        updatedAt: nowIso,
      };
      setCafeProfile(saved);
      setPublicBranding(toPublicBranding(saved));
      writeStorage(getScopedStorageKey(session.uid, 'profile'), saved);
    }
    showToast('Cafe profile saved.');
  };

  const handleSignOut = async () => {
    if (session?.mode === 'firebase') {
      await signOut(auth);
    }
    localStorage.removeItem(LEGACY_SESSION_KEY);
    clearLegacyGlobalStorage();
    setSession(null);
    setCafeProfile(null);
    setPublicBranding(DEFAULT_BRANDING);
    setMenuItems([]);
    setTables([]);
    setInventory([]);
    setOrders([]);
    setStaff([]);
    setWaiterCalls([]);
    deductedOrderIdsRef.current.clear();
    setActiveView('dashboard');
  };

  const cafeDoc = (ownerId: string, col: string, docId: string) =>
    doc(db, 'cafes', ownerId, col, docId);
  const activeLocalId = session?.mode === 'local' ? session.uid : localQrOwnerId;

  // Menu CRUD
  const handleSaveMenuItem = async (
    data: Omit<MenuItem, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
    autoCreateStock?: AutoStockRequest
  ) => {
    const id = existingId || makeSafeId('menu');
    const nowIso = new Date().toISOString();
    let resolvedData = { ...data };
    let createdStockItem: InventoryItem | null = null;

    if (!existingId && autoCreateStock) {
      const invId = makeSafeId('inv');
      const sku = generateSkuFromName(
        autoCreateStock.name,
        inventory.map((i) => i.sku)
      );
      createdStockItem = {
        id: invId,
        sku,
        name: autoCreateStock.name.trim(),
        category: autoCreateStock.category,
        currentStock: 0,
        reorderLevel: Math.max(0, autoCreateStock.reorderLevel),
        unit: autoCreateStock.unit.trim() || 'pcs',
        unitCost: 0,
        supplier: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      resolvedData = {
        ...resolvedData,
        inventoryItemId: invId,
        inventoryUsagePerOrder: Math.max(0.001, autoCreateStock.usagePerOrder),
      };
    }

    if (session?.mode === 'firebase') {
      if (createdStockItem) {
        try {
          await setDoc(cafeDoc(session.uid, 'inventory', createdStockItem.id), {
            sku: createdStockItem.sku,
            name: createdStockItem.name,
            category: createdStockItem.category,
            currentStock: 0,
            reorderLevel: createdStockItem.reorderLevel,
            unit: createdStockItem.unit,
            unitCost: 0,
            supplier: '',
            updatedBy: session.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setInventory((prev) => [createdStockItem!, ...prev]);
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.CREATE,
            `cafes/${session.uid}/inventory/${createdStockItem.id}`
          );
        }
      }

      try {
        const payload: Record<string, unknown> = {
          name: resolvedData.name,
          category: resolvedData.category,
          price: resolvedData.price,
          description: resolvedData.description,
          available: resolvedData.available,
          isVeg: resolvedData.isVeg !== false,
          prepTimeMins: resolvedData.prepTimeMins,
          updatedAt: serverTimestamp(),
        };
        if (resolvedData.imageUrl) payload.imageUrl = resolvedData.imageUrl;
        if (resolvedData.dietaryNotes) payload.dietaryNotes = resolvedData.dietaryNotes;
        if (resolvedData.inventoryItemId) payload.inventoryItemId = resolvedData.inventoryItemId;
        if (resolvedData.inventoryUsagePerOrder !== undefined) {
          payload.inventoryUsagePerOrder = resolvedData.inventoryUsagePerOrder;
        }
        if (existingId) {
          await updateDoc(cafeDoc(session.uid, 'menuItems', id), payload);
        } else {
          await setDoc(cafeDoc(session.uid, 'menuItems', id), {
            ...payload,
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(
          err,
          existingId ? OperationType.UPDATE : OperationType.CREATE,
          `cafes/${session.uid}/menuItems/${id}`
        );
      }
    } else {
      if (createdStockItem) {
        const nextInventory = [createdStockItem, ...inventory];
        setInventory(nextInventory);
        if (activeLocalId) {
          writeStorage(getScopedStorageKey(activeLocalId, 'inventory'), nextInventory);
        }
      }
      setMenuItems((prev) =>
        existingId
          ? prev.map((item) =>
              item.id === existingId ? { ...item, ...resolvedData, updatedAt: nowIso } : item
            )
          : [{ ...resolvedData, id, createdAt: nowIso, updatedAt: nowIso }, ...prev]
      );
    }

    if (createdStockItem) {
      showToast(
        `Added "${resolvedData.name}" & linked "${createdStockItem.name}" at 0 ${createdStockItem.unit}.`
      );
    } else {
      showToast(
        existingId ? `Updated "${resolvedData.name}".` : `Added "${resolvedData.name}" to menu.`
      );
    }
  };

  const handleToggleMenuAvailability = async (item: MenuItem) => {
    const nextAvailable = !item.available;
    if (session?.mode === 'firebase') {
      try {
        await updateDoc(cafeDoc(session.uid, 'menuItems', item.id), {
          available: nextAvailable,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `cafes/${session.uid}/menuItems/${item.id}`
        );
      }
    } else {
      const nowIso = new Date().toISOString();
      setMenuItems((prev) =>
        prev.map((m) =>
          m.id === item.id ? { ...m, available: nextAvailable, updatedAt: nowIso } : m
        )
      );
    }
    showToast(
      nextAvailable ? `"${item.name}" is now available.` : `"${item.name}" marked sold out.`
    );
  };

  const handleDeleteMenuItem = async (itemId: string) => {
    if (session?.mode === 'firebase') {
      try {
        await deleteDoc(cafeDoc(session.uid, 'menuItems', itemId));
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.DELETE,
          `cafes/${session.uid}/menuItems/${itemId}`
        );
      }
    } else {
      setMenuItems((prev) => prev.filter((item) => item.id !== itemId));
    }
    showToast('Menu item removed.');
  };

  // Tables CRUD
  const handleSaveTable = async (
    data: Omit<CafeTable, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    const id = existingId || makeSafeId('tbl');
    const nowIso = new Date().toISOString();
    if (session?.mode === 'firebase') {
      try {
        if (existingId) {
          await updateDoc(cafeDoc(session.uid, 'tables', id), {
            ...data,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(cafeDoc(session.uid, 'tables', id), {
            ...data,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(
          err,
          existingId ? OperationType.UPDATE : OperationType.CREATE,
          `cafes/${session.uid}/tables/${id}`
        );
      }
    } else {
      setTables((prev) =>
        [...prev, { ...data, id, createdAt: nowIso, updatedAt: nowIso }].sort((a, b) =>
          a.code.localeCompare(b.code)
        )
      );
    }
    showToast(`Table ${data.code} QR card created.`);
  };

  const handleUpdateTableStatus = async (table: CafeTable, status: TableStatus) => {
    if (session?.mode === 'firebase') {
      try {
        await updateDoc(cafeDoc(session.uid, 'tables', table.id), {
          status,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `cafes/${session.uid}/tables/${table.id}`
        );
      }
    } else {
      const nowIso = new Date().toISOString();
      setTables((prev) =>
        prev.map((t) => (t.id === table.id ? { ...t, status, updatedAt: nowIso } : t))
      );
    }
  };

  const setTableStatusByCode = async (tableCode: string, status: TableStatus) => {
    const target = tables.find((t) => t.code.toUpperCase() === tableCode.toUpperCase());
    if (!target) return;
    if (session?.mode === 'firebase') {
      try {
        await updateDoc(cafeDoc(session.uid, 'tables', target.id), {
          status,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking
      }
    } else {
      const nowIso = new Date().toISOString();
      const updated = tables.map((t) =>
        t.id === target.id ? { ...t, status, updatedAt: nowIso } : t
      );
      setTables(updated);
      if (activeLocalId) {
        writeStorage(getScopedStorageKey(activeLocalId, 'tables'), updated);
      }
    }
  };

  const handleDeleteTable = async (tableId: string) => {
    if (session?.mode === 'firebase') {
      try {
        await deleteDoc(cafeDoc(session.uid, 'tables', tableId));
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.DELETE,
          `cafes/${session.uid}/tables/${tableId}`
        );
      }
    } else {
      setTables((prev) => prev.filter((t) => t.id !== tableId));
    }
    showToast('Table removed.');
  };

  const applyOrderStockDeductions = async (
    orderItems: OrderItem[],
    useFreshLocalStorage = false
  ): Promise<StockDeductionSummary[]> => {
    const sourceInventory =
      useFreshLocalStorage && activeLocalId
        ? readStorage<InventoryItem[]>(getScopedStorageKey(activeLocalId, 'inventory'), inventory)
        : inventory;
    const sourceMenu =
      useFreshLocalStorage && activeLocalId
        ? readStorage<MenuItem[]>(getScopedStorageKey(activeLocalId, 'menu'), menuItems)
        : menuItems;

    const { updatedInventory, deductions } = computeOrderStockDeductions(
      sourceInventory,
      sourceMenu,
      orderItems
    );
    if (deductions.length === 0) return [];

    if (session?.mode === 'firebase') {
      for (const d of deductions) {
        try {
          await updateDoc(cafeDoc(session.uid, 'inventory', d.inventoryItemId), {
            currentStock: d.newStock,
            updatedBy: session.uid,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.UPDATE,
            `cafes/${session.uid}/inventory/${d.inventoryItemId}`
          );
        }
      }
      setInventory(updatedInventory);
    } else {
      setInventory(updatedInventory);
      if (activeLocalId) {
        writeStorage(getScopedStorageKey(activeLocalId, 'inventory'), updatedInventory);
      }
    }

    return deductions;
  };

  const formatDeductionSummary = (deductions: StockDeductionSummary[]): string => {
    if (deductions.length === 0) return '';
    if (deductions.length === 1) {
      const d = deductions[0];
      const usedLabel = formatServingAmount(d.deductedQty, d.unit);
      const equivLeft = formatStockEquivalent(d.newStock, d.unit);
      const leftLabel =
        equivLeft && d.newStock > 0 && d.newStock < 1
          ? equivLeft
          : `${d.newStock} ${d.unit}`;
      return ` • Stock: ${d.name} -${usedLabel} (${leftLabel} left)`;
    }
    return ` • Deducted ${deductions.length} stock items`;
  };

  // Orders Creation, Payment & Status Updates
  const handleCreateOrder = async (
    payload: { tableCode: string; customerName: string; items: OrderItem[]; notes: string },
    source: 'qr_menu' | 'pos'
  ): Promise<{ id: string; orderNumber: string }> => {
    const id = makeSafeId('ord');
    const orderNumber = `ORD-${String(Math.floor(2100 + Math.random() * 7800))}`;
    const totals = calculateCartTotals(payload.items, effectiveBranding.gstRate);
    const nowIso = new Date().toISOString();
    let deductions: StockDeductionSummary[] = [];

    if (session?.mode === 'firebase') {
      const docPayload: Record<string, unknown> = {
        orderNumber,
        tableCode: payload.tableCode,
        source,
        status: 'pending',
        paymentStatus: 'unpaid',
        items: payload.items,
        subtotal: totals.subtotal,
        tax: totals.tax,
        total: totals.total,
        inventoryDeducted: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (payload.customerName) docPayload.customerName = payload.customerName;
      if (payload.notes) docPayload.notes = payload.notes;
      if (source === 'pos') {
        docPayload.createdBy = session.uid;
      }
      try {
        await setDoc(cafeDoc(session.uid, 'orders', id), docPayload);
        await setTableStatusByCode(payload.tableCode, 'occupied');
        deductions = await applyOrderStockDeductions(payload.items);
        deductedOrderIdsRef.current.add(id);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `cafes/${session.uid}/orders/${id}`);
      }
    } else if (isCloudQr) {
      const targetCafeId = initialParams.cafeParam;
      const docPayload: Record<string, unknown> = {
        orderNumber,
        tableCode: payload.tableCode,
        source: 'qr_menu',
        status: 'pending',
        paymentStatus: 'unpaid',
        items: payload.items,
        subtotal: totals.subtotal,
        tax: totals.tax,
        total: totals.total,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (payload.customerName) docPayload.customerName = payload.customerName;
      if (payload.notes) docPayload.notes = payload.notes;
      try {
        await setDoc(cafeDoc(targetCafeId, 'orders', id), docPayload);
      } catch {
        throw new Error(
          'Could not send your order to the restaurant right now. Please check your internet connection or ask a waiter.'
        );
      }
    } else {
      if (!activeLocalId) {
        throw new Error(
          'This QR code is not linked to a cafe. Please ask staff for an updated table QR code.'
        );
      }
      const newOrder: Order = {
        id,
        orderNumber,
        tableCode: payload.tableCode,
        customerName: payload.customerName || undefined,
        source,
        status: 'pending',
        paymentStatus: 'unpaid',
        items: payload.items,
        subtotal: totals.subtotal,
        tax: totals.tax,
        total: totals.total,
        notes: payload.notes || undefined,
        inventoryDeducted: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const ordersKey = getScopedStorageKey(activeLocalId, 'orders');
      const baseOrders = isStandaloneQr ? readStorage<Order[]>(ordersKey, []) : orders;
      const nextOrders = [newOrder, ...baseOrders];
      setOrders(nextOrders);
      writeStorage(ordersKey, nextOrders);
      deductions = await applyOrderStockDeductions(payload.items, isStandaloneQr);
      deductedOrderIdsRef.current.add(id);
      await setTableStatusByCode(payload.tableCode, 'occupied');
    }

    if (!isStandaloneQr) {
      showToast(
        `Order ${orderNumber} placed for ${payload.tableCode}${formatDeductionSummary(deductions)}.`
      );
    }
    return { id, orderNumber };
  };

  const handleMarkPaid = async (orderId: string, method: PaymentMethod) => {
    const order = orders.find((o) => o.id === orderId);
    if (session?.mode === 'firebase') {
      try {
        await updateDoc(cafeDoc(session.uid, 'orders', orderId), {
          paymentStatus: 'paid',
          paymentMethod: method,
          status: 'completed',
          updatedAt: serverTimestamp(),
        });
        if (order) {
          await setTableStatusByCode(order.tableCode, 'available');
        }
      } catch {
        // Non-blocking for guests or restricted accounts
      }
      return;
    }

    if (isCloudQr) return;

    if (order && activeLocalId) {
      const nowIso = new Date().toISOString();
      const nextOrders = orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              paymentStatus: 'paid' as const,
              paymentMethod: method,
              status: 'completed' as OrderStatus,
              updatedAt: nowIso,
            }
          : o
      );
      setOrders(nextOrders);
      writeStorage(getScopedStorageKey(activeLocalId, 'orders'), nextOrders);
      await setTableStatusByCode(order.tableCode, 'available');
    }
  };

  const handleAdvanceOrderStatus = async (orderId: string, nextStatus: OrderStatus) => {
    const order = orders.find((o) => o.id === orderId);
    let deductions: StockDeductionSummary[] = [];
    if (session?.mode === 'firebase') {
      try {
        const shouldDeduct = Boolean(
          order &&
            order.source === 'qr_menu' &&
            !order.inventoryDeducted &&
            (nextStatus === 'preparing' || nextStatus === 'completed') &&
            !deductedOrderIdsRef.current.has(orderId)
        );
        const updatePayload: Record<string, unknown> = {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        };
        if (nextStatus === 'completed') {
          updatePayload.paymentStatus = 'paid';
        }
        if (shouldDeduct) {
          updatePayload.inventoryDeducted = true;
        }
        await updateDoc(cafeDoc(session.uid, 'orders', orderId), updatePayload);
        // Unauthenticated guest QR orders can't write /inventory, so deduct when staff starts/completes them
        if (shouldDeduct && order) {
          deductions = await applyOrderStockDeductions(order.items);
          deductedOrderIdsRef.current.add(orderId);
        }
        if (nextStatus === 'completed' && order) {
          await setTableStatusByCode(order.tableCode, 'available');
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `cafes/${session.uid}/orders/${orderId}`);
      }
    } else {
      const nowIso = new Date().toISOString();
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: nextStatus,
                paymentStatus: nextStatus === 'completed' ? 'paid' : o.paymentStatus,
                updatedAt: nowIso,
              }
            : o
        )
      );
      if (nextStatus === 'completed' && order) {
        await setTableStatusByCode(order.tableCode, 'available');
      }
    }
    showToast(
      nextStatus === 'completed'
        ? `Order paid and table freed for next guest${formatDeductionSummary(deductions)}.`
        : `Order updated to ${nextStatus}${formatDeductionSummary(deductions)}.`
    );
  };

  // Inventory CRUD
  const handleSaveInventoryItem = async (
    data: Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    const id = existingId || makeSafeId('inv');
    const nowIso = new Date().toISOString();
    if (session?.mode === 'firebase') {
      try {
        const payload = {
          ...data,
          updatedBy: session.uid,
          updatedAt: serverTimestamp(),
        };
        if (existingId) {
          await updateDoc(cafeDoc(session.uid, 'inventory', id), payload);
        } else {
          await setDoc(cafeDoc(session.uid, 'inventory', id), {
            ...payload,
            createdAt: serverTimestamp(),
          });
        }
        setInventory((prev) =>
          existingId
            ? prev.map((inv) => (inv.id === id ? { ...inv, ...data, updatedAt: nowIso } : inv))
            : [{ ...data, id, createdAt: nowIso, updatedAt: nowIso }, ...prev]
        );
      } catch (err) {
        handleFirestoreError(
          err,
          existingId ? OperationType.UPDATE : OperationType.CREATE,
          `cafes/${session.uid}/inventory/${id}`
        );
      }
    } else {
      setInventory((prev) =>
        existingId
          ? prev.map((inv) => (inv.id === existingId ? { ...inv, ...data, updatedAt: nowIso } : inv))
          : [{ ...data, id, createdAt: nowIso, updatedAt: nowIso }, ...prev]
      );
    }
    showToast(existingId ? `Updated ${data.sku}.` : `Added ${data.sku} to inventory.`);
  };

  const handleAdjustStock = async (item: InventoryItem, newStock: number) => {
    const nowIso = new Date().toISOString();
    if (session?.mode === 'firebase') {
      try {
        await updateDoc(cafeDoc(session.uid, 'inventory', item.id), {
          currentStock: newStock,
          updatedBy: session.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `cafes/${session.uid}/inventory/${item.id}`
        );
      }
    }
    setInventory((prev) =>
      prev.map((inv) =>
        inv.id === item.id ? { ...inv, currentStock: newStock, updatedAt: nowIso } : inv
      )
    );
    showToast(`${item.name}: stock updated to ${newStock} ${item.unit}.`);
  };

  const handleDeleteInventoryItem = async (itemId: string) => {
    if (session?.mode === 'firebase') {
      try {
        await deleteDoc(cafeDoc(session.uid, 'inventory', itemId));
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.DELETE,
          `cafes/${session.uid}/inventory/${itemId}`
        );
      }
    }
    setInventory((prev) => prev.filter((item) => item.id !== itemId));
    showToast('Inventory item removed.');
  };

  // Staff CRUD
  const handleSaveStaffMember = async (
    data: Omit<StaffMember, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    const id = existingId || makeSafeId('stf');
    const nowIso = new Date().toISOString();
    if (session?.mode === 'firebase') {
      try {
        const payload: Record<string, unknown> = {
          name: data.name,
          email: data.email,
          role: data.role,
          shift: data.shift,
          status: data.status,
          hourlyRate: data.hourlyRate,
          hireDate: data.hireDate,
          updatedAt: serverTimestamp(),
        };
        if (data.phone) payload.phone = data.phone;
        if (existingId) {
          await updateDoc(cafeDoc(session.uid, 'staff', id), payload);
        } else {
          await setDoc(cafeDoc(session.uid, 'staff', id), {
            ...payload,
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(
          err,
          existingId ? OperationType.UPDATE : OperationType.CREATE,
          `cafes/${session.uid}/staff/${id}`
        );
      }
    }
    setStaff((prev) =>
      existingId
        ? prev.map((member) =>
            member.id === existingId ? { ...member, ...data, updatedAt: nowIso } : member
          )
        : [{ ...data, id, createdAt: nowIso, updatedAt: nowIso }, ...prev]
    );
    showToast(existingId ? `Updated ${data.name}.` : `Added ${data.name} to staff roster.`);
  };

  const handleDeleteStaffMember = async (staffId: string) => {
    if (session?.mode === 'firebase') {
      try {
        await deleteDoc(cafeDoc(session.uid, 'staff', staffId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `cafes/${session.uid}/staff/${staffId}`);
      }
    }
    setStaff((prev) => prev.filter((s) => s.id !== staffId));
    showToast('Team member removed.');
  };

  // Call Waiter Handlers
  const handleCallWaiter = async (payload: {
    tableCode: string;
    reason: WaiterCallReason;
    note: string;
  }) => {
    const validation = validateWaiterCallInput(payload);
    if (!validation.valid) {
      throw new Error(Object.values(validation.errors)[0] || 'Invalid waiter request.');
    }

    const id = makeSafeId('wcall');
    const nowIso = new Date().toISOString();
    const tableCode = payload.tableCode.trim().toUpperCase();
    const cleanNote = payload.note.trim();

    if (session?.mode === 'firebase') {
      const docPayload: Record<string, unknown> = {
        tableCode,
        reason: payload.reason,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanNote) docPayload.note = cleanNote;
      try {
        await setDoc(cafeDoc(session.uid, 'waiterCalls', id), docPayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `cafes/${session.uid}/waiterCalls/${id}`);
      }
    } else if (isCloudQr) {
      const targetCafeId = initialParams.cafeParam;
      const docPayload: Record<string, unknown> = {
        tableCode,
        reason: payload.reason,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanNote) docPayload.note = cleanNote;
      try {
        await setDoc(cafeDoc(targetCafeId, 'waiterCalls', id), docPayload);
      } catch {
        throw new Error(
          'Could not notify the waiter right now. Please check your internet connection or wave to staff.'
        );
      }
    } else {
      if (!activeLocalId) {
        throw new Error(
          'This QR code is not linked to a cafe. Please ask staff for an updated table QR code.'
        );
      }
      const newCall: WaiterCall = {
        id,
        tableCode,
        reason: payload.reason,
        note: cleanNote || undefined,
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const waiterKey = getScopedStorageKey(activeLocalId, 'waiterCalls');
      const baseCalls = isStandaloneQr ? readStorage<WaiterCall[]>(waiterKey, []) : waiterCalls;
      const next = [newCall, ...baseCalls];
      setWaiterCalls(next);
      writeStorage(waiterKey, next);
    }

    if (!isStandaloneQr) {
      showToast(`Waiter called for Table ${tableCode} (${payload.reason}).`);
    }
  };

  const handleAttendWaiterCall = async (callId: string) => {
    if (session?.mode === 'firebase') {
      try {
        await updateDoc(cafeDoc(session.uid, 'waiterCalls', callId), {
          status: 'attended',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `cafes/${session.uid}/waiterCalls/${callId}`
        );
      }
    } else if (activeLocalId) {
      const nowIso = new Date().toISOString();
      const next = waiterCalls.map((c) =>
        c.id === callId ? { ...c, status: 'attended' as const, updatedAt: nowIso } : c
      );
      setWaiterCalls(next);
      writeStorage(getScopedStorageKey(activeLocalId, 'waiterCalls'), next);
    }
    showToast('Waiter request marked attended.');
  };

  const lowStockAlertCount = useMemo(
    () =>
      inventory.filter(
        (item) => getInventoryStatus(item.currentStock, item.reorderLevel) !== 'in_stock'
      ).length,
    [inventory]
  );

  const pendingWaiterCount = useMemo(
    () => waiterCalls.filter((call) => call.status === 'pending').length,
    [waiterCalls]
  );

  const activeQueueCount = useMemo(
    () =>
      orders.filter(
        (order) =>
          order.status === 'pending' || order.status === 'preparing' || order.status === 'ready'
      ).length + pendingWaiterCount,
    [orders, pendingWaiterCount]
  );

  // Public Standalone QR Menu View (NO back button, NO login link, fresh per scan)
  if (isStandaloneQr) {
    return (
      <CustomerQrMenu
        branding={effectiveBranding}
        menuItems={menuItems}
        tables={tables}
        initialTableCode={initialParams.tableParam}
        standalone
        onPlaceOrder={(payload) => handleCreateOrder(payload, 'qr_menu')}
        onMarkPaid={handleMarkPaid}
        onCallWaiter={handleCallWaiter}
      />
    );
  }

  // Wait for auth / profile resolution
  if ((!authReady && !session) || (session?.mode === 'firebase' && profileLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF7F2] text-sm text-[#665B53]">
        Loading workspace...
      </div>
    );
  }

  // Login Gate
  if (!session) {
    return (
      <LoginView
        onGoogleSignIn={handleGoogleSignIn}
        onRegisterLocal={handleRegisterLocal}
        authLoading={authLoading}
        authError={authError}
      />
    );
  }

  // Require Cafe Profile setup for newly authenticated Google users
  if (session.mode === 'firebase' && !cafeProfile) {
    return (
      <LoginView
        onGoogleSignIn={handleGoogleSignIn}
        onRegisterLocal={handleRegisterLocal}
        authLoading={authLoading}
        authError={authError}
        requireProfileOnly
        prefillEmail={session.email}
        prefillName={session.displayName}
        onSaveFirebaseProfile={handleSaveProfile}
      />
    );
  }

  const headerConfig: Record<AppView, { title: string; action?: React.ReactNode }> = {
    dashboard: {
      title: 'Sales Dashboard',
      action: (
        <button
          type="button"
          onClick={() => setPosModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#B45309] text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-[#92400E] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          New Order
        </button>
      ),
    },
    menu: {
      title: 'Menu Catalog',
      action: (
        <button
          type="button"
          onClick={() => {
            setEditingMenuItem(null);
            setMenuModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#B45309] text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-[#92400E] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Add Menu Item
        </button>
      ),
    },
    tables: {
      title: 'Tables & QR Generation',
      action: (
        <button
          type="button"
          onClick={() => setAddTableModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#B45309] text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-[#92400E] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Add Table
        </button>
      ),
    },
    qr_preview: {
      title: 'Customer QR Menu Preview',
    },
    inventory: {
      title: 'Inventory Tracking',
      action: (
        <button
          type="button"
          onClick={() => setInventoryModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#B45309] text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-[#92400E] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Add Stock SKU
        </button>
      ),
    },
    staff: {
      title: 'Staff Management',
      action: (
        <button
          type="button"
          onClick={() => setStaffModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#B45309] text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-[#92400E] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Add Staff
        </button>
      ),
    },
    profile: {
      title: 'Owner & Business Profile',
    },
  };

  return (
    <SidebarLayout
      activeView={activeView}
      onSelectView={setActiveView}
      cafeName={effectiveBranding.cafeName}
      session={session}
      onSignOut={() => void handleSignOut()}
      lowStockAlertCount={lowStockAlertCount}
      activeQueueCount={activeQueueCount}
      headerTitle={headerConfig[activeView].title}
      headerAction={headerConfig[activeView].action}
    >
      {activeView === 'dashboard' && (
        <SalesDashboard
          gstRate={effectiveBranding.gstRate}
          orders={orders}
          waiterCalls={waiterCalls}
          inventory={inventory}
          menuItems={menuItems}
          tables={tables}
          onAdvanceOrderStatus={handleAdvanceOrderStatus}
          onAttendWaiterCall={handleAttendWaiterCall}
          onCreatePosOrder={(payload) =>
            handleCreateOrder(payload, 'pos').then(() => undefined)
          }
          onNavigateInventory={() => setActiveView('inventory')}
          onNavigateMenu={() => setActiveView('menu')}
          onNavigateTables={() => setActiveView('tables')}
          posModalOpen={posModalOpen}
          onSetPosModalOpen={setPosModalOpen}
        />
      )}

      {activeView === 'menu' && (
        <MenuManagement
          menuItems={menuItems}
          inventory={inventory}
          onSaveItem={handleSaveMenuItem}
          onToggleAvailability={handleToggleMenuAvailability}
          onDeleteItem={handleDeleteMenuItem}
          onAdjustStock={handleAdjustStock}
          modalOpen={menuModalOpen}
          onSetModalOpen={setMenuModalOpen}
          editingItem={editingMenuItem}
          onSetEditingItem={setEditingMenuItem}
        />
      )}

      {activeView === 'tables' && (
        <TablesQrView
          branding={effectiveBranding}
          tables={tables}
          cafeId={session.uid}
          isCloudSynced={session.mode === 'firebase'}
          onSaveTable={handleSaveTable}
          onUpdateStatus={handleUpdateTableStatus}
          onDeleteTable={handleDeleteTable}
          onOpenTableMenu={(tableCode) => {
            setPreviewTableCode(tableCode);
            setActiveView('qr_preview');
          }}
          addModalOpen={addTableModalOpen}
          onSetAddModalOpen={setAddTableModalOpen}
        />
      )}

      {activeView === 'qr_preview' && (
        <CustomerQrMenu
          branding={effectiveBranding}
          menuItems={menuItems}
          tables={tables}
          initialTableCode={previewTableCode}
          onPlaceOrder={(payload) => handleCreateOrder(payload, 'qr_menu')}
          onMarkPaid={handleMarkPaid}
          onCallWaiter={handleCallWaiter}
        />
      )}

      {activeView === 'inventory' && (
        <InventoryView
          cafeName={effectiveBranding.cafeName}
          inventory={inventory}
          onSaveItem={handleSaveInventoryItem}
          onAdjustStock={handleAdjustStock}
          onDeleteItem={handleDeleteInventoryItem}
          modalOpen={inventoryModalOpen}
          onSetModalOpen={setInventoryModalOpen}
        />
      )}

      {activeView === 'staff' && (
        <StaffView
          staff={staff}
          onSaveMember={handleSaveStaffMember}
          onDeleteMember={handleDeleteStaffMember}
          modalOpen={staffModalOpen}
          onSetModalOpen={setStaffModalOpen}
        />
      )}

      {activeView === 'profile' && cafeProfile && (
        <OwnerProfileView profile={cafeProfile} onSaveProfile={handleSaveProfile} />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-[#1F1916] text-white text-xs font-medium rounded-lg shadow-lg no-print"
        >
          {toast}
        </div>
      )}
    </SidebarLayout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CafeAppContent />
      <OfflineIndicator />
    </ErrorBoundary>
  );
}
