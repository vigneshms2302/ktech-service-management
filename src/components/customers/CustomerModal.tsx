import React, { useState, useEffect } from 'react';
import { User, X, AlertTriangle } from 'lucide-react';
import type { CustomerDuplicateCandidate } from '../../types/index.ts';
import { useToast } from '../../context/ToastContext.tsx';
import {
  autoCorrectName,
  autoCorrectPhone,
  autoCorrectEmail,
  autoCorrectCode,
  autoCorrectTitle,
  autoCorrectGeneralText,
  autoCorrectAddress,
  handleAutoCorrectKeyDown,
} from '../../utils/autoCorrect.ts';

interface CustomerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCustomerCreated: (customer: { id: string; customerCode: string; fullName: string; primaryPhone: string }) => void;
  onSelectExisting?: (customerId: string) => void;
  initialPhone?: string;
  initialName?: string;
  customerToEdit?: any;
  onCustomerUpdated?: (customer: any) => void;
}

export const CustomerModal: React.FC<CustomerModalProps> = ({
  isOpen,
  onClose,
  onCustomerCreated,
  onSelectExisting,
  initialPhone = '',
  initialName = '',
  customerToEdit,
  onCustomerUpdated,
}) => {
  const [fullName, setFullName] = useState(initialName);
  const [primaryPhone, setPrimaryPhone] = useState(initialPhone);
  const [secondaryPhone, setSecondaryPhone] = useState('');
  const [email, setEmail] = useState('');
  const [gstin, setGstin] = useState('');
  const [customerType, setCustomerType] = useState<'INDIVIDUAL' | 'COMMERCIAL'>('INDIVIDUAL');
  const [selectedTypeOption, setSelectedTypeOption] = useState('INDIVIDUAL');
  const [customCustomerType, setCustomCustomerType] = useState('');
  const [notes, setNotes] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('Coimbatore');
  const [state, setState] = useState('Tamil Nadu');
  const [pincode, setPincode] = useState('');

  const [duplicates, setDuplicates] = useState<CustomerDuplicateCandidate[]>([]);
  const [isCheckingDupes, setIsCheckingDupes] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [fullNameError, setFullNameError] = useState(false);
  const [phoneError, setPhoneError] = useState(false);
  const [emailError, setEmailError] = useState(false);
  const [gstinError, setGstinError] = useState(false);
  const { showError, showSuccess } = useToast();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (customerToEdit) {
        setFullName(customerToEdit.fullName || customerToEdit.full_name || '');
        setPrimaryPhone(customerToEdit.primaryPhone || customerToEdit.primary_phone || '');
        setSecondaryPhone(customerToEdit.secondaryPhone || customerToEdit.secondary_phone || '');
        setEmail(customerToEdit.email || '');
        setGstin(customerToEdit.gstin || '');
        const cType = customerToEdit.customerType || customerToEdit.customer_type || 'INDIVIDUAL';
        setCustomerType(cType === 'COMMERCIAL' || cType === 'BUSINESS' ? 'COMMERCIAL' : 'INDIVIDUAL');
        setSelectedTypeOption(cType === 'COMMERCIAL' || cType === 'BUSINESS' ? 'COMMERCIAL' : 'INDIVIDUAL');
        setNotes(customerToEdit.notes || '');
        const addr = customerToEdit.address || {};
        setAddressLine1(customerToEdit.addressLine1 || addr.addressLine1 || addr.address_line1 || '');
        setCity(customerToEdit.city || addr.city || 'Coimbatore');
        setState(customerToEdit.state || addr.state || 'Tamil Nadu');
        setPincode(customerToEdit.pincode || addr.pincode || '');
        setDuplicates([]);
        setError(null);
      } else {
        setFullName(initialName);
        setPrimaryPhone(initialPhone);
        setSecondaryPhone('');
        setEmail('');
        setGstin('');
        setNotes('');
        setAddressLine1('');
        setPincode('');
        setDuplicates([]);
        setError(null);
        if (initialPhone) {
          checkDupes(initialPhone, initialName, '');
        }
      }
    }
  }, [isOpen, initialPhone, initialName, customerToEdit]);

  const checkDupes = async (phone: string, name: string, mail: string) => {
    if (!phone && !mail && !name) return;
    if (phone.length < 5 && (!name || name.length < 3)) return;

    setIsCheckingDupes(true);
    try {
      if (window.electronAPI?.customers?.checkDuplicates) {
        const res = await window.electronAPI.customers.checkDuplicates({
          phone,
          fullName: name,
          email: mail,
        });
        if (res.success && res.data) {
          const rawData: any = res.data;
          const list = Array.isArray(rawData) ? rawData : (Array.isArray(rawData.candidates) ? rawData.candidates : []);
          setDuplicates(list);
        }
      }
    } finally {
      setIsCheckingDupes(false);
    }
  };

  const handlePhoneChange = (val: string) => {
    setPrimaryPhone(val);
    if (val.length >= 8) {
      checkDupes(val, fullName, email);
    } else {
      setDuplicates([]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFullNameError(false);
    setPhoneError(false);
    setEmailError(false);
    setGstinError(false);

    if (!fullName.trim()) {
      setFullNameError(true);
      setError('Customer full name is required');
      showError('Customer full name is required');
      const el = document.getElementById('customerFullNameInput');
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); (el as HTMLElement).focus(); }
      return;
    }
    const cleanDigits = primaryPhone.replace(/[^0-9]/g, '');
    if (!primaryPhone.trim() || cleanDigits.length < 10) {
      setPhoneError(true);
      setError('Valid 10-digit primary phone number is required');
      showError('Valid 10-digit primary phone number is required');
      const el = document.getElementById('customerPhoneInput');
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); (el as HTMLElement).focus(); }
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setEmailError(true);
      setError('Please enter a valid email format (e.g. client@gmail.com)');
      showError('Please enter a valid email format');
      const el = document.getElementById('customerEmailInput');
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); (el as HTMLElement).focus(); }
      return;
    }
    if (gstin.trim() && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/i.test(gstin.trim())) {
      setGstinError(true);
      setError('Please enter a valid 15-character GSTIN format (e.g. 33AAAAA0000A1Z5)');
      showError('Please enter a valid 15-character GSTIN format');
      const el = document.getElementById('customerGstinInput');
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); (el as HTMLElement).focus(); }
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      if (customerToEdit) {
        const custId = customerToEdit.id;
        let finalNotes = notes.trim();
        if (selectedTypeOption === 'OTHER' && customCustomerType.trim()) {
          finalNotes = finalNotes ? `[Category: ${customCustomerType.trim()}] ${finalNotes}` : `[Category: ${customCustomerType.trim()}]`;
        }

        const res = await (window.electronAPI as any)?.customers?.update({
          id: custId,
          customerId: custId,
          data: {
            fullName: fullName.trim(),
            primaryPhone: primaryPhone.trim(),
            secondaryPhone: secondaryPhone.trim() || null,
            email: email.trim() || null,
            gstin: gstin.trim() || null,
            customerType,
            notes: finalNotes || null,
            addressLine1: addressLine1.trim() || null,
            city: city.trim() || null,
            state: state.trim() || null,
            pincode: pincode.trim() || null,
          },
          fullName: fullName.trim(),
          primaryPhone: primaryPhone.trim(),
          secondaryPhone: secondaryPhone.trim() || null,
          email: email.trim() || null,
          gstin: gstin.trim() || null,
          customerType,
          notes: finalNotes || null,
        });

        if (res && res.success) {
          showSuccess('Customer details updated successfully!');
          if (onCustomerUpdated) {
            onCustomerUpdated({ id: custId, fullName: fullName.trim(), primaryPhone: primaryPhone.trim() });
          }
          onClose();
        } else {
          const err = res?.error || 'Failed to update customer record';
          setError(err);
          showError(err);
          if (res?.field === 'primaryPhone') {
            setPhoneError(true);
            const el = document.getElementById('customerPhoneInput');
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } else if (res?.field === 'email') {
            setEmailError(true);
            const el = document.getElementById('customerEmailInput');
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } else if (res?.field === 'gstin') {
            setGstinError(true);
            const el = document.getElementById('customerGstinInput');
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }
        return;
      }

      if (!window.electronAPI?.customers?.create) {
        setError('Customer API unavailable');
        showError('Customer API unavailable');
        return;
      }

      let finalNotes = notes.trim();
      if (selectedTypeOption === 'OTHER' && customCustomerType.trim()) {
        finalNotes = finalNotes ? `[Category: ${customCustomerType.trim()}] ${finalNotes}` : `[Category: ${customCustomerType.trim()}]`;
      } else if (selectedTypeOption === 'STUDENT' || selectedTypeOption === 'DEALER') {
        finalNotes = finalNotes ? `[Category: ${selectedTypeOption}] ${finalNotes}` : `[Category: ${selectedTypeOption}]`;
      }

      const res = await window.electronAPI.customers.create({
        fullName: fullName.trim(),
        primaryPhone: primaryPhone.trim(),
        secondaryPhone: secondaryPhone.trim() || undefined,
        email: email.trim() || undefined,
        gstin: gstin.trim() || undefined,
        customerType,
        notes: finalNotes || undefined,
        addressLine1: addressLine1.trim() || undefined,
        city: city.trim() || undefined,
        state: state.trim() || undefined,
        pincode: pincode.trim() || undefined,
      });

      if (res.success && res.data) {
        showSuccess('Customer registered successfully!');
        onCustomerCreated(res.data);
        onClose();
      } else {
        const err = res?.error || 'Failed to create customer';
        setError(err);
        showError(err);
        if (res?.field === 'primaryPhone') {
          setPhoneError(true);
          const el = document.getElementById('customerPhoneInput');
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else if (res?.field === 'email') {
          setEmailError(true);
          const el = document.getElementById('customerEmailInput');
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else if (res?.field === 'gstin') {
          setGstinError(true);
          const el = document.getElementById('customerGstinInput');
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/75 flex items-end sm:items-center justify-center z-[1000] p-2 sm:p-5 overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-modal-title"
    >
      <div
        className="card w-full max-w-[560px] max-h-[92dvh] flex flex-col bg-[var(--bg-surface)] p-4 sm:p-6 shadow-2xl overflow-hidden rounded-xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-[var(--border-color)] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <User size={18} color="var(--brand-primary)" className="shrink-0" />
            <h2 id="customer-modal-title" className="font-bold text-base m-0 truncate text-[var(--text-main)]">
              {customerToEdit ? 'Edit Customer Details' : 'Add New Customer'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customer form"
            className="p-2 -mr-1.5 rounded-lg bg-transparent border-none text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer flex items-center justify-center shrink-0"
            style={{ minWidth: '40px', minHeight: '40px' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Live Duplicate Warning Banner */}
        {duplicates.length > 0 && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '6px',
              backgroundColor: 'rgba(245, 158, 11, 0.15)',
              border: '1px solid var(--color-warning)',
              color: 'var(--text-main)',
              fontSize: '12px',
              marginBottom: '12px',
              flexShrink: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, color: 'var(--color-warning)', marginBottom: '4px' }}>
              <AlertTriangle size={14} />
              <span>Possible Existing Customer Found ({duplicates.length} match)</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {duplicates.map((dup) => (
                <div
                  key={dup.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[var(--bg-app)] p-2 rounded"
                >
                  <div className="text-xs break-words">
                    <strong>{dup.fullName}</strong> — {dup.primaryPhone} ({dup.customerCode})
                  </div>
                  {onSelectExisting && (
                    <button
                      type="button"
                      className="btn btn-primary w-full sm:w-auto justify-center"
                      onClick={() => {
                        onSelectExisting(dup.id);
                        onClose();
                      }}
                      style={{ padding: '4px 10px', fontSize: '11px', minHeight: '34px' }}
                    >
                      Use This Customer
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            style={{
              padding: '8px 12px',
              borderRadius: '6px',
              backgroundColor: 'var(--color-danger-bg)',
              color: 'var(--color-danger)',
              fontSize: '12px',
              marginBottom: '12px',
              flexShrink: 0,
            }}
          >
            {error}
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 flex flex-col gap-3.5 pr-1 overscroll-contain">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="customerFullNameInput" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                FULL NAME *
              </label>
              <input
                id="customerFullNameInput"
                name="fullName"
                type="text"
                autoComplete="name"
                enterKeyHint="next"
                className={`input-field ${fullNameError ? 'input-error' : ''}`}
                value={fullName}
                onChange={(e) => {
                  if (e.target.value.trim()) setFullNameError(false);
                  setFullName(e.target.value);
                  checkDupes(primaryPhone, e.target.value, email);
                }}
                onKeyDown={(e) => handleAutoCorrectKeyDown(e, fullName, (v) => {
                  setFullName(v);
                  checkDupes(primaryPhone, v, email);
                })}
                onBlur={() => setFullName(autoCorrectName(fullName))}
                placeholder="e.g. Senthil Kumar"
                spellCheck={true}
                autoCorrect="on"
                required
              />
            </div>

            <div>
              <label htmlFor="customerPhoneInput" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                PRIMARY PHONE NUMBER *
                {isCheckingDupes && <span className="text-[10px] text-[var(--text-dim)] font-normal"> (checking...)</span>}
              </label>
              <input
                id="customerPhoneInput"
                name="primaryPhone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                enterKeyHint="next"
                className={`input-field ${phoneError ? 'input-error' : ''}`}
                value={primaryPhone}
                onChange={(e) => { handlePhoneChange(e.target.value); if (e.target.value.trim()) setPhoneError(false); }}
                onBlur={() => setPrimaryPhone(autoCorrectPhone(primaryPhone))}
                placeholder="e.g. 98430 11223"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="customerSecondaryPhoneInput" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                SECONDARY / WHATSAPP PHONE
              </label>
              <input
                id="customerSecondaryPhoneInput"
                name="secondaryPhone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                enterKeyHint="next"
                className="input-field"
                value={secondaryPhone}
                onChange={(e) => setSecondaryPhone(e.target.value)}
                onBlur={() => setSecondaryPhone(autoCorrectPhone(secondaryPhone))}
                placeholder="Optional secondary contact"
              />
            </div>

            <div>
              <label htmlFor="customerEmailInput" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                EMAIL ADDRESS
              </label>
              <input
                id="customerEmailInput"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                enterKeyHint="next"
                className={`input-field ${emailError ? 'input-error' : ''}`}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setEmailError(false);
                  checkDupes(primaryPhone, fullName, e.target.value);
                }}
                onBlur={() => setEmail(autoCorrectEmail(email))}
                placeholder="client@gmail.com"
                spellCheck={false}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="customerTypeSelect" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                CUSTOMER TYPE
              </label>
              <select
                id="customerTypeSelect"
                name="customerType"
                className="input-field"
                value={selectedTypeOption}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedTypeOption(val);
                  if (val === 'COMMERCIAL') {
                    setCustomerType('COMMERCIAL');
                  } else {
                    setCustomerType('INDIVIDUAL');
                  }
                }}
              >
                <option value="INDIVIDUAL">Individual / Retail</option>
                <option value="COMMERCIAL">Corporate / Business Client</option>
                <option value="STUDENT">Student / Academic</option>
                <option value="DEALER">Dealer / Reseller</option>
                <option value="OTHER">Other (Type Custom Category...)</option>
              </select>

              {selectedTypeOption === 'OTHER' && (
                <input
                  type="text"
                  name="customCustomerType"
                  className="input-field mt-1.5"
                  placeholder="e.g. Government, VIP Client, AMC Partner"
                  value={customCustomerType}
                  onChange={(e) => setCustomCustomerType(e.target.value)}
                  onKeyDown={(e) => handleAutoCorrectKeyDown(e, customCustomerType, setCustomCustomerType)}
                  onBlur={() => setCustomCustomerType(autoCorrectTitle(customCustomerType))}
                  spellCheck={true}
                  autoCorrect="on"
                  autoFocus
                />
              )}
            </div>

            <div>
              <label htmlFor="customerGstinInput" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                GSTIN (IF APPLICABLE)
              </label>
              <input
                id="customerGstinInput"
                name="gstin"
                type="text"
                autoCapitalize="characters"
                spellCheck={false}
                className={`input-field ${gstinError ? 'input-error' : ''}`}
                value={gstin}
                onChange={(e) => {
                  setGstin(e.target.value);
                  setGstinError(false);
                }}
                onBlur={() => setGstin(autoCorrectCode(gstin))}
                placeholder="33AAAAA0000A1Z5"
              />
            </div>
          </div>

          {/* Address */}
          <div>
            <label htmlFor="customerAddressInput" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
              STREET ADDRESS
            </label>
            <input
              id="customerAddressInput"
              name="addressLine1"
              type="text"
              autoComplete="street-address"
              className="input-field"
              value={addressLine1}
              onChange={(e) => setAddressLine1(e.target.value)}
              onKeyDown={(e) => handleAutoCorrectKeyDown(e, addressLine1, setAddressLine1)}
              onBlur={() => setAddressLine1(autoCorrectAddress(addressLine1))}
              placeholder="Door No, Street Name, Area"
              spellCheck={true}
              autoCorrect="on"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="customerCityInput" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                CITY
              </label>
              <input
                id="customerCityInput"
                name="city"
                type="text"
                autoComplete="address-level2"
                className="input-field"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                onKeyDown={(e) => handleAutoCorrectKeyDown(e, city, setCity)}
                onBlur={() => setCity(autoCorrectAddress(city))}
                spellCheck={true}
                autoCorrect="on"
              />
            </div>

            <div>
              <label htmlFor="customerStateInput" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                STATE
              </label>
              <input
                id="customerStateInput"
                name="state"
                type="text"
                autoComplete="address-level1"
                className="input-field"
                value={state}
                onChange={(e) => setState(e.target.value)}
                onKeyDown={(e) => handleAutoCorrectKeyDown(e, state, setState)}
                onBlur={() => setState(autoCorrectAddress(state))}
                spellCheck={true}
                autoCorrect="on"
              />
            </div>

            <div>
              <label htmlFor="customerPincodeInput" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                PINCODE
              </label>
              <input
                id="customerPincodeInput"
                name="pincode"
                type="text"
                inputMode="numeric"
                autoComplete="postal-code"
                enterKeyHint="next"
                className="input-field"
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                onBlur={() => setPincode(autoCorrectCode(pincode))}
                placeholder="641001"
              />
            </div>
          </div>

          <div>
            <label htmlFor="customerNotesInput" className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
              INTERNAL RECEPTION NOTES
            </label>
            <textarea
              id="customerNotesInput"
              name="notes"
              className="input-field"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onKeyDown={(e) => handleAutoCorrectKeyDown(e, notes, setNotes)}
              onBlur={() => setNotes(autoCorrectGeneralText(notes))}
              placeholder="Special instructions, referral info, VIP preferences..."
              spellCheck={true}
              autoCorrect="on"
            />
          </div>

          {/* Footer Actions */}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 mt-2 pt-3 border-t border-[var(--border-color)] shrink-0">
            <button
              type="button"
              className="btn btn-secondary w-full sm:w-auto justify-center"
              onClick={onClose}
              style={{ minHeight: '44px' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary w-full sm:w-auto justify-center font-semibold"
              disabled={isLoading}
              style={{ minHeight: '44px' }}
            >
              {isLoading ? (customerToEdit ? 'Saving Changes...' : 'Creating Record...') : (customerToEdit ? 'Save Changes' : 'Save & Continue')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
