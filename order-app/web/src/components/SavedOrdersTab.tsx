import React, { useState } from 'react';
import { RefreshCw, Package, X, CheckCircle2, Clock } from 'lucide-react';

interface SavedOrdersTabProps {
  orders: any[];
  loading: boolean;
  onRefresh: () => void;
}

export const SavedOrdersTab: React.FC<SavedOrdersTabProps> = ({
  orders,
  loading,
  onRefresh,
}) => {
  const [filter, setFilter] = useState<'ALL' | 'SALE' | 'ESTIMATION'>('ALL');
  const [selectedOrder, setSelectedOrder] = useState<any>(null);

  const filtered = orders.filter((o) => filter === 'ALL' || o.orderType === filter);

  return (
    <div className="flex flex-col h-full bg-[#F3F5F9]">
      {/* Filter Header */}
      <div className="bg-white px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5">
          {[
            { id: 'ALL', label: `All (${orders.length})` },
            { id: 'SALE', label: 'Sales' },
            { id: 'ESTIMATION', label: 'Estimation' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                filter === tab.id
                  ? 'bg-[#1B2358] text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          className="p-2 rounded-xl bg-slate-100 text-slate-700 active:scale-95"
          title="Refresh Orders"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Orders List */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 pb-24">
        {loading && orders.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-400 font-semibold">
            Loading synced orders...
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <Package size={36} className="mx-auto text-slate-300" />
            <div className="text-sm font-bold text-slate-500">No orders yet</div>
            <div className="text-xs text-slate-400">
              Take an order from the Order Entry tab to sync it automatically.
            </div>
          </div>
        ) : (
          filtered.map((order) => {
            const isConverted = order.status === 'Converted';
            const isEst = order.orderType === 'ESTIMATION';
            const isCredit = order.paymentMode?.name?.toLowerCase() === 'credit';
            return (
              <div
                key={order.id}
                onClick={() => setSelectedOrder(order)}
                className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm active:scale-[0.99] transition-transform cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm text-[#1B2358]">
                        {order.orderNo}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                          isEst
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {isEst ? 'ESTIMATION' : 'SALES'}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                          isCredit
                            ? 'bg-purple-100 text-purple-800'
                            : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {order.paymentMode?.name || 'Cash'}
                      </span>
                    </div>
                    <div className="font-bold text-sm text-slate-900 mt-1">
                      {order.customer?.name || 'Cash Customer'}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {new Date(order.createdAt || order.date).toLocaleString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      • {order.items?.length || 0} item(s)
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-base font-black text-emerald-600">
                      ₹ {Number(order.grandTotal || 0).toFixed(2)}
                    </div>
                    <div className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {isConverted ? (
                        <>
                          <CheckCircle2 size={11} className="text-emerald-600" />
                          <span className="text-emerald-700">
                            {order.convertedRef ? `Converted (${order.convertedRef})` : 'Converted'}
                          </span>
                        </>
                      ) : (
                        <>
                          <Clock size={11} className="text-amber-500" />
                          <span className="text-amber-700">Pending</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Order Detail Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex flex-col justify-end sm:justify-center">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-h-[85vh] flex flex-col overflow-hidden sm:max-w-lg sm:mx-auto w-full">
            <div className="bg-[#1B2358] text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-base">{selectedOrder.orderNo}</h3>
                <p className="text-xs text-indigo-200">{selectedOrder.customer?.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 p-3 rounded-2xl border border-slate-200 text-xs">
                <div>
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Type</div>
                  <div className="font-extrabold text-slate-800">{selectedOrder.orderType}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Payment</div>
                  <div className="font-extrabold text-slate-800">
                    {selectedOrder.paymentMode?.name || 'Cash'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Status</div>
                  <div className="font-extrabold text-slate-800">{selectedOrder.status}</div>
                </div>
              </div>

              {selectedOrder.notes && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-xs text-amber-900">
                  <span className="font-bold">Notes:</span> {selectedOrder.notes}
                </div>
              )}

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                {(selectedOrder.items || []).map((item: any, idx: number) => (
                  <div key={item.id || idx} className="p-3 flex justify-between items-center bg-white">
                    <div>
                      <div className="font-bold text-xs text-slate-900">
                        {item.product?.name || `Product #${item.productId}`}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Qty: {Number(item.quantity)} {item.product?.unit?.shortCode || ''} × ₹{' '}
                        {Number(item.rate).toFixed(2)}
                        {Number(item.freeQuantity) > 0 && ` (+${Number(item.freeQuantity)} Free)`}
                      </div>
                    </div>
                    <div className="font-extrabold text-xs text-slate-900">
                      ₹ {Number(item.amount).toFixed(2)}
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-slate-900 text-white rounded-2xl p-4 flex justify-between items-center">
                <span className="text-xs font-bold text-slate-300">Order Grand Total</span>
                <span className="text-lg font-black">
                  ₹ {Number(selectedOrder.grandTotal || 0).toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

