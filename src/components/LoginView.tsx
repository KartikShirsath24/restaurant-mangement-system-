import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { BUSINESS_TYPES } from '../types/cafe';
import type { BusinessType, CafeProfile } from '../types/cafe';
import { validateCafeProfileInput } from '../utils/cafeLogic';
import { SmartImage } from './SmartImage';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginViewProps {
  onGoogleSignIn: () => Promise<void>;
  onRegisterLocal: (profile: Omit<CafeProfile, 'createdAt' | 'updatedAt'>) => void;
  authLoading: boolean;
  authError: string | null;
  requireProfileOnly?: boolean;
  prefillEmail?: string;
  prefillName?: string;
  onSaveFirebaseProfile?: (profile: Omit<CafeProfile, 'createdAt' | 'updatedAt'>) => Promise<void>;
}

export function LoginView({
  onGoogleSignIn,
  onRegisterLocal,
  authLoading,
  authError,
  requireProfileOnly = false,
  prefillEmail = '',
  prefillName = '',
  onSaveFirebaseProfile,
}: LoginViewProps) {
  const [mode, setMode] = useState<'register' | 'google'>('register');

  const [cafeName, setCafeName] = useState('');
  const [businessType, setBusinessType] = useState<BusinessType>('Cafe');
  const [ownerName, setOwnerName] = useState(prefillName);
  const [email, setEmail] = useState(prefillEmail);
  const [phone, setPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [fssaiId, setFssaiId] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [address, setAddress] = useState('');
  const [upiId, setUpiId] = useState('');
  const [gstRate, setGstRate] = useState('5');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const handleBusinessSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const payload: Omit<CafeProfile, 'createdAt' | 'updatedAt'> = {
      cafeName: cafeName.trim(),
      businessType,
      ownerName: ownerName.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      gstin: gstin.trim().toUpperCase() || undefined,
      fssaiId: fssaiId.trim() || undefined,
      address: address.trim() || undefined,
      city: city.trim() || undefined,
      state: stateName.trim() || undefined,
      upiId: upiId.trim() || undefined,
      gstRate: Number.parseFloat(gstRate),
    };

    const validation = validateCafeProfileInput(payload);
    if (!validation.valid) {
      setFormErrors(validation.errors);
      return;
    }

    setFormErrors({});
    setSubmitting(true);
    try {
      if (requireProfileOnly && onSaveFirebaseProfile) {
        await onSaveFirebaseProfile(payload);
      } else {
        onRegisterLocal(payload);
      }
    } catch (err) {
      setFormErrors({
        form: err instanceof Error ? err.message : 'Unable to save cafe details.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-[#FBF6EE] flex flex-col">
      <div className="indian-border-band shrink-0" aria-hidden="true" />
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
      {/* Left warm architectural panel */}
      <div className="relative h-[220px] sm:h-[260px] lg:h-full lg:w-[44%] xl:w-[46%] overflow-hidden bg-[#24140D] shrink-0">
        <SmartImage
          src="/src/assets/images/cafe_hero_interior_1797662831917.jpg"
          alt="Warm specialty cafe and restaurant counter interior"
          fallbackTitle="Cafe & Hospitality Suite"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1B0F09]/92 via-[#1B0F09]/45 to-[#1B0F09]/20" />
        <div className="absolute inset-x-0 bottom-0 p-6 sm:p-10 lg:p-12 text-[#FAF3E8]">
          <p className="text-xs font-medium text-[#FCD34D] mb-2 tracking-wide">
            Indian &amp; Global Cafe · Restaurant · Hotel Suite
          </p>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight leading-tight max-w-md text-balance">
            Namaste. Run your dining floor, GST billing, and QR menu effortlessly.
          </h2>
          <p className="mt-3 text-sm text-[#FAF3E8]/85 max-w-sm hidden sm:block">
            Serve Indian classics and global favourites, generate fresh table QR codes, deduct stock in grams automatically, and manage your team in one warm workspace.
          </p>
        </div>
      </div>

      {/* Right registration / sign-in panel */}
      <main className="flex-1 flex flex-col overflow-y-auto p-6 sm:p-8 lg:p-12 bg-[#FBF6EE]">
        <div className="flex items-center justify-between mb-6 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#24140D] text-[#FCD34D] flex items-center justify-center shrink-0">
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M12 3c2.2 2.4 3.4 4.8 3.4 7.2 0 1.9-1.5 3.4-3.4 3.4s-3.4-1.5-3.4-3.4C8.6 7.8 9.8 5.4 12 3Z" />
                <path d="M5 13c2.8-.2 5.3 1.2 7 3.8 1.7-2.6 4.2-4 7-3.8-.5 3.4-3.3 6.2-7 7-3.7-.8-6.5-3.6-7-7Z" />
              </svg>
            </div>
            <span
              className="text-lg font-semibold tracking-tight text-[#221610]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              RoastLedger
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <PWAInstallButton variant="light" />
          </div>
        </div>

        <div className="w-full max-w-xl mx-auto my-auto">
          <div className="bg-white border border-[#E7DCCB] rounded-2xl p-6 sm:p-8">
            <h1 className="text-xl sm:text-2xl font-semibold text-[#221610]">
              {requireProfileOnly
                ? 'Complete your Cafe / Hotel Profile'
                : 'Cafe & Restaurant Sign In'}
            </h1>
            <p className="text-sm text-[#665B53] mt-1">
              {requireProfileOnly
                ? 'Enter your business details once to print them on table QR cards and customer GST bills.'
                : 'Register your business details to start with a clean, empty workspace or sign in with Google.'}
            </p>

            {!requireProfileOnly && (
              <div className="mt-5 flex items-center gap-1 p-1 bg-[#F3ECE1] rounded-lg">
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    mode === 'register'
                      ? 'bg-white text-[#1F1916] shadow-xs'
                      : 'text-[#665B53] hover:text-[#1F1916]'
                  }`}
                >
                  Business Login / Setup
                </button>
                <button
                  type="button"
                  onClick={() => setMode('google')}
                  className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    mode === 'google'
                      ? 'bg-white text-[#1F1916] shadow-xs'
                      : 'text-[#665B53] hover:text-[#1F1916]'
                  }`}
                >
                  Google Account Sign In
                </button>
              </div>
            )}

            {(authError || formErrors.form) && (
              <div
                role="alert"
                className="mt-4 p-3 rounded-lg border border-[#B91C1C]/25 bg-[#FEF2F2] text-xs text-[#991B1B]"
              >
                {authError || formErrors.form}
              </div>
            )}

            {mode === 'google' && !requireProfileOnly ? (
              <div className="mt-6 space-y-4">
                <p className="text-xs text-[#665B53] leading-relaxed">
                  Use your Google account to sync menu items, tables, inventory, orders, and staff records securely to the cloud across devices.
                </p>
                <button
                  type="button"
                  onClick={() => void onGoogleSignIn()}
                  disabled={authLoading}
                  className="w-full flex items-center justify-center gap-3 px-4 py-3 bg-[#1F1916] text-white text-sm font-medium rounded-lg hover:bg-[#332924] disabled:opacity-60 transition-colors cursor-pointer min-h-[44px]"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M21.35 11.1H12v2.9h5.35c-.25 1.5-1.75 4.4-5.35 4.4-3.22 0-5.85-2.67-5.85-5.9s2.63-5.9 5.85-5.9c1.83 0 3.06.78 3.76 1.45l2.56-2.48C16.67 4.1 14.54 3.2 12 3.2 7.03 3.2 3 7.23 3 12.5s4.03 9.3 9 9.3c5.2 0 8.64-3.65 8.64-8.8 0-.59-.06-1.04-.29-1.9Z"
                    />
                  </svg>
                  {authLoading ? 'Signing in...' : 'Continue with Google'}
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleBusinessSubmit(e)} className="mt-5 space-y-4">
                {!requireProfileOnly && (
                  <p className="text-[11px] leading-relaxed text-[#7C4A1D] bg-[#FFF8EB] border border-[#E8D5B5] rounded-lg px-3 py-2">
                    Saved on this device only (isolated per email). To receive live QR orders from customers&apos; phones, use <span className="font-semibold">Google Account Sign In</span>.
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="reg-cafe-name" className="block text-xs font-medium text-[#1F1916] mb-1">
                      Cafe / Hotel / Restaurant Name *
                    </label>
                    <input
                      id="reg-cafe-name"
                      type="text"
                      value={cafeName}
                      onChange={(e) => setCafeName(e.target.value)}
                      maxLength={80}
                      placeholder="e.g. Kesar Chai & Kitchen"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
                    />
                    {formErrors.cafeName && (
                      <p className="text-xs text-[#B91C1C] mt-1">{formErrors.cafeName}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="reg-type" className="block text-xs font-medium text-[#1F1916] mb-1">
                      Business Type *
                    </label>
                    <select
                      id="reg-type"
                      value={businessType}
                      onChange={(e) => setBusinessType(e.target.value as BusinessType)}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
                    >
                      {BUSINESS_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reg-owner" className="block text-xs font-medium text-[#1F1916] mb-1">
                      Owner Full Name *
                    </label>
                    <input
                      id="reg-owner"
                      type="text"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      maxLength={80}
                      placeholder="e.g. Kartik Shirsath"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
                    />
                    {formErrors.ownerName && (
                      <p className="text-xs text-[#B91C1C] mt-1">{formErrors.ownerName}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="reg-phone" className="block text-xs font-medium text-[#1F1916] mb-1">
                      Mobile Number (+91) *
                    </label>
                    <input
                      id="reg-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      maxLength={15}
                      placeholder="9876543210"
                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
                    />
                    {formErrors.phone && (
                      <p className="text-xs text-[#B91C1C] mt-1">{formErrors.phone}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="reg-email" className="block text-xs font-medium text-[#1F1916] mb-1">
                      Business Email *
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      maxLength={120}
                      placeholder="owner@yourcafe.in"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
                    />
                    {formErrors.email && (
                      <p className="text-xs text-[#B91C1C] mt-1">{formErrors.email}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="reg-gst-rate" className="block text-xs font-medium text-[#1F1916] mb-1">
                      GST Rate (%)
                    </label>
                    <select
                      id="reg-gst-rate"
                      value={gstRate}
                      onChange={(e) => setGstRate(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
                    >
                      <option value="0">0% (Exempt)</option>
                      <option value="5">5% (Standard)</option>
                      <option value="12">12%</option>
                      <option value="18">18%</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reg-gstin" className="block text-xs font-medium text-[#1F1916] mb-1">
                      GSTIN Number (optional)
                    </label>
                    <input
                      id="reg-gstin"
                      type="text"
                      value={gstin}
                      onChange={(e) => setGstin(e.target.value.toUpperCase())}
                      maxLength={15}
                      placeholder="27AABCU9603R1ZM"
                      className="w-full px-3 py-2 text-sm font-mono uppercase bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
                    />
                    {formErrors.gstin && (
                      <p className="text-xs text-[#B91C1C] mt-1">{formErrors.gstin}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="reg-fssai" className="block text-xs font-medium text-[#1F1916] mb-1">
                      FSSAI License ID (optional)
                    </label>
                    <input
                      id="reg-fssai"
                      type="text"
                      inputMode="numeric"
                      value={fssaiId}
                      onChange={(e) => setFssaiId(e.target.value.replace(/\D/g, '').slice(0, 14))}
                      maxLength={14}
                      placeholder="14-digit FSSAI number"
                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
                    />
                    {formErrors.fssaiId && (
                      <p className="text-xs text-[#B91C1C] mt-1">{formErrors.fssaiId}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="reg-city" className="block text-xs font-medium text-[#1F1916] mb-1">
                      City
                    </label>
                    <input
                      id="reg-city"
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      maxLength={60}
                      placeholder="e.g. Pune"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-state" className="block text-xs font-medium text-[#1F1916] mb-1">
                      State
                    </label>
                    <input
                      id="reg-state"
                      type="text"
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      maxLength={60}
                      placeholder="e.g. Maharashtra"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-upi" className="block text-xs font-medium text-[#1F1916] mb-1">
                      UPI ID (for QR pay)
                    </label>
                    <input
                      id="reg-upi"
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      maxLength={80}
                      placeholder="cafe@okaxis"
                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
                    />
                    {formErrors.upiId && (
                      <p className="text-xs text-[#B91C1C] mt-1">{formErrors.upiId}</p>
                    )}
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-address" className="block text-xs font-medium text-[#1F1916] mb-1">
                    Street Address (optional)
                  </label>
                  <input
                    id="reg-address"
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    maxLength={180}
                    placeholder="Shop / Floor / Landmark"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 bg-[#B45309] text-white text-sm font-semibold rounded-lg hover:bg-[#92400E] disabled:opacity-60 transition-colors cursor-pointer min-h-[44px]"
                >
                  {submitting
                    ? 'Saving Profile...'
                    : requireProfileOnly
                      ? 'Save & Enter Workspace'
                      : 'Start Fresh Workspace'}
                </button>
              </form>
            )}

            <div className="mt-5 pt-4 border-t border-[#EFE8DC] flex items-start gap-2 text-xs text-[#665B53]">
              <ShieldCheck className="w-4 h-4 text-[#1F5E43] shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                Your workspace starts completely empty—no sample orders or fake stock. Add your real menu, tables, and staff inside.
              </p>
            </div>
          </div>
        </div>
      </main>
      </div>
    </div>
  );
}
