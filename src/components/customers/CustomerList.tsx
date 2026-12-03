import React, { useState, useEffect } from 'react';
import {
  Users,
  Search,
  Plus,
  Laptop,
  Wrench,
  RefreshCw,
  Edit2,
  Trash2,
  Phone,
  MessageSquare,
} from 'lucide-react';
import type { CustomerSummary } from '../../types/index.ts';
import { CustomerModal } from './CustomerModal.tsx';
import { formatPhoneDisplay } from '../../utils/phone.ts';

interface CustomerListProps {
  onSelectCustomer: (customerId: string) => void;
  onNewJobForCustomer: (customerId: string) => void;
}

export const CustomerList: React.FC<CustomerListProps> = ({
  onSelectCustomer,
  onNewJobForCustomer,
}) => {
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [customerToEdit, setCustomerToEdit] = useState<CustomerSummary | null>(null);

  const fetchCustomers = async (searchQuery = '') => {
    setIsLoading(true);
    try {
      if (window.electronAPI?.customers?.list) {
        const res = await window.electronAPI.customers.list({ search: searchQuery, limit: 100 });
        if (res.success && res.data) {
          const custList = Array.isArray(res.data.customers)
            ? res.data.customers
            : Array.isArray(res.data)
            ? res.data
            : [];
          setCustomers(custList);
        }
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCustomers();
  }, []);

  const handleSearchChange = (val: string) => {
    setSearch(val);
    fetchCustomers(val);
  };

  return (
    <div className="w-full flex flex-col pb-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3.5 border-b border-[var(--border-color)]">
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-bold flex items-center gap-2 text-[var(--text-main)]">
            <Users size={20} color="var(--brand-primary)" className="shrink-0" />
            <span className="truncate">Customer Directory CRM</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate sm:whitespace-normal">
            Search by phone, customer code, full name, or email address
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            className="btn btn-secondary flex-1 sm:flex-initial justify-center"
            onClick={() => fetchCustomers(search)}
            disabled={isLoading}
            style={{ minHeight: '38px' }}
          >
            <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
          <button
            className="btn btn-primary flex-1 sm:flex-initial justify-center"
            onClick={() => { setCustomerToEdit(null); setIsModalOpen(true); }}
            style={{ minHeight: '38px' }}
          >
            <Plus size={14} />
            <span className="sm:inline hidden">Add New Customer</span>
            <span className="sm:hidden inline">New Customer</span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="mb-4 w-full">
        <div
          className="search-box flex items-center gap-2 bg-[var(--bg-surface)] border border-[var(--border-color)] rounded-md px-3 py-1.5 w-full sm:max-w-md"
          style={{ minHeight: '38px' }}
        >
          <Search size={16} color="var(--text-dim)" className="shrink-0" />
          <input
            type="text"
            className="search-input bg-transparent border-none p-0 outline-none w-full text-xs text-[var(--text-main)]"
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Type 10-digit phone, customer name, CUST-10001, or email..."
          />
          {search && (
            <button
              onClick={() => handleSearchChange('')}
              className="bg-transparent border-none text-[var(--text-dim)] cursor-pointer text-xs"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Desktop Customer Table */}
      <div className="hidden md:block card" style={{ padding: 0, overflow: 'hidden', flex: 1 }}>
        <table className="ktech-table">
          <thead>
            <tr>
              <th>Customer Code</th>
              <th>Full Name</th>
              <th>Primary Phone</th>
              <th>Email</th>
              <th>Type</th>
              <th>Devices</th>
              <th>Active Jobs</th>
              <th>Total Jobs</th>
              <th>Created</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {(customers || []).length === 0 ? (
              <tr>
                <td colSpan={10} style={{ textAlign: 'center', padding: '40px', color: 'var(--text-dim)' }}>
                  {isLoading ? 'Searching customer database...' : 'No customer records found matching your search.'}
                </td>
              </tr>
            ) : (
              (customers || []).map((c) => (
                <tr
                  key={c.id}
                  style={{ cursor: 'pointer' }}
                  onClick={() => onSelectCustomer(c.id)}
                >
                  <td>
                    <strong style={{ color: 'var(--brand-primary)', fontFamily: 'var(--font-mono)' }}>
                      {c.customerCode}
                    </strong>
                  </td>
                  <td>
                    <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{c.fullName}</span>
                  </td>
                  <td>
                    <span style={{ fontFamily: 'var(--font-mono)' }}>{formatPhoneDisplay(c.primaryPhone)}</span>
                  </td>
                  <td>
                    <span style={{ color: 'var(--text-muted)' }}>{c.email || '-'}</span>
                  </td>
                  <td>
                    <span className="badge badge-info" style={{ fontSize: '10px' }}>
                      {c.customerType}
                    </span>
                  </td>
                  <td>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Laptop size={12} color="var(--text-dim)" />
                      {c.deviceCount}
                    </span>
                  </td>
                  <td>
                    {c.activeJobsCount > 0 ? (
                      <span className="badge badge-warning">{c.activeJobsCount} Active</span>
                    ) : (
                      <span style={{ color: 'var(--text-dim)' }}>0</span>
                    )}
                  </td>
                  <td>
                    <span style={{ fontWeight: 600 }}>{c.totalJobsCount}</span>
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--text-muted)' }}>
                    {new Date(c.createdAt).toLocaleDateString()}
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        className="btn btn-secondary"
                        onClick={() => onSelectCustomer(c.id)}
                        style={{ padding: '3px 8px', fontSize: '11px' }}
                      >
                        Profile
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => { setCustomerToEdit(c); setIsModalOpen(true); }}
                        style={{ padding: '3px 8px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                        title="Edit Customer Details"
                      >
                        <Edit2 size={11} />
                        <span>Edit</span>
                      </button>
                      {c.totalJobsCount === 0 && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={async () => {
                            if (window.confirm(`Delete customer "${c.fullName}" (${c.customerCode})?`)) {
                              const res = await (window.electronAPI as any)?.customers?.delete({ customerId: c.id, id: c.id });
                              if (res && res.success) {
                                fetchCustomers(search);
                              } else {
                                alert(res?.error || 'Failed to delete customer');
                              }
                            }
                          }}
                          style={{ padding: '3px 6px', fontSize: '11px', color: 'var(--color-danger)', borderColor: 'rgba(239, 68, 68, 0.3)' }}
                          title="Delete duplicate or unused customer"
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                      <button
                        className="btn btn-primary"
                        onClick={() => onNewJobForCustomer(c.id)}
                        style={{ padding: '3px 8px', fontSize: '11px' }}
                      >
                        <Wrench size={11} />
                        <span>Intake</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Customer Cards (Native App Experience) */}
      <div className="md:hidden flex flex-col gap-2.5">
        {(customers || []).length === 0 ? (
          <div className="card p-6 text-center text-sm text-[var(--text-muted)]">
            {isLoading ? 'Searching customer database...' : 'No customer records found matching your search.'}
          </div>
        ) : (
          (customers || []).map((c) => {
            const rawDigits = (c.primaryPhone || '').replace(/[^0-9]/g, '');
            const phoneForWa = rawDigits.startsWith('91') ? rawDigits : `91${rawDigits}`;
            return (
              <div
                key={c.id}
                onClick={() => onSelectCustomer(c.id)}
                className="card card-interactive p-3.5 flex flex-col gap-2.5 cursor-pointer active:scale-98 transition-all"
                style={{ minHeight: '44px' }}
              >
                {/* Header: Code & Type & Active Badge */}
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-xs text-[var(--brand-primary)]">
                    {c.customerCode}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="badge badge-info text-[10px]">
                      {c.customerType}
                    </span>
                    {c.activeJobsCount > 0 && (
                      <span className="badge badge-warning text-[10px]">
                        {c.activeJobsCount} Active
                      </span>
                    )}
                  </div>
                </div>

                {/* Name & Phone */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-[var(--text-main)] truncate">
                      {c.fullName}
                    </div>
                    {c.email && (
                      <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                        {c.email}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    {rawDigits && (
                      <>
                        <a
                          href={`tel:${c.primaryPhone}`}
                          className="p-2 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--brand-primary)] hover:text-white border border-[var(--border-color)] text-[var(--text-main)] transition-colors flex items-center justify-center"
                          style={{ minWidth: '36px', minHeight: '36px' }}
                          title="Call Customer"
                        >
                          <Phone size={14} />
                        </a>
                        <a
                          href={`https://api.whatsapp.com/send?phone=${phoneForWa}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-2 rounded-full bg-[#25D366]/10 hover:bg-[#25D366] text-[#25D366] hover:text-white border border-[#25D366]/30 transition-colors flex items-center justify-center"
                          style={{ minWidth: '36px', minHeight: '36px' }}
                          title="WhatsApp Chat"
                        >
                          <MessageSquare size={14} />
                        </a>
                      </>
                    )}
                  </div>
                </div>

                {/* Stats Chips */}
                <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] bg-black/5 dark:bg-white/5 px-2.5 py-1.5 rounded-md flex-wrap">
                  <span className="flex items-center gap-1">
                    <Laptop size={12} className="text-[var(--text-dim)]" />
                    <strong>{c.deviceCount}</strong> {c.deviceCount === 1 ? 'Device' : 'Devices'}
                  </span>
                  <span>•</span>
                  <span>
                    <strong>{c.totalJobsCount}</strong> Total {c.totalJobsCount === 1 ? 'Job' : 'Jobs'}
                  </span>
                  <span className="ml-auto text-[10px] font-mono text-[var(--text-dim)]">
                    {new Date(c.createdAt).toLocaleDateString()}
                  </span>
                </div>

                {/* Mobile Actions Toolbar */}
                <div className="flex items-center gap-1.5 pt-1 border-t border-[var(--border-color)]" onClick={(e) => e.stopPropagation()}>
                  <button
                    className="btn btn-secondary flex-1 text-xs py-1.5 justify-center"
                    onClick={() => onSelectCustomer(c.id)}
                    style={{ minHeight: '36px' }}
                  >
                    Profile
                  </button>
                  <button
                    className="btn btn-secondary text-xs py-1.5 px-3 justify-center"
                    onClick={() => { setCustomerToEdit(c); setIsModalOpen(true); }}
                    style={{ minHeight: '36px' }}
                    title="Edit Customer"
                  >
                    <Edit2 size={12} />
                  </button>
                  {c.totalJobsCount === 0 && (
                    <button
                      className="btn btn-secondary text-xs py-1.5 px-3 justify-center text-red-500 border-red-500/30 hover:bg-red-500/10"
                      onClick={async () => {
                        if (window.confirm(`Delete customer "${c.fullName}" (${c.customerCode})?`)) {
                          const res = await (window.electronAPI as any)?.customers?.delete({ customerId: c.id, id: c.id });
                          if (res && res.success) {
                            fetchCustomers(search);
                          } else {
                            alert(res?.error || 'Failed to delete customer');
                          }
                        }
                      }}
                      style={{ minHeight: '36px' }}
                      title="Delete Customer"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                  <button
                    className="btn btn-primary flex-1 text-xs py-1.5 justify-center gap-1 font-semibold"
                    onClick={() => onNewJobForCustomer(c.id)}
                    style={{ minHeight: '36px' }}
                  >
                    <Wrench size={12} />
                    <span>Intake</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Customer Create Modal */}
      <CustomerModal
        isOpen={isModalOpen}
        onClose={() => { setIsModalOpen(false); setCustomerToEdit(null); }}
        customerToEdit={customerToEdit}
        onCustomerUpdated={() => { fetchCustomers(search); setCustomerToEdit(null); }}
        onCustomerCreated={(newCust) => {
          fetchCustomers();
          onSelectCustomer(newCust.id);
        }}
        onSelectExisting={(existingId) => {
          setIsModalOpen(false);
          onSelectCustomer(existingId);
        }}
        initialPhone={search}
      />
    </div>
  );
};
