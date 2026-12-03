import React, { useState, useEffect } from 'react';
import { Laptop, Monitor, Smartphone, Wrench, X, AlertTriangle, Lock } from 'lucide-react';
import type { DeviceDuplicateCandidate } from '../../types/index.ts';
import { useToast } from '../../context/ToastContext.tsx';
import {
  autoCorrectBrand,
  autoCorrectModel,
  autoCorrectSpecs,
  autoCorrectCode,
  autoCorrectTitle,
  handleAutoCorrectKeyDown,
} from '../../utils/autoCorrect.ts';

type SimpleCategory = 'LAPTOP' | 'COMPUTER' | 'MOBILE' | 'OTHER';

const SIMPLE_CATEGORIES: Array<{ id: SimpleCategory; label: string; icon: React.ReactNode; desc: string }> = [
  { id: 'LAPTOP', label: 'Laptop', icon: <Laptop size={20} />, desc: 'MacBook, Windows Laptop, Chromebook' },
  { id: 'COMPUTER', label: 'Computer', icon: <Monitor size={20} />, desc: 'Desktop PC, Assembled, All-in-One' },
  { id: 'MOBILE', label: 'Mobile', icon: <Smartphone size={20} />, desc: 'iPhone, Android Smartphone, Feature Phone' },
  { id: 'OTHER', label: 'Other', icon: <Wrench size={20} />, desc: 'Printer, Tablet, TV, Gaming Console, etc.' },
];

const BRAND_SUGGESTIONS: Record<SimpleCategory, string[]> = {
  LAPTOP: ['Dell', 'HP', 'Lenovo', 'Asus', 'Acer', 'Apple', 'MSI'],
  COMPUTER: ['Custom / Assembled', 'Dell', 'HP', 'Lenovo', 'Apple (iMac/Mini)', 'Asus'],
  MOBILE: ['Apple iPhone', 'Samsung', 'OnePlus', 'Xiaomi / Redmi', 'Vivo', 'Oppo', 'Realme', 'Pixel'],
  OTHER: ['Epson', 'Canon', 'HP', 'Sony', 'Apple iPad', 'Samsung Tablet', 'LG'],
};

interface EquipmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  customerId: string;
  customerName?: string;
  onEquipmentCreated: (device: { id: string; customerId: string; equipmentType: string; brand: string; modelName: string; serialNumber?: string }) => void;
  onSelectExisting?: (deviceId: string) => void;
}

