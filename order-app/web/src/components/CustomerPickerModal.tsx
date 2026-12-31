import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  X,
  UserCheck,
  Phone,
  MapPin,
  UserPlus,
  ArrowLeft,
  Check,
  FileText,
} from 'lucide-react';
import { apiRequest } from '../api';

interface CustomerPickerModalProps {
  isOpen: boolean;
  initialMode?: 'select' | 'create';
  customers: any[];
  selectedCustomerId: number;
  allowCashWalkIn: boolean;
  allowCreateCustomer?: boolean;
  onSelect: (customerId: number) => void;
  onCustomerCreated?: (customer: any) => void;
  onSessionExpired?: () => void;
  onClose: () => void;
}

export const CustomerPickerModal: React.FC<CustomerPickerModalProps> = ({
  isOpen,
  initialMode = 'select',
  customers,
  selectedCustomerId,
  allowCashWalkIn,
  allowCreateCustomer = true,
  onSelect,
  onCustomerCreated,
  onSessionExpired,
  onClose,
}) => {
  const [mode, setMode] = useState<'select' | 'create'>(initialMode);
  const [search, setSearch] = useState('');

  // New Customer Entry state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setSaveError('');
      if (initialMode === 'create') {
        setName('');
        setPhone('');
        setAddress('');
        setGstNumber('');
      }
    }
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!saveError) return;
    const timer = setTimeout(() => setSaveError(''), 3000);
    return () => clearTimeout(timer);
  }, [saveError]);

  const openCreateWithPrefill = (prefillName = '') => {
    setName(prefillName);
    setPhone('');
    setAddress('');
    setGstNumber('');
    setSaveError('');
    setMode('create');
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError('');
    const cleanName = name.trim();
    const cleanPhone = phone.trim();

    if (!cleanName) {
      setSaveError('Enter customer name.');
      return;
    }
    if (!cleanPhone) {
      setSaveError('Enter phone number.');
      return;
    }

    setSaving(true);
    try {
      const created = await apiRequest<any>('/customers', {
        method: 'POST',
        body: JSON.stringify({
          name: cleanName,
          phone: cleanPhone,
          address: address.trim() || undefined,
          gstNumber: gstNumber.trim() || undefined,
        }),
      });

      if (created && created.id) {
        onCustomerCreated?.(created);
        onSelect(Number(created.id));
        setSearch('');
        onClose();
      } else {
        setSaveError('Invalid server response.');
      }
    } catch (err: any) {
      if (err?.message === 'SESSION_EXPIRED') {
        onSessionExpired?.();
      } else {
        setSaveError(err?.message || 'Failed to save customer.');
      }
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name?.toLowerCase().includes(q) ||
        c.phone?.toLowerCase().includes(q) ||
        c.address?.toLowerCase().includes(q),
    );
  }, [customers, search]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex flex-col justify-end sm:justify-center">
      <div className="bg-white w-full max-w-md md:max-w-lg mx-auto rounded-t-3xl sm:rounded-3xl h-[90dvh] sm:max-h-[86dvh] flex flex-col overflow-hidden shadow-2xl pb-safe">
        {/* Header */}
        <div className="bg-[#1B2358] text-white px-4 py-3.5 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {mode === 'create' && (
              <button
                type="button"
                onClick={() => {
                  setSaveError('');
                  setMode('select');
                }}
                className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0"
                title="Back to customer list"
              >
                <ArrowLeft size={16} />
              </button>
            )}
            <div className="min-w-0">
              <h3 className="text-base font-extrabold truncate">
                {mode === 'create' ? 'New Customer Entry' : 'Select Customer'}
              </h3>
              <p className="text-[11px] text-indigo-200 truncate">
                {mode === 'create'
                  ? 'Save to Customer Master & select for order'
                  : `${customers.length} customers in Customer Master`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {mode === 'select' && allowCreateCustomer && (
              <button
                type="button"
                onClick={() => openCreateWithPrefill(search.trim())}
                className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold flex items-center gap-1 shadow-sm active:scale-95"
              >
                <UserPlus size={14} /> Add New
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {mode === 'create' ? (
          <form onSubmit={handleCreateCustomer} className="flex-1 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
              {saveError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-3.5 py-2.5 rounded-xl">
                  {saveError}
                </div>
              )}

              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1">
                  Customer Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Sri Murugan Super Market"
                  autoFocus
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#1B2358] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1">
                  Phone / Mobile Number <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Phone size={15} className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#1B2358] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1">
                  Address / Area / Route
                </label>
                <div className="relative">
                  <MapPin size={15} className="text-slate-400 absolute left-3.5 top-3" />
                  <textarea
                    rows={2}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Shop address, area or town..."
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#1B2358] focus:bg-white resize-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1">
                  GSTIN (Optional)
                </label>
                <div className="relative">
                  <FileText size={15} className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={gstNumber}
                    onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                    placeholder="Optional 15-digit GSTIN"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 uppercase focus:outline-none focus:border-[#1B2358] focus:bg-white"
                  />
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 grid grid-cols-2 gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setMode('select')}
                className="py-3 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold text-xs active:scale-95"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-md active:scale-95"
              >
                <Check size={15} />
                {saving ? 'Saving...' : 'Save & Select'}
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* Search */}
            <div className="p-3 bg-slate-50 border-b border-slate-200 shrink-0">
              <div className="relative">
                <Search size={16} className="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search customer name, phone or area..."
                  autoFocus
                  className="w-full pl-10 pr-8 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:border-[#1B2358]"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="p-1.5 text-slate-400 absolute right-1.5 top-1/2 -translate-y-1/2"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {allowCashWalkIn && (
                <button
                  type="button"
                  onClick={() => {
                    onSelect(0);
                    onClose();
                  }}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-center justify-between ${
                    selectedCustomerId === 0
                      ? 'bg-indigo-50 border-[#1B2358] ring-1 ring-[#1B2358]'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="font-extrabold text-sm text-[#1B2358]">Walk-in / Cash Customer</div>
                    <div className="text-[11px] text-slate-500">Default cash billing customer</div>
                  </div>
                  {selectedCustomerId === 0 && <UserCheck size={18} className="text-[#1B2358]" />}
                </button>
              )}

              {filtered.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <div className="text-sm text-slate-400 font-medium">
                    No matching customers found.
                  </div>
                  {allowCreateCustomer && (
                    <button
                      type="button"
                      onClick={() => openCreateWithPrefill(search.trim())}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold shadow-sm active:scale-95"
                    >
                      <UserPlus size={14} />
                      {search.trim() ? `Add "${search.trim()}" as New Customer` : 'Add New Customer'}
                    </button>
                  )}
                </div>
              ) : (
                filtered.map((customer) => {
                  const isSelected = Number(selectedCustomerId) === Number(customer.id);
                  return (
                    <button
                      key={customer.id}
                      type="button"
                      onClick={() => {
                        onSelect(Number(customer.id));
                        onClose();
                      }}
                      className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-start justify-between gap-3 ${
                        isSelected
                          ? 'bg-indigo-50 border-[#1B2358] ring-1 ring-[#1B2358]'
                          : 'bg-white border-slate-200 active:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-extrabold text-sm text-slate-900 truncate">
                          {customer.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-slate-500">
                          {customer.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone size={11} /> {customer.phone}
                            </span>
                          )}
                          {customer.address && (
                            <span className="inline-flex items-center gap-1 truncate max-w-[200px]">
                              <MapPin size={11} /> {customer.address}
                            </span>
                          )}
                        </div>
                      </div>
                      {isSelected && <UserCheck size={18} className="text-[#1B2358] shrink-0 mt-1" />}
                    </button>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
