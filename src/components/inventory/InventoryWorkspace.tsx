import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Search,
  AlertTriangle,
  Wrench,
  Truck,
  Boxes,
} from 'lucide-react';
import {
  autoCorrectHardwareText,
  autoCorrectTitle,
  handleAutoCorrectKeyDown,
} from '../../utils/autoCorrect.ts';

interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  categoryId: string;
  categoryName: string;
  categoryCode: string;
  itemType: string;
  serialNumber?: string | null;
  costPrice: number;
  sellingPrice: number;
  hsnCode?: string | null;
  taxRate: number;
  quantityOnHand: number;
  minReorderLevel: number;
  locationName?: string | null;
  supplierName?: string | null;
  salvageCode?: string | null;
  isLowStock: boolean;
  createdAt: string;
}

export const InventoryWorkspace: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'items' | 'salvage' | 'suppliers' | 'history'>('items');
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [locations, setLocations] = useState<Array<{ id: string; name: string }>>([]);
  const [suppliers, setSuppliers] = useState<Array<{ id: string; company_name: string; phone?: string; item_count: number }>>([]);
  const [salvageList, setSalvageList] = useState<Array<Record<string, unknown>>>([]);
  const [metrics, setMetrics] = useState({
    totalItems: 0,
    totalUnits: 0,
    totalValuation: 0,
    lowStockCount: 0,
    salvagePartsCount: 0,
  });

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedItemType, setSelectedItemType] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [selectedItemForAdjust, setSelectedItemForAdjust] = useState<InventoryItem | null>(null);
  const [adjustDelta, setAdjustDelta] = useState<number>(1);
  const [adjustType, setAdjustType] = useState<'PURCHASE_IN' | 'JOB_CONSUMPTION' | 'DIRECT_SALE' | 'DEFECTIVE_SCRAP' | 'INVENTORY_AUDIT_ADJUSTMENT'>('PURCHASE_IN');
  const [adjustNotes, setAdjustNotes] = useState('');

  // Salvage Modals
  const [showSalvageIntakeModal, setShowSalvageIntakeModal] = useState(false);
  const [showHarvestModal, setShowHarvestModal] = useState(false);
  const [selectedSalvageDevice, setSelectedSalvageDevice] = useState<Record<string, unknown> | null>(null);

  // New Item Form State
  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('');
  const [customCategoryName, setCustomCategoryName] = useState('');
  const [newItemType, setNewItemType] = useState('NEW_SPARE_PART');
  const [customItemType, setCustomItemType] = useState('');
  const [newItemSerial, setNewItemSerial] = useState('');
  const [newItemCost, setNewItemCost] = useState<number>(0);
  const [newItemPrice, setNewItemPrice] = useState<number>(0);
  const [newItemQty, setNewItemQty] = useState<number>(1);
  const [newItemMinStock, setNewItemMinStock] = useState<number>(2);
  const [newItemLocation, setNewItemLocation] = useState('');
  const [newItemSupplier, setNewItemSupplier] = useState('');
  const [newItemHsn, setNewItemHsn] = useState('');

  // Salvage Intake Form State
  const [salvBrand, setSalvBrand] = useState('');
  const [salvModel, setSalvModel] = useState('');
  const [salvEqType, setSalvEqType] = useState('LAPTOP');
  const [customSalvEqType, setCustomSalvEqType] = useState('');
  const [salvSerial, setSalvSerial] = useState('');
  const [salvAcqType, setSalvAcqType] = useState('CUSTOMER_SCRAP_DONATION');
  const [customSalvAcqType, setCustomSalvAcqType] = useState('');
  const [salvCost, setSalvCost] = useState<number>(0);
  const [salvNotes, setSalvNotes] = useState('');

  // Salvage Harvest State
  const [harvestPartName, setHarvestPartName] = useState('');
  const [harvestCatId, setHarvestCatId] = useState('');
  const [harvestCondition, setHarvestCondition] = useState('GRADE_A_WORKING');
  const [customHarvestCondition, setCustomHarvestCondition] = useState('');
  const [harvestValue, setHarvestValue] = useState<number>(500);

  const fetchInventory = useCallback(async () => {
    setIsLoading(true);
    try {
      if (window.electronAPI?.inventory?.list) {
        const res = await window.electronAPI.inventory.list({
          search: searchQuery.trim() || undefined,
          categoryId: selectedCategory || undefined,
          itemType: selectedItemType || undefined,
          lowStockOnly: lowStockOnly || undefined,
        });

        if (res.success && res.data) {
          const itemsList = Array.isArray(res.data.items)
            ? res.data.items
            : Array.isArray(res.data)
            ? res.data
            : [];
          setItems(itemsList as InventoryItem[]);
          if (res.data.metrics) setMetrics(res.data.metrics);
        }
      }

      if (window.electronAPI?.inventory?.listCategories) {
        const cRes = await window.electronAPI.inventory.listCategories();
        if (cRes.success && cRes.data) setCategories(cRes.data);
      }

      if (window.electronAPI?.inventory?.listLocations) {
        const lRes = await window.electronAPI.inventory.listLocations();
        if (lRes.success && lRes.data) setLocations(lRes.data);
      }

      if (window.electronAPI?.inventory?.listSuppliers) {
        const sRes = await window.electronAPI.inventory.listSuppliers();
        if (sRes.success && sRes.data) setSuppliers(sRes.data);
      }

      if (window.electronAPI?.salvage?.list) {
        const salvRes = await window.electronAPI.salvage.list();
        if (salvRes.success && salvRes.data) setSalvageList(salvRes.data);
      }
    } catch (err) {
      console.error('Failed to load inventory:', err);
    } finally {
      setIsLoading(false);
    }
  }, [searchQuery, selectedCategory, selectedItemType, lowStockOnly]);

  useEffect(() => {
    fetchInventory();
  }, [fetchInventory]);

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim() || !newItemCategory) {
      alert('Please fill in Item Name and Category');
      return;
    }

    const catId = newItemCategory === 'OTHER_CUSTOM' ? (categories[0]?.id || 'CAT_RAM') : newItemCategory;
    const finalName = newItemCategory === 'OTHER_CUSTOM' && customCategoryName.trim() 
      ? `[${customCategoryName.trim()}] ${newItemName.trim()}` 
      : newItemName.trim();
    const finalType = newItemType === 'OTHER' && customItemType.trim() 
      ? customItemType.trim() 
      : newItemType;

    try {
      if (!window.electronAPI?.inventory?.create) return;
      const res = await window.electronAPI.inventory.create({
        name: finalName,
        categoryId: catId,
        itemType: finalType,
        serialNumber: newItemSerial.trim() || undefined,
        costPrice: newItemCost,
        sellingPrice: newItemPrice,
        initialQuantity: newItemQty,
        minReorderLevel: newItemMinStock,
        locationId: newItemLocation || undefined,
        supplierId: newItemSupplier || undefined,
        hsnCode: newItemHsn.trim() || undefined,
      });

      if (res.success) {
        setShowAddModal(false);
        setNewItemName('');
        setCustomCategoryName('');
        setCustomItemType('');
        setNewItemCost(0);
        setNewItemPrice(0);
        setNewItemQty(1);
        fetchInventory();
      } else {
        alert(res.error || 'Failed to create item');
      }
    } catch (err: unknown) {
      alert((err as Error).message);
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemForAdjust || adjustDelta === 0) return;

    try {
      if (!window.electronAPI?.inventory?.adjustStock) return;
      const res = await window.electronAPI.inventory.adjustStock({
        itemId: selectedItemForAdjust.id,
        transactionType: adjustType,
        quantityDelta: adjustDelta,
        notes: adjustNotes.trim() || undefined,
      });

      if (res.success) {
        setShowAdjustModal(false);
        setSelectedItemForAdjust(null);
        setAdjustNotes('');
        fetchInventory();
      } else {
        alert(res.error || 'Failed to adjust stock');
      }
    } catch (err: unknown) {
      alert((err as Error).message);
    }
  };

  const handleSalvageIntake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!salvBrand.trim() || !salvModel.trim()) return;

    const finalEqType = salvEqType === 'OTHER' && customSalvEqType.trim() ? customSalvEqType.trim() : salvEqType;
    const finalAcqType = salvAcqType === 'OTHER' && customSalvAcqType.trim() ? customSalvAcqType.trim() : salvAcqType;

    try {
      if (!window.electronAPI?.salvage?.intake) return;
      const res = await window.electronAPI.salvage.intake({
        brand: salvBrand.trim(),
        modelName: salvModel.trim(),
        equipmentType: finalEqType,
        serialNumber: salvSerial.trim() || undefined,
        acquisitionType: finalAcqType,
        acquisitionCost: salvCost,
        notes: salvNotes.trim() || undefined,
      });

      if (res.success) {
        setShowSalvageIntakeModal(false);
        setSalvBrand('');
        setSalvModel('');
        setCustomSalvEqType('');
        setCustomSalvAcqType('');
        fetchInventory();
      } else {
        alert(res.error || 'Failed to intake salvage unit');
      }
    } catch (err: unknown) {
      alert((err as Error).message);
    }
  };

  const handleHarvestComponents = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSalvageDevice || !harvestPartName.trim() || !harvestCatId) return;

    try {
      if (!window.electronAPI?.salvage?.harvestComponents) return;
      const finalCondition = (harvestCondition === 'OTHER' && customHarvestCondition.trim())
        ? customHarvestCondition.trim()
        : harvestCondition;

      const res = await window.electronAPI.salvage.harvestComponents({
        salvageDeviceId: selectedSalvageDevice.id as string,
        harvestedParts: [
          {
            partName: harvestPartName.trim(),
            categoryId: harvestCatId,
            testedCondition: finalCondition,
            estimatedValue: harvestValue,
            sellingPrice: harvestValue * 1.5,
          },
        ],
      });

      if (res.success) {
        setShowHarvestModal(false);
        setHarvestPartName('');
        setCustomHarvestCondition('');
        setSelectedSalvageDevice(null);
        alert('Harvested component successfully logged and added to active inventory!');
        fetchInventory();
      } else {
        alert(res.error || 'Failed to harvest component');
      }
    } catch (err: unknown) {
      alert((err as Error).message);
    }
  };

  return (
    <div className="w-full flex flex-col gap-4 pb-6">
      {/* Top Metrics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-color)]">
          <div className="text-[10px] text-[var(--text-dim)] font-semibold uppercase tracking-wider">Active SKUs</div>
          <div className="text-lg sm:text-xl font-extrabold text-[var(--text-main)] mt-1">
            {metrics.totalItems} <span className="text-[11px] font-normal text-[var(--text-muted)]">({metrics.totalUnits} pcs)</span>
          </div>
        </div>

        <div className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-color)]">
          <div className="text-[10px] text-[var(--text-dim)] font-semibold uppercase tracking-wider">Stock Valuation</div>
          <div className="text-lg sm:text-xl font-extrabold text-[var(--color-success)] mt-1 font-mono">
            ₹{metrics.totalValuation.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
          </div>
        </div>

        <div
          onClick={() => setLowStockOnly(!lowStockOnly)}
          className={`p-3 rounded-lg border cursor-pointer transition-colors ${
            metrics.lowStockCount > 0
              ? 'bg-red-500/10 border-red-500/40'
              : 'bg-[var(--bg-card)] border-[var(--border-color)]'
          }`}
        >
          <div className={`text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1 ${
            metrics.lowStockCount > 0 ? 'text-red-400' : 'text-[var(--text-dim)]'
          }`}>
            <AlertTriangle size={12} /> Low Stock Alert
          </div>
          <div className={`text-lg sm:text-xl font-extrabold mt-1 ${
            metrics.lowStockCount > 0 ? 'text-red-400' : 'text-[var(--text-main)]'
          }`}>
            {metrics.lowStockCount} <span className="text-[10px] font-normal">{lowStockOnly ? '(Active)' : '(Tap)'}</span>
          </div>
        </div>

        <div className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-color)]">
          <div className="text-[10px] text-[var(--text-dim)] font-semibold uppercase tracking-wider">Salvaged Units</div>
          <div className="text-lg sm:text-xl font-extrabold text-orange-400 mt-1">
            {metrics.salvagePartsCount} <span className="text-[11px] font-normal text-[var(--text-muted)]">harvested</span>
          </div>
        </div>
      </div>

      {/* Sub Tabs Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[var(--border-color)] gap-2 pb-1">
        {/* Horizontal Scrolling Tab List (Native App Behavior) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap w-full sm:w-auto" style={{ WebkitOverflowScrolling: 'touch' }}>
          {[
            { id: 'items', label: 'Stock Master', icon: Boxes },
            { id: 'salvage', label: 'Salvage Pipeline', icon: Wrench, badge: `${salvageList.length}` },
            { id: 'suppliers', label: 'Suppliers Directory', icon: Truck, badge: `${suppliers.length}` },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`shrink-0 whitespace-nowrap flex items-center gap-1.5 px-3.5 py-2 rounded-t-md text-xs font-semibold transition-all border-b-2 ${
                  isActive
                    ? 'border-[var(--brand-primary)] text-[var(--brand-primary)] bg-[var(--brand-primary)]/10'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)]'
                }`}
                style={{ minHeight: '40px' }}
              >
                <Icon size={14} className="shrink-0" />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                    isActive ? 'bg-[var(--brand-primary)] text-white' : 'bg-[var(--bg-surface)] text-[var(--text-dim)] border border-[var(--border-color)]'
                  }`}>
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          {activeTab === 'items' && (
            <button
              onClick={() => setShowAddModal(true)}
              className="btn btn-primary w-full sm:w-auto justify-center text-xs py-2 px-3.5"
              style={{ minHeight: '38px' }}
            >
              <Plus size={14} /> <span>Add Stock Item</span>
            </button>
          )}

          {activeTab === 'salvage' && (
            <button
              onClick={() => setShowSalvageIntakeModal(true)}
              className="btn w-full sm:w-auto justify-center text-xs py-2 px-3.5 bg-orange-500 hover:bg-orange-600 text-white font-semibold"
              style={{ minHeight: '38px' }}
            >
              <Plus size={14} /> <span>Intake Salvage Device</span>
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: STOCK MASTER */}
      {activeTab === 'items' && (
        <div className="flex flex-col gap-2.5">
          {/* Filter Toolbar */}
          <div className="flex flex-col sm:flex-row gap-2 w-full">
            <div className="relative flex-1 min-w-0">
              <Search size={14} className="absolute left-2.5 top-3 text-[var(--text-dim)]" />
              <input
                type="text"
                placeholder="Search SKU, component name, serial..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-2 rounded-md bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-main)] text-xs outline-none"
                style={{ minHeight: '38px' }}
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="flex-1 sm:flex-initial py-2 px-2.5 rounded-md bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-main)] text-xs"
                style={{ minHeight: '38px' }}
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>

              <select
                value={selectedItemType}
                onChange={(e) => setSelectedItemType(e.target.value)}
                className="flex-1 sm:flex-initial py-2 px-2.5 rounded-md bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-main)] text-xs"
                style={{ minHeight: '38px' }}
              >
                <option value="">All Item Types</option>
                <option value="NEW_SPARE_PART">New Spare Part</option>
                <option value="USED_PART">Used Part</option>
                <option value="SALVAGED_PART">Salvaged Component</option>
                <option value="FINISHED_PRODUCT">Finished Product</option>
                <option value="CONSUMABLE">Consumable</option>
              </select>
            </div>
          </div>

          {/* Desktop Inventory Table */}
          <div className="hidden md:block" style={{ backgroundColor: 'var(--bg-card)', borderRadius: '8px', border: '1px solid var(--border-color)', overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-dim)', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>
                  <th style={{ padding: '8px 12px' }}>SKU</th>
                  <th style={{ padding: '8px 12px' }}>Item Name & Category</th>
                  <th style={{ padding: '8px 12px' }}>Type</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Cost ₹</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Sell Price ₹</th>
                  <th style={{ padding: '8px 12px', textAlign: 'center' }}>Qty On Hand</th>
                  <th style={{ padding: '8px 12px' }}>Location</th>
                  <th style={{ padding: '8px 12px', textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-dim)' }}>
                      Loading inventory master...
                    </td>
                  </tr>
                ) : (items || []).length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-dim)' }}>
                      No inventory items found.
                    </td>
                  </tr>
                ) : (
                  (items || []).map((item) => (
                    <tr key={item.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '8px 12px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--brand-primary)' }}>
                        {item.sku}
                      </td>
                      <td style={{ padding: '8px 12px' }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>{item.name}</div>
                        <div style={{ fontSize: '10px', color: 'var(--text-dim)' }}>
                          {item.categoryName} {item.salvageCode && `• Origin: ${item.salvageCode}`}
                        </div>
                      </td>
                      <td style={{ padding: '8px 12px' }}>
                        <span
                          style={{
                            fontSize: '10px',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            backgroundColor: item.itemType === 'SALVAGED_PART' ? 'rgba(249, 115, 22, 0.15)' : 'var(--bg-surface)',
                            color: item.itemType === 'SALVAGED_PART' ? '#fb923c' : 'var(--text-muted)',
                            fontWeight: 600,
                          }}
                        >
                          {item.itemType.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td style={{ padding: '8px 12px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                        ₹{item.costPrice.toFixed(2)}
                      </td>
                      <td style={{ padding: '8px 12px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-main)' }}>
                        ₹{item.sellingPrice.toFixed(2)}
                      </td>
                      <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                        <span
                          style={{
                            padding: '2px 8px',
                            borderRadius: '12px',
                            fontSize: '11px',
                            fontWeight: 800,
                            fontFamily: 'var(--font-mono)',
                            backgroundColor: item.isLowStock ? 'rgba(239, 68, 68, 0.2)' : 'rgba(34, 197, 94, 0.15)',
                            color: item.isLowStock ? '#f87171' : 'var(--color-success)',
                          }}
                        >
                          {item.quantityOnHand} {item.isLowStock ? '⚠️ Low' : ''}
                        </span>
                      </td>
                      <td style={{ padding: '8px 12px', color: 'var(--text-dim)', fontSize: '11px' }}>
                        {item.locationName || '--'}
                      </td>
                      <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                        <button
                          onClick={() => {
                            setSelectedItemForAdjust(item);
                            setAdjustDelta(1);
                            setShowAdjustModal(true);
                          }}
                          style={{
                            padding: '4px 8px',
                            borderRadius: '4px',
                            border: '1px solid var(--border-color)',
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--text-main)',
                            fontSize: '11px',
                            cursor: 'pointer',
                          }}
                        >
                          Adjust
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Stock Cards */}
          <div className="md:hidden flex flex-col gap-2.5">
            {isLoading ? (
              <div className="card p-6 text-center text-xs text-[var(--text-dim)]">
                Loading inventory master...
              </div>
            ) : (items || []).length === 0 ? (
              <div className="card p-6 text-center text-xs text-[var(--text-dim)]">
                No inventory items found.
              </div>
            ) : (
              (items || []).map((item) => (
                <div
                  key={item.id}
                  className="card p-3.5 flex flex-col gap-2"
                  style={{ minHeight: '44px' }}
                >
                  {/* Top: SKU & Badges */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-xs text-[var(--brand-primary)]">
                      {item.sku}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                        item.itemType === 'SALVAGED_PART'
                          ? 'bg-orange-500/15 text-orange-400'
                          : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border border-[var(--border-color)]'
                      }`}>
                        {item.itemType.replace(/_/g, ' ')}
                      </span>
                      <span className={`font-mono text-xs font-bold px-2 py-0.5 rounded ${
                        item.isLowStock
                          ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                          : 'bg-green-500/15 text-green-500'
                      }`}>
                        {item.quantityOnHand} in stock {item.isLowStock ? '⚠️' : ''}
                      </span>
                    </div>
                  </div>

                  {/* Item Name & Category */}
                  <div>
                    <div className="font-bold text-xs text-[var(--text-main)]">
                      {item.name}
                    </div>
                    <div className="text-[11px] text-[var(--text-dim)] mt-0.5">
                      {item.categoryName} {item.locationName ? `• Loc: ${item.locationName}` : ''}
                    </div>
                  </div>

                  {/* Financials & Action */}
                  <div className="flex items-center justify-between pt-1.5 border-t border-[var(--border-color)]">
                    <div className="flex items-center gap-3 text-xs font-mono">
                      <div>
                        <span className="text-[10px] text-[var(--text-dim)] block">Cost</span>
                        <span className="text-[var(--text-muted)]">₹{item.costPrice.toFixed(2)}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[var(--text-dim)] block">Selling</span>
                        <span className="font-bold text-[var(--text-main)]">₹{item.sellingPrice.toFixed(2)}</span>
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        setSelectedItemForAdjust(item);
                        setAdjustDelta(1);
                        setShowAdjustModal(true);
                      }}
                      className="btn btn-secondary text-xs py-1.5 px-3"
                      style={{ minHeight: '36px' }}
                    >
                      Adjust Qty
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SALVAGE & DISMANTLING PIPELINE */}
      {activeTab === 'salvage' && (
        <div className="flex flex-col gap-2.5">
          {/* Desktop Salvage Table */}
          <div className="hidden md:block" style={{ backgroundColor: 'var(--bg-card)', borderRadius: '8px', border: '1px solid var(--border-color)', overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-dim)', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>
                  <th style={{ padding: '8px 12px' }}>Salvage Code</th>
                  <th style={{ padding: '8px 12px' }}>Device Details</th>
                  <th style={{ padding: '8px 12px' }}>Acquisition Type</th>
                  <th style={{ padding: '8px 12px' }}>Parts Harvested</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Est. Recovered Value</th>
                  <th style={{ padding: '8px 12px' }}>Dismantled By</th>
                  <th style={{ padding: '8px 12px', textAlign: 'center' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {salvageList.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-dim)' }}>
                      No salvage devices in pipeline.
                    </td>
                  </tr>
                ) : (
                  salvageList.map((dev) => (
                    <tr key={dev.id as string} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '8px 12px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#fb923c' }}>
                        {dev.salvage_code as string}
                      </td>
                      <td style={{ padding: '8px 12px' }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                          [{dev.equipment_type as string}] {dev.brand as string} {dev.model_name as string}
                        </div>
                        {dev.original_job_number ? (
                          <div style={{ fontSize: '10px', color: 'var(--text-dim)' }}>Donor Job: {String(dev.original_job_number)}</div>
                        ) : null}
                      </td>
                      <td style={{ padding: '8px 12px', color: 'var(--text-muted)', fontSize: '11px' }}>
                        {(dev.acquisition_type as string).replace(/_/g, ' ')}
                      </td>
                      <td style={{ padding: '8px 12px', fontWeight: 600, color: 'var(--brand-primary)' }}>
                        {dev.harvested_parts_count as number} parts harvested
                      </td>
                      <td style={{ padding: '8px 12px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--color-success)', fontWeight: 700 }}>
                        ₹{Number(dev.total_harvested_value || 0).toFixed(2)}
                      </td>
                      <td style={{ padding: '8px 12px', color: 'var(--text-dim)', fontSize: '11px' }}>
                        {dev.dismantled_by_name as string || 'Technician'}
                      </td>
                      <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                        <button
                          onClick={() => {
                            setSelectedSalvageDevice(dev);
                            setShowHarvestModal(true);
                          }}
                          style={{
                            padding: '4px 10px',
                            borderRadius: '4px',
                            backgroundColor: '#fb923c',
                            color: '#ffffff',
                            border: 'none',
                            fontSize: '11px',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Harvest Parts
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Salvage Cards */}
          <div className="md:hidden flex flex-col gap-2.5">
            {salvageList.length === 0 ? (
              <div className="card p-6 text-center text-xs text-[var(--text-dim)]">
                No salvage devices in pipeline.
              </div>
            ) : (
              salvageList.map((dev) => (
                <div key={dev.id as string} className="card p-3.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-xs text-orange-400">
                      {dev.salvage_code as string}
                    </span>
                    <span className="text-xs font-bold text-green-500 font-mono">
                      ₹{Number(dev.total_harvested_value || 0).toFixed(2)} recovered
                    </span>
                  </div>

                  <div>
                    <div className="font-bold text-xs text-[var(--text-main)]">
                      [{dev.equipment_type as string}] {dev.brand as string} {dev.model_name as string}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      Acquisition: {(dev.acquisition_type as string).replace(/_/g, ' ')}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1.5 border-t border-[var(--border-color)] text-xs">
                    <span className="text-[var(--brand-primary)] font-semibold">
                      {dev.harvested_parts_count as number} parts harvested
                    </span>
                    <button
                      onClick={() => {
                        setSelectedSalvageDevice(dev);
                        setShowHarvestModal(true);
                      }}
                      className="btn text-xs py-1.5 px-3 bg-orange-500 hover:bg-orange-600 text-white font-semibold"
                      style={{ minHeight: '36px' }}
                    >
                      Harvest Parts
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SUPPLIERS DIRECTORY */}
      {activeTab === 'suppliers' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '12px' }}>
          {suppliers.map((supp) => (
            <div key={supp.id} style={{ padding: '14px', borderRadius: '8px', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
              <div style={{ fontWeight: 700, fontSize: '14px', color: 'var(--text-main)' }}>{supp.company_name}</div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
                Phone: {supp.phone || 'N/A'} • {supp.item_count} catalog items
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODAL: ADD STOCK ITEM */}
      {showAddModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px' }}>
          <div style={{ backgroundColor: 'var(--bg-card)', borderRadius: '10px', border: '1px solid var(--border-color)', maxWidth: '550px', width: '100%', padding: '20px', maxHeight: '90vh', overflowY: 'auto' }}>
            <h3 style={{ margin: '0 0 14px 0', fontSize: '16px', fontWeight: 800, color: 'var(--text-main)' }}>
              Add New Inventory Spare Part / Item
            </h3>

            <form onSubmit={handleCreateItem} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Item Name / Description *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 15.6 FHD IPS 30-Pin Display Panel / BQ24780S IC"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  onKeyDown={(e) => handleAutoCorrectKeyDown(e, newItemName, (v) => setNewItemName(autoCorrectHardwareText(v)))}
                  onBlur={() => setNewItemName(autoCorrectHardwareText(newItemName))}
                  spellCheck={true}
                  autoCorrect="on"
                  style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Category *</label>
                  <select
                    required
                    value={newItemCategory}
                    onChange={(e) => setNewItemCategory(e.target.value)}
                    style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                  >
                    <option value="">Select Category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                    <option value="OTHER_CUSTOM">+ Other / Custom Category...</option>
                  </select>
                  {newItemCategory === 'OTHER_CUSTOM' && (
                    <input
                      type="text"
                      placeholder="e.g. Graphic Cards, Thermal Pads"
                      value={customCategoryName}
                      onChange={(e) => setCustomCategoryName(e.target.value)}
                      onKeyDown={(e) => handleAutoCorrectKeyDown(e, customCategoryName, (v) => setCustomCategoryName(autoCorrectTitle(v)))}
                      onBlur={() => setCustomCategoryName(autoCorrectTitle(customCategoryName))}
                      spellCheck={true}
                      autoCorrect="on"
                      style={{ width: '100%', marginTop: '4px', padding: '6px 8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '11px' }}
                      autoFocus
                    />
                  )}
                </div>

                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Item Type</label>
                  <select
                    value={newItemType}
                    onChange={(e) => setNewItemType(e.target.value)}
                    style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                  >
                    <option value="NEW_SPARE_PART">New Spare Part</option>
                    <option value="USED_PART">Used Part</option>
                    <option value="SALVAGED_PART">Salvaged Part</option>
                    <option value="FINISHED_PRODUCT">Finished Product</option>
                    <option value="CONSUMABLE">Consumable</option>
                    <option value="OTHER">Other (Type Custom Type...)</option>
                  </select>
                  {newItemType === 'OTHER' && (
                    <input
                      type="text"
                      placeholder="e.g. Diagnostic Dongle, Tester"
                      value={customItemType}
                      onChange={(e) => setCustomItemType(e.target.value)}
                      onKeyDown={(e) => handleAutoCorrectKeyDown(e, customItemType, (v) => setCustomItemType(autoCorrectTitle(v)))}
                      onBlur={() => setCustomItemType(autoCorrectTitle(customItemType))}
                      spellCheck={true}
                      autoCorrect="on"
                      style={{ width: '100%', marginTop: '4px', padding: '6px 8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '11px' }}
                      autoFocus
                    />
                  )}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Cost Price ₹</label>
                  <input
                    type="number"
                    value={newItemCost || ''}
                    onChange={(e) => setNewItemCost(Number(e.target.value))}
                    style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Selling Price ₹ *</label>
                  <input
                    type="number"
                    required
                    value={newItemPrice || ''}
                    onChange={(e) => setNewItemPrice(Number(e.target.value))}
                    style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Initial Quantity</label>
                  <input
                    type="number"
                    value={newItemQty}
                    onChange={(e) => setNewItemQty(Number(e.target.value))}
                    style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Min Reorder Level</label>
                  <input
                    type="number"
                    value={newItemMinStock}
                    onChange={(e) => setNewItemMinStock(Number(e.target.value))}
                    style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Serial Number (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. SN-8921389"
                    value={newItemSerial}
                    onChange={(e) => setNewItemSerial(e.target.value)}
                    style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>HSN Code</label>
                  <input
                    type="text"
                    placeholder="e.g. 847330"
                    value={newItemHsn}
                    onChange={(e) => setNewItemHsn(e.target.value)}
                    style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Warehouse Location</label>
                  <select
                    value={newItemLocation}
                    onChange={(e) => setNewItemLocation(e.target.value)}
                    style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                  >
                    <option value="">Select Location (Optional)</option>
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Supplier</label>
                  <select
                    value={newItemSupplier}
                    onChange={(e) => setNewItemSupplier(e.target.value)}
                    style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                  >
                    <option value="">Select Supplier (Optional)</option>
                    {suppliers.map((sup) => (
                      <option key={sup.id} value={sup.id}>
                        {sup.company_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  style={{ padding: '7px 14px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ padding: '7px 16px', borderRadius: '6px', backgroundColor: 'var(--brand-primary)', color: '#ffffff', border: 'none', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Save Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: QUICK ADJUST STOCK */}
      {showAdjustModal && selectedItemForAdjust && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px' }}>
          <div style={{ backgroundColor: 'var(--bg-card)', borderRadius: '10px', border: '1px solid var(--border-color)', maxWidth: '420px', width: '100%', padding: '20px' }}>
            <h3 style={{ margin: '0 0 6px 0', fontSize: '15px', fontWeight: 800, color: 'var(--text-main)' }}>
              Adjust Stock: {selectedItemForAdjust.sku}
            </h3>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px' }}>
              {selectedItemForAdjust.name} (Current: {selectedItemForAdjust.quantityOnHand})
            </div>

            <form onSubmit={handleAdjustStock} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Adjustment Type</label>
                <select
                  value={adjustType}
                  onChange={(e) => {
                    const t = e.target.value as typeof adjustType;
                    setAdjustType(t);
                    if (t === 'JOB_CONSUMPTION' || t === 'DIRECT_SALE' || t === 'DEFECTIVE_SCRAP') {
                      setAdjustDelta(-1);
                    } else {
                      setAdjustDelta(1);
                    }
                  }}
                  style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                >
                  <option value="PURCHASE_IN">Purchase In (+ Stock)</option>
                  <option value="JOB_CONSUMPTION">Job Consumption (- Stock)</option>
                  <option value="DIRECT_SALE">Direct Sale (- Stock)</option>
                  <option value="DEFECTIVE_SCRAP">Defective / Damaged Scrap (- Stock)</option>
                  <option value="INVENTORY_AUDIT_ADJUSTMENT">Inventory Audit Adjustment (+/-)</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Quantity Delta (+/-)</label>
                <input
                  type="number"
                  required
                  value={adjustDelta}
                  onChange={(e) => setAdjustDelta(Number(e.target.value))}
                  style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Notes / Reason</label>
                <input
                  type="text"
                  placeholder="e.g. Received new shipment / physical count discrepancy"
                  value={adjustNotes}
                  onChange={(e) => setAdjustNotes(e.target.value)}
                  style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => setShowAdjustModal(false)}
                  style={{ padding: '7px 14px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ padding: '7px 16px', borderRadius: '6px', backgroundColor: 'var(--brand-primary)', color: '#ffffff', border: 'none', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Confirm Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SALVAGE INTAKE */}
      {showSalvageIntakeModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px' }}>
          <div style={{ backgroundColor: 'var(--bg-card)', borderRadius: '10px', border: '1px solid var(--border-color)', maxWidth: '480px', width: '100%', padding: '20px' }}>
            <h3 style={{ margin: '0 0 10px 0', fontSize: '16px', fontWeight: 800, color: '#fb923c' }}>
              Intake Scrap / Salvage Device
            </h3>

            <form onSubmit={handleSalvageIntake} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Brand *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Dell / HP / Sony"
                    value={salvBrand}
                    onChange={(e) => setSalvBrand(e.target.value)}
                    style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Model Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Inspiron 15 3520"
                    value={salvModel}
                    onChange={(e) => setSalvModel(e.target.value)}
                    style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Equipment Type</label>
                  <select
                    value={salvEqType}
                    onChange={(e) => setSalvEqType(e.target.value)}
                    style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                  >
                    <option value="LAPTOP">Laptop</option>
                    <option value="DESKTOP_PC">Desktop PC</option>
                    <option value="ALL_IN_ONE_PC">All-in-One PC</option>
                    <option value="GAMING_CONSOLE">Gaming Console</option>
                    <option value="MOTHERBOARD_INDIVIDUAL">Motherboard Individual</option>
                    <option value="SMPS_POWER_SUPPLY">SMPS Power Supply</option>
                    <option value="OTHER">Other (Type Custom Equipment...)</option>
                  </select>
                  {salvEqType === 'OTHER' && (
                    <input
                      type="text"
                      placeholder="e.g. Printer, Server Blade, Mining Rig"
                      value={customSalvEqType}
                      onChange={(e) => setCustomSalvEqType(e.target.value)}
                      style={{ width: '100%', marginTop: '4px', padding: '6px 8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '11px' }}
                      autoFocus
                    />
                  )}
                </div>

                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Serial Number (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. SN-91823"
                    value={salvSerial}
                    onChange={(e) => setSalvSerial(e.target.value)}
                    style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Acquisition Type</label>
                <select
                  value={salvAcqType}
                  onChange={(e) => setSalvAcqType(e.target.value)}
                  style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                >
                  <option value="CUSTOMER_SCRAP_DONATION">Customer Scrap Donation</option>
                  <option value="PURCHASED_FOR_PARTS">Purchased for Parts (Scrap Buy)</option>
                  <option value="UNREPAIRABLE_RETENTION">Unrepairable Job Retention</option>
                  <option value="OTHER">Other (Type Custom Source...)</option>
                </select>
                {salvAcqType === 'OTHER' && (
                  <input
                    type="text"
                    placeholder="e.g. E-Waste Lot Purchase, Corporate Auction"
                    value={customSalvAcqType}
                    onChange={(e) => setCustomSalvAcqType(e.target.value)}
                    style={{ width: '100%', marginTop: '4px', padding: '6px 8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '11px' }}
                    autoFocus
                  />
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Acquisition Cost ₹</label>
                  <input
                    type="number"
                    value={salvCost || ''}
                    onChange={(e) => setSalvCost(Number(e.target.value))}
                    style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Notes / Condition</label>
                  <input
                    type="text"
                    placeholder="e.g. Liquid damage, body broken, screen good"
                    value={salvNotes}
                    onChange={(e) => setSalvNotes(e.target.value)}
                    style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => setShowSalvageIntakeModal(false)}
                  style={{ padding: '7px 14px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ padding: '7px 16px', borderRadius: '6px', backgroundColor: '#fb923c', color: '#ffffff', border: 'none', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Intake Unit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: HARVEST COMPONENTS */}
      {showHarvestModal && selectedSalvageDevice && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px' }}>
          <div style={{ backgroundColor: 'var(--bg-card)', borderRadius: '10px', border: '1px solid var(--border-color)', maxWidth: '480px', width: '100%', padding: '20px' }}>
            <h3 style={{ margin: '0 0 6px 0', fontSize: '15px', fontWeight: 800, color: '#fb923c' }}>
              Harvest Component from {selectedSalvageDevice.salvage_code as string}
            </h3>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px' }}>
              {selectedSalvageDevice.brand as string} {selectedSalvageDevice.model_name as string}
            </div>

            <form onSubmit={handleHarvestComponents} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div>
                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Component Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 8GB DDR4 2666MHz RAM / 15.6 FHD LCD / Original Dell Charger"
                  value={harvestPartName}
                  onChange={(e) => setHarvestPartName(e.target.value)}
                  onKeyDown={(e) => handleAutoCorrectKeyDown(e, harvestPartName, (v) => setHarvestPartName(autoCorrectHardwareText(v)))}
                  onBlur={() => setHarvestPartName(autoCorrectHardwareText(harvestPartName))}
                  spellCheck={true}
                  autoCorrect="on"
                  style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Category *</label>
                  <select
                    required
                    value={harvestCatId}
                    onChange={(e) => setHarvestCatId(e.target.value)}
                    style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                  >
                    <option value="">Select Category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Tested Condition</label>
                  <select
                    value={harvestCondition}
                    onChange={(e) => setHarvestCondition(e.target.value)}
                    style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                  >
                    <option value="GRADE_A_WORKING">Grade A (100% Tested Working)</option>
                    <option value="GRADE_B_MINOR_WEAR">Grade B (Working, Minor Wear)</option>
                    <option value="UNTESTED_AS_IS">Untested / As-Is</option>
                    <option value="OTHER">Other (Type Custom...)</option>
                  </select>
                  {harvestCondition === 'OTHER' && (
                    <input
                      type="text"
                      required
                      placeholder="Specify condition..."
                      value={customHarvestCondition}
                      onChange={(e) => setCustomHarvestCondition(e.target.value)}
                      onKeyDown={(e) => handleAutoCorrectKeyDown(e, customHarvestCondition, setCustomHarvestCondition)}
                      style={{ width: '100%', marginTop: '6px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--brand-primary)', color: 'var(--text-main)', fontSize: '12px' }}
                      autoFocus
                    />
                  )}
                </div>
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)' }}>Estimated Fair Value ₹ *</label>
                <input
                  type="number"
                  required
                  value={harvestValue}
                  onChange={(e) => setHarvestValue(Number(e.target.value))}
                  style={{ width: '100%', marginTop: '4px', padding: '8px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => setShowHarvestModal(false)}
                  style={{ padding: '7px 14px', borderRadius: '6px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-main)', fontSize: '12px', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ padding: '7px 16px', borderRadius: '6px', backgroundColor: '#fb923c', color: '#ffffff', border: 'none', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Harvest & Restock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
