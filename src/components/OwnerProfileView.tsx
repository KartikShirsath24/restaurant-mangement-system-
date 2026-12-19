import { useEffect, useState } from 'react';
import { CheckCircle2, FileCheck2, MapPin, Phone, Store } from 'lucide-react';
import { BUSINESS_TYPES } from '../types/cafe';
import type { BusinessType, CafeProfile } from '../types/cafe';
import { validateCafeProfileInput } from '../utils/cafeLogic';

interface OwnerProfileViewProps {
  profile: CafeProfile;
  onSaveProfile: (data: Omit<CafeProfile, 'createdAt' | 'updatedAt'>) => Promise<void>;
}

export function OwnerProfileView({ profile, onSaveProfile }: OwnerProfileViewProps) {
  const [cafeName, setCafeName] = useState(profile.cafeName);
  const [tagline, setTagline] = useState(profile.tagline ?? '');
  const [businessType, setBusinessType] = useState<BusinessType>(profile.businessType);
  const [ownerName, setOwnerName] = useState(profile.ownerName);
  const [email, setEmail] = useState(profile.email);
  const [phone, setPhone] = useState(profile.phone);
  const [gstin, setGstin] = useState(profile.gstin ?? '');
  const [fssaiId, setFssaiId] = useState(profile.fssaiId ?? '');
  const [address, setAddress] = useState(profile.address ?? '');
  const [city, setCity] = useState(profile.city ?? '');
  const [stateName, setStateName] = useState(profile.state ?? '');
  const [pincode, setPincode] = useState(profile.pincode ?? '');
  const [upiId, setUpiId] = useState(profile.upiId ?? '');
  const [gstRate, setGstRate] = useState(String(profile.gstRate));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    setCafeName(profile.cafeName);
    setTagline(profile.tagline ?? '');
    setBusinessType(profile.businessType);
    setOwnerName(profile.ownerName);
    setEmail(profile.email);
    setPhone(profile.phone);
    setGstin(profile.gstin ?? '');
    setFssaiId(profile.fssaiId ?? '');
    setAddress(profile.address ?? '');
    setCity(profile.city ?? '');
    setStateName(profile.state ?? '');
    setPincode(profile.pincode ?? '');
    setUpiId(profile.upiId ?? '');
    setGstRate(String(profile.gstRate));
  }, [profile]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const payload: Omit<CafeProfile, 'createdAt' | 'updatedAt'> = {
      cafeName: cafeName.trim(),
      tagline: tagline.trim() || undefined,
      businessType,
      ownerName: ownerName.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      gstin: gstin.trim().toUpperCase() || undefined,
      fssaiId: fssaiId.trim() || undefined,
      address: address.trim() || undefined,
      city: city.trim() || undefined,
      state: stateName.trim() || undefined,
      pincode: pincode.trim() || undefined,
      upiId: upiId.trim() || undefined,
      gstRate: Number.parseFloat(gstRate),
    };

    const validation = validateCafeProfileInput(payload);
    if (!validation.valid) {
      setErrors(validation.errors);
      setSavedBanner(false);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await onSaveProfile(payload);
      setSavedBanner(true);
      window.setTimeout(() => setSavedBanner(false), 3000);
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Unable to update profile.' });
    } finally {
      setSaving(false);
    }
  };

  const fullAddress = [address, city, stateName, pincode].filter(Boolean).join(', ');

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      {/* Editable Form */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="xl:col-span-2 bg-white border border-[#E6DDD0] rounded-xl p-5 sm:p-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE8DC] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#1F1916]">
              Cafe / Hotel &amp; Owner Profile
            </h2>
            <p className="text-xs text-[#665B53] mt-0.5">
              These details appear on your table QR cards, customer digital menu, and GST bills.
            </p>
          </div>
          {savedBanner && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1F5E43]">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              Profile saved
            </span>
          )}
        </div>

        {errors.form && (
          <div role="alert" className="p-3 rounded-lg bg-[#FEF2F2] border border-[#B91C1C]/25 text-xs text-[#991B1B]">
            {errors.form}
          </div>
        )}

        <div className="space-y-4">
          <h3 className="text-xs font-semibold text-[#665B53] uppercase tracking-wider">
            Business Identity
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="prof-name" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Cafe / Hotel Name *
              </label>
              <input
                id="prof-name"
                type="text"
                value={cafeName}
                onChange={(e) => setCafeName(e.target.value)}
                maxLength={80}
                className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
              {errors.cafeName && <p className="text-xs text-[#B91C1C] mt-1">{errors.cafeName}</p>}
            </div>

            <div>
              <label htmlFor="prof-type" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Type *
              </label>
              <select
                id="prof-type"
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

          <div>
            <label htmlFor="prof-tagline" className="block text-xs font-medium text-[#1F1916] mb-1.5">
              Short Tagline (shown on QR menu)
            </label>
            <input
              id="prof-tagline"
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              maxLength={120}
              placeholder="e.g. Fresh kulhad chai, filter coffee & homestyle kitchen"
              className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
            />
          </div>
        </div>

        <div className="space-y-4 pt-4 border-t border-[#EFE8DC]">
          <h3 className="text-xs font-semibold text-[#665B53] uppercase tracking-wider">
            Owner Contact
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="prof-owner" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Owner Name *
              </label>
              <input
                id="prof-owner"
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                maxLength={80}
                className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
              {errors.ownerName && <p className="text-xs text-[#B91C1C] mt-1">{errors.ownerName}</p>}
            </div>

            <div>
              <label htmlFor="prof-phone" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Mobile Number (+91) *
              </label>
              <input
                id="prof-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={20}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
              {errors.phone && <p className="text-xs text-[#B91C1C] mt-1">{errors.phone}</p>}
            </div>

            <div>
              <label htmlFor="prof-email" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Email *
              </label>
              <input
                id="prof-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={120}
                className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
              {errors.email && <p className="text-xs text-[#B91C1C] mt-1">{errors.email}</p>}
            </div>
          </div>
        </div>

        <div className="space-y-4 pt-4 border-t border-[#EFE8DC]">
          <h3 className="text-xs font-semibold text-[#665B53] uppercase tracking-wider">
            GST, FSSAI &amp; UPI Payment Details
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-gstin" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                GSTIN ID (15 characters)
              </label>
              <input
                id="prof-gstin"
                type="text"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                maxLength={15}
                placeholder="27AABCU9603R1ZM"
                className="w-full px-3 py-2 text-sm font-mono uppercase bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
              {errors.gstin && <p className="text-xs text-[#B91C1C] mt-1">{errors.gstin}</p>}
            </div>

            <div>
              <label htmlFor="prof-fssai" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                FSSAI License No. (14 digits)
              </label>
              <input
                id="prof-fssai"
                type="text"
                inputMode="numeric"
                value={fssaiId}
                onChange={(e) => setFssaiId(e.target.value.replace(/\D/g, '').slice(0, 14))}
                maxLength={14}
                placeholder="11523001000123"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
              {errors.fssaiId && <p className="text-xs text-[#B91C1C] mt-1">{errors.fssaiId}</p>}
            </div>

            <div>
              <label htmlFor="prof-upi" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                UPI ID (shown as payment QR after ordering)
              </label>
              <input
                id="prof-upi"
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                maxLength={80}
                placeholder="yourcafe@okicici"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
              {errors.upiId && <p className="text-xs text-[#B91C1C] mt-1">{errors.upiId}</p>}
            </div>

            <div>
              <label htmlFor="prof-gst-rate" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Default GST Rate (split equally CGST + SGST)
              </label>
              <select
                id="prof-gst-rate"
                value={gstRate}
                onChange={(e) => setGstRate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
              >
                <option value="0">0% (Exempt / Composite)</option>
                <option value="5">5% (2.5% CGST + 2.5% SGST)</option>
                <option value="12">12% (6% CGST + 6% SGST)</option>
                <option value="18">18% (9% CGST + 9% SGST)</option>
              </select>
            </div>
          </div>
        </div>

        <div className="space-y-4 pt-4 border-t border-[#EFE8DC]">
          <h3 className="text-xs font-semibold text-[#665B53] uppercase tracking-wider">
            Location &amp; Address
          </h3>
          <div>
            <label htmlFor="prof-address" className="block text-xs font-medium text-[#1F1916] mb-1.5">
              Street Address
            </label>
            <input
              id="prof-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              maxLength={180}
              className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="prof-city" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                City
              </label>
              <input
                id="prof-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                maxLength={60}
                className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
            </div>
            <div>
              <label htmlFor="prof-state" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                State
              </label>
              <input
                id="prof-state"
                type="text"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                maxLength={60}
                className="w-full px-3 py-2 text-sm bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
            </div>
            <div>
              <label htmlFor="prof-pin" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                PIN Code
              </label>
              <input
                id="prof-pin"
                type="text"
                inputMode="numeric"
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                maxLength={6}
                placeholder="411001"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D9CDBE] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
              {errors.pincode && <p className="text-xs text-[#B91C1C] mt-1">{errors.pincode}</p>}
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-[#EFE8DC] flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 bg-[#B45309] text-white text-sm font-medium rounded-lg hover:bg-[#92400E] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Business Profile'}
          </button>
        </div>
      </form>

      {/* Live Bill Header Preview Card */}
      <aside className="space-y-5">
        <div className="bg-white border border-[#E6DDD0] rounded-xl p-6">
          <p className="text-xs font-medium text-[#665B53] mb-4">Bill &amp; QR Header Preview</p>
          <div className="border border-dashed border-[#D9CDBE] rounded-xl p-5 bg-[#FAF7F2] text-center space-y-2">
            <div className="w-10 h-10 rounded-full bg-[#B45309]/12 text-[#B45309] flex items-center justify-center mx-auto">
              <Store className="w-5 h-5" aria-hidden="true" />
            </div>
            <h3 className="text-lg font-bold text-[#1F1916]">{cafeName || 'Your Cafe Name'}</h3>
            <p className="text-xs text-[#665B53]">{businessType}</p>
            {tagline && <p className="text-xs text-[#665B53] italic">{tagline}</p>}

            {fullAddress && (
              <p className="text-xs text-[#4D433B] flex items-center justify-center gap-1 pt-2">
                <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{fullAddress}</span>
              </p>
            )}
            <p className="text-xs font-mono text-[#4D433B] flex items-center justify-center gap-1">
              <Phone className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{phone || '—'}</span>
            </p>

            <div className="pt-3 mt-3 border-t border-[#E6DDD0] text-left space-y-1.5 text-[11px] font-mono text-[#4D433B]">
              <div className="flex justify-between gap-2">
                <span className="text-[#665B53]">Owner:</span>
                <span className="truncate">{ownerName || '—'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#665B53]">GSTIN:</span>
                <span>{gstin || 'Not provided'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#665B53]">FSSAI:</span>
                <span>{fssaiId || 'Not provided'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#665B53]">Tax:</span>
                <span>
                  {Number(gstRate) > 0
                    ? `GST ${gstRate}% (CGST ${Number(gstRate) / 2}% + SGST ${Number(gstRate) / 2}%)`
                    : '0% Exempt'}
                </span>
              </div>
              {upiId && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#665B53]">UPI:</span>
                  <span className="truncate">{upiId}</span>
                </div>
              )}
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2 text-xs text-[#665B53]">
            <FileCheck2 className="w-4 h-4 text-[#1F5E43] shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              Keep your GSTIN and FSSAI License ID updated so every customer QR receipt stays compliant.
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}
