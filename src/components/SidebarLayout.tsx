import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  BarChart3,
  BookOpen,
  Boxes,
  LogOut,
  Menu,
  QrCode,
  Smartphone,
  Store,
  Users,
  X,
} from 'lucide-react';
import type { ActiveSession, AppView } from '../types/cafe';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarLayoutProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  cafeName: string;
  session: ActiveSession;
  onSignOut: () => void;
  lowStockAlertCount: number;
  activeQueueCount: number;
  headerTitle: string;
  headerAction?: ReactNode;
  children: ReactNode;
}

const NAV_ITEMS: { id: AppView; label: string; icon: typeof BarChart3 }[] = [
  { id: 'dashboard', label: 'Sales Dashboard', icon: BarChart3 },
  { id: 'menu', label: 'Menu Catalog', icon: BookOpen },
  { id: 'tables', label: 'Tables & QR', icon: QrCode },
  { id: 'qr_preview', label: 'QR Menu Preview', icon: Smartphone },
  { id: 'inventory', label: 'Inventory', icon: Boxes },
  { id: 'staff', label: 'Staff', icon: Users },
  { id: 'profile', label: 'Owner Profile', icon: Store },
];

export function SidebarLayout({
  activeView,
  onSelectView,
  cafeName,
  session,
  onSignOut,
  lowStockAlertCount,
  activeQueueCount,
  headerTitle,
  headerAction,
  children,
}: SidebarLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const initials = session.displayName
    .split(/\s+/)
    .map((p) => p[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const renderNav = (onAfterSelect?: () => void) => (
    <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Workspace navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeView === item.id;
        const count =
          item.id === 'dashboard'
            ? activeQueueCount
            : item.id === 'inventory'
              ? lowStockAlertCount
              : 0;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onSelectView(item.id);
              onAfterSelect?.();
            }}
            aria-current={active ? 'page' : undefined}
            className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              active
                ? 'bg-[#C25E0C] text-[#FFFBF5] shadow-xs'
                : 'text-[#DECDBB] hover:bg-[#341E14] hover:text-[#FFFBF5]'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </span>
            {count > 0 && (
              <span
                className={`text-xs font-mono tabular-nums ${
                  active
                    ? 'text-[#FFFBF5]'
                    : item.id === 'inventory'
                      ? 'text-[#FCA5A5]'
                      : 'text-[#FCD34D]'
                }`}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  const renderFooter = () => (
    <div className="p-3 border-t border-[#3E261A]">
      <button
        type="button"
        onClick={() => onSelectView('profile')}
        className="w-full flex items-center gap-3 px-2.5 py-2 rounded-lg hover:bg-[#341E14] transition-colors cursor-pointer text-left"
      >
        <div className="w-8 h-8 rounded-full bg-[#D97706]/25 text-[#FCD34D] border border-[#D97706]/35 flex items-center justify-center text-xs font-semibold shrink-0">
          {initials || 'OW'}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-[#FAF3E8] truncate">{session.displayName}</p>
          <p className="text-xs text-[#C6B09A] truncate">
            {session.role} · {session.mode === 'firebase' ? 'Cloud' : 'Local'}
          </p>
        </div>
      </button>
      <div className="mt-2 space-y-1">
        <PWAInstallButton variant="sidebar" />
        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-[#C6B09A] hover:text-[#FCA5A5] hover:bg-[#3D1D1A] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
          Sign Out
        </button>
      </div>
    </div>
  );

  const brandEmblem = (
    <div className="w-9 h-9 rounded-lg bg-[#D97706]/20 border border-[#D97706]/45 text-[#FCD34D] flex items-center justify-center shrink-0">
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M12 3c2.2 2.4 3.4 4.8 3.4 7.2 0 1.9-1.5 3.4-3.4 3.4s-3.4-1.5-3.4-3.4C8.6 7.8 9.8 5.4 12 3Z" />
        <path d="M5 13c2.8-.2 5.3 1.2 7 3.8 1.7-2.6 4.2-4 7-3.8-.5 3.4-3.3 6.2-7 7-3.7-.8-6.5-3.6-7-7Z" />
      </svg>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FBF6EE] text-[#221610]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#24140D] border-r border-[#3E261A] no-print">
        <div className="indian-border-band shrink-0" aria-hidden="true" />
        <div className="h-16 flex items-center gap-3 px-5 border-b border-[#3E261A]">
          {brandEmblem}
          <button
            type="button"
            onClick={() => onSelectView('dashboard')}
            className="text-base font-semibold tracking-tight text-[#FAF3E8] truncate cursor-pointer text-left"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {cafeName || 'RoastLedger'}
          </button>
        </div>
        {renderNav()}
        {renderFooter()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-[#1B0F09]/55"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] bg-[#24140D] flex flex-col h-full shadow-2xl border-r border-[#3E261A]">
            <div className="indian-border-band shrink-0" aria-hidden="true" />
            <div className="h-16 flex items-center justify-between px-5 border-b border-[#3E261A]">
              <div className="flex items-center gap-2.5 min-w-0">
                {brandEmblem}
                <span
                  className="text-base font-semibold tracking-tight text-[#FAF3E8] truncate"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {cafeName || 'RoastLedger'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 text-[#C6B09A] hover:text-[#FAF3E8] rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            {renderNav(() => setMobileMenuOpen(false))}
            {renderFooter()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <div className="sticky top-0 z-30 no-print">
          <div className="indian-border-band" aria-hidden="true" />
          <header className="h-16 bg-white/95 backdrop-blur-sm border-b border-[#E7DCCB] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 -ml-2 text-[#221610] hover:bg-[#F3ECE1] rounded-lg cursor-pointer"
              >
                <Menu className="w-5 h-5" aria-hidden="true" />
              </button>
              <h1 className="text-lg sm:text-xl font-semibold text-[#221610] truncate">
                {headerTitle}
              </h1>
            </div>
            {headerAction && <div className="flex items-center gap-2 shrink-0">{headerAction}</div>}
          </header>
        </div>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
