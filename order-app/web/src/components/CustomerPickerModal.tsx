import React, { useState, useMemo } from 'react';
import { Search, X, UserCheck, Phone, MapPin } from 'lucide-react';

interface CustomerPickerModalProps {
  isOpen: boolean;
  customers: any[];
  selectedCustomerId: number;
  allowCashWalkIn: boolean;
  onSelect: (customerId: number) => void;
  onClose: () => void;
}

export const CustomerPickerModal: React.FC<CustomerPickerModalProps> = ({
  isOpen,
  customers,
  selectedCustomerId,
  allowCashWalkIn,
  onSelect,
  onClose,
}) => {
  const [search, setSearch] = useState('');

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
      <div className="bg-white w-full max-w-md mx-auto rounded-t-3xl sm:rounded-3xl h-[90dvh] flex flex-col overflow-hidden shadow-2xl pb-safe">
        {/* Header */}
        <div className="bg-[#1B2358] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-base font-extrabold">Select Customer</h3>
            <p className="text-[11px] text-indigo-200">
              {customers.length} customers in Customer Master
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center"
          >
            <X size={18} />
          </button>
        </div>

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
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:border-[#1B2358]"
            />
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
            <div className="py-12 text-center text-sm text-slate-400 font-medium">
              No matching customers found.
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
                        <span className="flex items-center gap-1">
                          <Phone size={11} /> {customer.phone}
                        </span>
                      )}
                      {customer.address && (
                        <span className="flex items-center gap-1 truncate max-w-[200px]">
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
      </div>
    </div>
  );
};