export const EquipmentModal: React.FC<EquipmentModalProps> = ({
  isOpen,
  onClose,
  customerId,
  customerName,
  onEquipmentCreated,
  onSelectExisting,
}) => {
  const [category, setCategory] = useState<SimpleCategory>('LAPTOP');
  const [customDeviceType, setCustomDeviceType] = useState('');
  const [brand, setBrand] = useState('');
  const [modelName, setModelName] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [colorFinish, setColorFinish] = useState('');
  const [specsSummary, setSpecsSummary] = useState('');
  const [securityPasscode, setSecurityPasscode] = useState('');

  const [duplicates, setDuplicates] = useState<DeviceDuplicateCandidate[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [brandError, setBrandError] = useState(false);
  const [modelError, setModelError] = useState(false);
  const [serialError, setSerialError] = useState(false);
  const { showError, showSuccess } = useToast();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCategory('LAPTOP');
      setCustomDeviceType('');
      setBrand('');
      setModelName('');
      setSerialNumber('');
      setColorFinish('');
      setSpecsSummary('');
      setSecurityPasscode('');
      setDuplicates([]);
      setError(null);
    }
  }, [isOpen]);

  const checkDuplicates = async (ser: string, b: string, m: string) => {
    if (!customerId) return;
    if (!ser && (!b || !m)) return;

    try {
      if (window.electronAPI?.devices?.checkDuplicates) {
        const res = await window.electronAPI.devices.checkDuplicates({
          customerId,
          serialNumber: ser,
          brand: b,
          modelName: m,
        });
        if (res.success && res.data) {
          setDuplicates(res.data);
        }
      }
    } catch {
      // Non-blocking
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brand.trim()) {
      setBrandError(true);
      setError('Brand / Manufacturer is required (e.g. Dell, HP, Samsung, Apple)');
      showError('Brand / Manufacturer is required');
      const el = document.getElementById('equipmentBrandInput');
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); (el as HTMLElement).focus(); }
      return;
    }
    if (!modelName.trim()) {
      setModelError(true);
      setError('Model name / number is required (e.g. Inspiron 15, Galaxy S23, iPhone 14)');
      showError('Model name / number is required');
      const el = document.getElementById('equipmentModelInput');
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); (el as HTMLElement).focus(); }
      return;
    }
    if (category === 'OTHER' && !customDeviceType.trim()) {
      setError('Please specify the custom device type (e.g. Printer, Tablet, iPad, etc.)');
      return;
    }

    const finalEquipmentType = category === 'OTHER'
      ? customDeviceType.trim()
      : category === 'LAPTOP' ? 'Laptop'
      : category === 'COMPUTER' ? 'Computer'
      : 'Mobile';

    setIsLoading(true);
    setError(null);
    try {
      if (!window.electronAPI?.devices?.create) {
        setError('Electron device API unavailable');
        return;
      }

      const res = await window.electronAPI.devices.create({
        customerId,
        equipmentType: finalEquipmentType,
        brand: brand.trim(),
        modelName: modelName.trim(),
        serialNumber: serialNumber.trim() || undefined,
        colorFinish: colorFinish.trim() || undefined,
        specsSummary: specsSummary.trim() || undefined,
        securityPasscode: securityPasscode.trim() || undefined,
      });

      if (res.success && res.data) {
        showSuccess('Equipment registered successfully!');
        onEquipmentCreated(res.data);
        onClose();
      } else {
        const err = res.error || 'Failed to create equipment record';
        setError(err);
        showError(err);
        if (res.field === 'serialNumber') {
          setSerialError(true);
          const el = document.getElementById('equipmentSerialInput');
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
      aria-labelledby="equipment-modal-title"
    >
      <div
        className="card w-full max-w-[560px] max-h-[92dvh] flex flex-col bg-[var(--bg-surface)] p-4 sm:p-6 shadow-2xl overflow-hidden rounded-xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-[var(--border-color)] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-md bg-sky-500/15 text-[var(--brand-primary)] flex items-center justify-center shrink-0">
              <Laptop size={18} />
            </div>
            <div className="min-w-0">
              <h2 id="equipment-modal-title" className="font-bold text-sm sm:text-base m-0 truncate text-[var(--text-main)]">
                Register Equipment
              </h2>
              {customerName && (
                <div className="text-[11px] text-[var(--text-muted)] truncate">Customer: {customerName}</div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close equipment form"
            className="p-2 -mr-1.5 rounded-lg bg-transparent border-none text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer flex items-center justify-center shrink-0"
            style={{ minWidth: '40px', minHeight: '40px' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Duplicate Equipment Warning */}
        {duplicates.length > 0 && (
          <div
            style={{
              padding: '8px 12px',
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
              <AlertTriangle size={13} />
              <span>Customer already has similar equipment registered:</span>
            </div>
            {duplicates.map((dup) => (
              <div key={dup.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[var(--bg-app)] p-2 rounded mt-1">
                <span className="text-xs break-words"><strong>{dup.brand} {dup.modelName}</strong> ({dup.equipmentType}) {dup.serialNumber ? `SN: ${dup.serialNumber}` : ''}</span>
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
                    Select This
                  </button>
                )}
              </div>
            ))}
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

        <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 flex flex-col gap-3.5 pr-1 overscroll-contain">
          {/* 1. Category Selection Chips */}
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px', letterSpacing: '0.03em' }}>
              EQUIPMENT TYPE *
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SIMPLE_CATEGORIES.map((cat) => {
                const isSelected = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setCategory(cat.id);
                      if (cat.id !== 'OTHER') {
                        setCustomDeviceType('');
                      }
                    }}
                    style={{
                      padding: '10px 6px',
                      borderRadius: '8px',
                      border: isSelected ? '2px solid var(--brand-primary)' : '1px solid var(--border-color)',
                      backgroundColor: isSelected ? 'rgba(2, 132, 199, 0.12)' : 'var(--bg-app)',
                      color: isSelected ? 'var(--brand-primary)' : 'var(--text-main)',
                      fontWeight: isSelected ? 700 : 500,
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '4px',
                      transition: 'all 0.12s ease',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ color: isSelected ? 'var(--brand-primary)' : 'var(--text-dim)' }}>
                      {cat.icon}
                    </div>
                    <span style={{ fontSize: '12px' }}>{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* If OTHER is selected, show custom device type input */}
          {category === 'OTHER' && (
            <div style={{ backgroundColor: 'rgba(2, 132, 199, 0.06)', padding: '10px 12px', borderRadius: '6px', border: '1px solid rgba(2, 132, 199, 0.2)' }}>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--brand-primary)', marginBottom: '4px' }}>
                SPECIFY CUSTOM DEVICE TYPE *
              </label>
              <input
                type="text"
                className="input-field"
                value={customDeviceType}
                onChange={(e) => setCustomDeviceType(e.target.value)}
                onKeyDown={(e) => handleAutoCorrectKeyDown(e, customDeviceType, setCustomDeviceType)}
                onBlur={() => setCustomDeviceType(autoCorrectTitle(customDeviceType))}
                placeholder="e.g. Printer, Tablet, iPad, Smart TV, Audio Receiver, Gaming Console..."
                spellCheck={true}
                autoCorrect="on"
                required
                autoFocus
              />
            </div>
          )}

          {/* 2. Brand & Model */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                BRAND / MAKE *
              </label>
              <input
                id="equipmentBrandInput"
                type="text"
                className={`input-field ${brandError ? 'input-error' : ''}`}
                value={brand}
                onChange={(e) => {
                  if (e.target.value.trim()) setBrandError(false);
                  setBrand(e.target.value);
                  checkDuplicates(serialNumber, e.target.value, modelName);
                }}
                onKeyDown={(e) => handleAutoCorrectKeyDown(e, brand, (v) => {
                  setBrand(v);
                  checkDuplicates(serialNumber, v, modelName);
                })}
                onBlur={() => {
                  const b = autoCorrectBrand(brand);
                  setBrand(b);
                  checkDuplicates(serialNumber, b, modelName);
                }}
                placeholder={category === 'MOBILE' ? 'e.g. Apple, Samsung, OnePlus' : 'e.g. Dell, HP, Lenovo, Apple'}
                spellCheck={true}
                autoCorrect="on"
                required
              />
              {/* Quick Brand Suggestions */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                {BRAND_SUGGESTIONS[category].slice(0, 4).map((b) => (
                  <span
                    key={b}
                    onClick={() => {
                      setBrand(b);
                      checkDuplicates(serialNumber, b, modelName);
                    }}
                    style={{
                      fontSize: '10px',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      backgroundColor: 'var(--bg-app)',
                      border: '1px solid var(--border-color)',
                      color: 'var(--text-dim)',
                      cursor: 'pointer',
                    }}
                  >
                    +{b}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                MODEL NAME / NUMBER *
              </label>
              <input
                id="equipmentModelInput"
                type="text"
                className={`input-field ${modelError ? 'input-error' : ''}`}
                value={modelName}
                onChange={(e) => {
                  if (e.target.value.trim()) setModelError(false);
                  setModelName(e.target.value);
                  checkDuplicates(serialNumber, brand, e.target.value);
                }}
                onKeyDown={(e) => handleAutoCorrectKeyDown(e, modelName, (v) => {
                  setModelName(v);
                  checkDuplicates(serialNumber, brand, v);
                })}
                onBlur={() => {
                  const m = autoCorrectModel(modelName);
                  setModelName(m);
                  checkDuplicates(serialNumber, brand, m);
                }}
                placeholder={category === 'MOBILE' ? 'e.g. iPhone 14, Galaxy S23' : category === 'LAPTOP' ? 'e.g. Inspiron 15 3520' : 'e.g. Pavilion Gaming, OptiPlex'}
                spellCheck={true}
                autoCorrect="on"
                required
              />
            </div>
          </div>

          {/* 3. Serial / IMEI & Color */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                {category === 'MOBILE' ? 'IMEI / SERIAL NUMBER' : 'SERIAL NUMBER / SERVICE TAG'}
              </label>
              <input
                id="equipmentSerialInput"
                type="text"
                className={`input-field ${serialError ? 'input-error' : ''}`}
                value={serialNumber}
                onChange={(e) => {
                  setSerialNumber(e.target.value);
                  setSerialError(false);
                  checkDuplicates(e.target.value, brand, modelName);
                }}
                onBlur={() => {
                  const s = autoCorrectCode(serialNumber);
                  setSerialNumber(s);
                  checkDuplicates(s, brand, modelName);
                }}
                placeholder={category === 'MOBILE' ? 'e.g. 356789012345678' : 'e.g. PF39AB12, 8CG1234XYZ'}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                COLOR / FINISH
              </label>
              <input
                type="text"
                className="input-field"
                value={colorFinish}
                onChange={(e) => setColorFinish(e.target.value)}
                onKeyDown={(e) => handleAutoCorrectKeyDown(e, colorFinish, setColorFinish)}
                onBlur={() => setColorFinish(autoCorrectTitle(colorFinish))}
                placeholder="e.g. Black, Silver, Space Grey, Blue"
                spellCheck={true}
                autoCorrect="on"
              />
            </div>
          </div>

          {/* 4. Specs Summary */}
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
              HARDWARE / STORAGE SPECS (OPTIONAL)
            </label>
            <input
              type="text"
              className="input-field"
              value={specsSummary}
              onChange={(e) => setSpecsSummary(e.target.value)}
              onKeyDown={(e) => handleAutoCorrectKeyDown(e, specsSummary, setSpecsSummary)}
              onBlur={() => setSpecsSummary(autoCorrectSpecs(specsSummary))}
              placeholder={category === 'MOBILE' ? 'e.g. 128GB, 8GB RAM' : 'e.g. Core i5, 16GB RAM, 512GB SSD'}
              spellCheck={true}
              autoCorrect="on"
            />
          </div>

          {/* 5. Device Lock Passcode / PIN */}
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Lock size={12} color="var(--color-warning)" />
                DEVICE PIN / SCREEN LOCK PASSCODE (OPTIONAL - ENCRYPTED IN VAULT)
              </span>
            </label>
            <input
              type="text"
              className="input-field"
              value={securityPasscode}
              onChange={(e) => setSecurityPasscode(e.target.value)}
              placeholder="e.g. 1234, pattern: L-shape, user@2026"
            />
          </div>

          {/* Form Actions */}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 mt-1.5 pt-3 border-t border-[var(--border-color)] shrink-0">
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
              {isLoading ? 'Saving Equipment...' : 'Register Equipment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
