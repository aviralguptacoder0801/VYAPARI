import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, Loader2, Mail, Phone, X } from 'lucide-react';
import type { AccountIdentityProfile, BusinessProfile, EntityType } from '../types';
import { validateAccountIdentity } from '../utils/dailyReportsEngine';

interface Props {
  open: boolean;
  onClose: () => void;
  profile: BusinessProfile;
  accountIdentity: AccountIdentityProfile;
  userEmail: string | null;
  onSaveAll: (nextAccount: AccountIdentityProfile, nextProfile: BusinessProfile) => Promise<void>;
}

export const BusinessProfileModal: React.FC<Props> = ({
  open,
  onClose,
  profile,
  accountIdentity,
  userEmail,
  onSaveAll,
}) => {
  const [firmName, setFirmName] = useState(accountIdentity.firmName || profile.companyName);
  const [entityType, setEntityType] = useState<EntityType>(profile.entityType);
  const [gstRegistered, setGstRegistered] = useState(profile.gstRegistered);
  const [accountEmail, setAccountEmail] = useState(accountIdentity.accountEmail || userEmail || '');
  const [phoneNumber, setPhoneNumber] = useState(accountIdentity.phoneNumber || '');
  const [businessDomain, setBusinessDomain] = useState(accountIdentity.businessDomain || '');
  const [businessField, setBusinessField] = useState(accountIdentity.businessField || '');
  const [primaryProducts, setPrimaryProducts] = useState(accountIdentity.primaryProducts || '');
  const [currentPricingNotes, setCurrentPricingNotes] = useState(
    accountIdentity.currentPricingNotes || ''
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedOk, setSavedOk] = useState(false);

  // Always re-sync form values whenever modal opens or user logs into a new account
  useEffect(() => {
    if (!open) return;
    setFirmName(accountIdentity.firmName || profile.companyName || '');
    setEntityType(profile.entityType);
    setGstRegistered(profile.gstRegistered);
    setAccountEmail(accountIdentity.accountEmail || userEmail || '');
    setPhoneNumber(accountIdentity.phoneNumber || '');
    setBusinessDomain(accountIdentity.businessDomain || '');
    setBusinessField(accountIdentity.businessField || '');
    setPrimaryProducts(accountIdentity.primaryProducts || '');
    setCurrentPricingNotes(accountIdentity.currentPricingNotes || '');
    setError(null);
    setSavedOk(false);
  }, [open, accountIdentity, profile, userEmail]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedOk(false);

    const effectiveEmail = accountEmail.trim() || userEmail || '';
    const validationErr = validateAccountIdentity({
      accountEmail: effectiveEmail,
      phoneNumber: phoneNumber.trim(),
      firmName: firmName.trim(),
    });
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setSaving(true);
    try {
      const nextAccount: AccountIdentityProfile = {
        ...accountIdentity,
        accountEmail: effectiveEmail,
        phoneNumber: phoneNumber.trim(),
        firmName: firmName.trim(),
        businessDomain: businessDomain.trim(),
        businessField: businessField.trim(),
        primaryProducts: primaryProducts.trim(),
        currentPricingNotes: currentPricingNotes.trim(),
      };
      const nextProfile: BusinessProfile = {
        ...profile,
        companyName: firmName.trim(),
        entityType,
        gstRegistered,
      };
      await onSaveAll(nextAccount, nextProfile);
      setSavedOk(true);
      setTimeout(() => {
        onClose();
      }, 450);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save firm details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-firm-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-xl overflow-hidden my-auto">
        <div className="px-6 py-4 bg-slate-900 dark:bg-slate-950 border-b border-transparent dark:border-slate-800 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-5 h-5 text-teal-400 shrink-0" aria-hidden="true" />
            <div>
              <h2 id="edit-firm-modal-title" className="text-base font-semibold text-white">
                Edit Firm Name, Domain &amp; Business Details
              </h2>
              <p className="text-xs text-slate-300 dark:text-slate-400 mt-0.5">
                Saved directly to your account and synced with your Virtual CEO &amp; CA.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close firm details editor"
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
          {error && (
            <div className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 rounded-md px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          {savedOk && (
            <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 rounded-md px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Firm details and business domain saved!</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label htmlFor="modal-firm-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Firm / Business Name *
              </label>
              <input
                id="modal-firm-name"
                type="text"
                value={firmName}
                onChange={(e) => setFirmName(e.target.value)}
                placeholder="e.g., Baniya Enterprises Pvt. Ltd."
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-900 dark:focus:border-teal-400"
              />
            </div>

            <div>
              <label htmlFor="modal-entity-type" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Business Type
              </label>
              <select
                id="modal-entity-type"
                value={entityType}
                onChange={(e) => setEntityType(e.target.value as EntityType)}
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="proprietorship" className="dark:bg-slate-900">Proprietorship (ITR-3/4)</option>
                <option value="partnership" className="dark:bg-slate-900">Partnership Firm</option>
                <option value="llp" className="dark:bg-slate-900">LLP</option>
                <option value="pvt_ltd" className="dark:bg-slate-900">Private Limited (ITR-6)</option>
              </select>
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={gstRegistered}
                  onChange={(e) => setGstRegistered(e.target.checked)}
                  className="w-4 h-4 rounded accent-teal-600"
                />
                <span>GST Registered Business</span>
              </label>
            </div>

            <div>
              <label htmlFor="modal-acct-email" className="flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                <Mail className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                Account Email
              </label>
              <input
                id="modal-acct-email"
                type="email"
                value={accountEmail}
                onChange={(e) => setAccountEmail(e.target.value)}
                placeholder="you@yourfirm.in"
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>

            <div>
              <label htmlFor="modal-acct-phone" className="flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                <Phone className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                Phone Number
              </label>
              <input
                id="modal-acct-phone"
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+91 98XXXXXXXX"
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>

            <div>
              <label htmlFor="modal-domain" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Working Domain / Industry
              </label>
              <input
                id="modal-domain"
                type="text"
                value={businessDomain}
                onChange={(e) => setBusinessDomain(e.target.value)}
                placeholder="e.g., Wholesale Textiles, Electronics, SaaS"
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>

            <div>
              <label htmlFor="modal-field" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Specific Field / Segment
              </label>
              <input
                id="modal-field"
                type="text"
                value={businessField}
                onChange={(e) => setBusinessField(e.target.value)}
                placeholder="e.g., Retail & B2B Distribution"
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="modal-products" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Key Products / Services
              </label>
              <input
                id="modal-products"
                type="text"
                value={primaryProducts}
                onChange={(e) => setPrimaryProducts(e.target.value)}
                placeholder="e.g., Cotton Fabrics, LED Lights, Consulting Packages"
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="modal-pricing" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Current Rates / Pricing Notes (for CEO Online Market Comparison)
              </label>
              <input
                id="modal-pricing"
                type="text"
                value={currentPricingNotes}
                onChange={(e) => setCurrentPricingNotes(e.target.value)}
                placeholder="e.g., ₹450/unit wholesale, ₹25,000/month service fee"
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-md hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {saving ? 'Saving...' : 'Save Business Details'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
