import React, { useState, useMemo, useEffect } from 'react';
import { Package, X, CheckCircle2, Clock, Download, Share2, Search, Loader2, Pencil } from 'lucide-react';
import { downloadOrderCopyPdf, shareOrderCopyPdf } from '../utils/pdf';

interface SavedOrdersTabProps {
  orders: any[];
  loading: boolean;
  shopInfo?: any;
  currentUser?: any;
  canEdit?: boolean;
  onEditOrder?: (order: any) => void;
  onRefresh: () => void;
}

export const SavedOrdersTab: React.FC<SavedOrdersTabProps> = ({
  orders,
  loading,
  shopInfo,
  currentUser,
  canEdit = false,
  onEditOrder,
}) => {
  const [filter, setFilter] = useState<'ALL' | 'SALE' | 'ESTIMATION' | 'PENDING'>('ALL');
  const [search, setSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [busyPdfKey, setBusyPdfKey] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState('');

  useEffect(() => {
    if (!pdfError) return;
    const timer = setTimeout(() => setPdfError(''), 3000);
    return () => clearTimeout(timer);
  }, [pdfError]);

  const runPdfAction = async (key: string, action: () => Promise<void>) => {
    if (busyPdfKey) return;
    setBusyPdfKey(key);
    setPdfError('');
    try {
      await action();
    } catch (err: any) {
      setPdfError(err?.message || 'Unable to generate PDF.');
    } finally {
      setBusyPdfKey(null);
    }
  };

  const scopedOrders = useMemo(() => {
    if (currentUser?.id > 0) {
      return orders.filter((o) => Number(o.userId) === Number(currentUser.id));
    }
    return orders;
  }, [orders, currentUser]);

  const saleCount = useMemo(
    () => scopedOrders.filter((o) => o.orderType === 'SALE').length,
    [scopedOrders],
  );
  const estCount = useMemo(
    () => scopedOrders.filter((o) => o.orderType === 'ESTIMATION').length,
    [scopedOrders],
  );
  const pendingCount = useMemo(
    () => scopedOrders.filter((o) => o.status !== 'Converted').length,
    [scopedOrders],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedOrders.filter((o) => {
      if (filter === 'SALE' && o.orderType !== 'SALE') return false;
      if (filter === 'ESTIMATION' && o.orderType !== 'ESTIMATION') return false;
      if (filter === 'PENDING' && o.status === 'Converted') return false;
      if (!q) return true;
      return (
        o.orderNo?.toLowerCase().includes(q) ||
        o.customer?.name?.toLowerCase().includes(q) ||
        o.paymentMode?.name?.toLowerCase().includes(q)
      );
    });
  }, [scopedOrders, filter, search]);

  return (
    <div className="flex flex-col h-full bg-[#F3F5F9]">
      {/* Filter & Search Bar */}
      <div className="bg-white px-3 py-2.5 border-b border-slate-200 space-y-2 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {[
            { id: 'ALL', label: `All (${scopedOrders.length})` },
            { id: 'SALE', label: `Sales (${saleCount})` },
            { id: 'ESTIMATION', label: `Est. (${estCount})` },
            { id: 'PENDING', label: `Pending (${pendingCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors ${filter === tab.id
                  ? 'bg-[#1B2358] text-white'
                  : 'bg-slate-100 text-slate-600'
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search size={15} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order # or customer..."
            className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-[#1B2358] focus:bg-white"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="p-1.5 text-slate-400 absolute right-1 top-1/2 -translate-y-1/2"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Orders List */}
      <div className="flex-1 overflow-y-auto px-3 py-2.5 pb-4">
        {pdfError && (
          <div className="mb-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl flex items-center justify-between gap-2">
            <span>{pdfError}</span>
            <button type="button" onClick={() => setPdfError('')} className="shrink-0 p-1">
              <X size={14} />
            </button>
          </div>
        )}
        {loading && orders.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-400 font-semibold">
            Loading synced orders...
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <Package size={36} className="mx-auto text-slate-300" />
            <div className="text-sm font-bold text-slate-500">No matching orders</div>
            <div className="text-xs text-slate-400">
              Take an order from Order Entry to sync it automatically.
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {filtered.map((order) => {
            const isConverted = order.status === 'Converted';
            const isEst = order.orderType === 'ESTIMATION';
            const isCredit = order.paymentMode?.name?.toLowerCase() === 'credit';
            return (
              <div
                key={order.id}
                onClick={() => setSelectedOrder(order)}
                className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-sm active:scale-[0.99] transition-transform cursor-pointer space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-extrabold text-[13px] text-[#1B2358]">
                        {order.orderNo}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${isEst
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                          }`}
                      >
                        {isEst ? 'EST' : 'SALES'}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${isCredit
                            ? 'bg-purple-100 text-purple-800'
                            : 'bg-sky-100 text-sky-800'
                          }`}
                      >
                        {order.paymentMode?.name || 'Cash'}
                      </span>
                    </div>
                    <div className="font-bold text-sm text-slate-900 mt-1 truncate">
                      {order.customer?.name || 'Cash Customer'}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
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
                    <div className="text-sm sm:text-base font-black text-emerald-600 tabular-nums">
                      ₹ {Number(order.grandTotal || 0).toFixed(2)}
                    </div>
                    <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {isConverted ? (
                        <>
                          <CheckCircle2 size={11} className="text-emerald-600" />
                          <span className="text-emerald-700">
                            {order.convertedRef || 'Converted'}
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

                {/* Action Row */}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-slate-400 truncate hidden min-[410px]:inline">
                    Tap for details
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                    {canEdit && order.status !== 'Converted' && order.status !== 'Cancelled' && onEditOrder && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditOrder(order);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold whitespace-nowrap flex items-center gap-1 active:scale-95 min-h-[34px]"
                      >
                        <Pencil size={12} className="shrink-0" /> Edit
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyPdfKey !== null}
                      onClick={(e) => {
                        e.stopPropagation();
                        runPdfAction(`save-${order.id}`, () => downloadOrderCopyPdf(order, shopInfo));
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 disabled:opacity-60 text-[#1B2358] border border-indigo-200 text-[11px] font-bold whitespace-nowrap flex items-center gap-1.5 active:scale-95 min-h-[34px]"
                    >
                      {busyPdfKey === `save-${order.id}` ? (
                        <Loader2 size={13} className="shrink-0 animate-spin" />
                      ) : (
                        <Download size={13} className="shrink-0" />
                      )}
                      {busyPdfKey === `save-${order.id}` ? 'Preparing...' : 'Order Copy'}
                    </button>
                    <button
                      type="button"
                      disabled={busyPdfKey !== null}
                      onClick={(e) => {
                        e.stopPropagation();
                        runPdfAction(`share-${order.id}`, () => shareOrderCopyPdf(order, shopInfo));
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-[11px] font-bold whitespace-nowrap flex items-center gap-1.5 active:scale-95 min-h-[34px] shadow-sm"
                    >
                      {busyPdfKey === `share-${order.id}` ? (
                        <Loader2 size={13} className="shrink-0 animate-spin" />
                      ) : (
                        <Share2 size={13} className="shrink-0" />
                      )}
                      {busyPdfKey === `share-${order.id}` ? 'Sharing...' : 'Share'}
                    </button>
                  </div>
                </div>
              </div>
            );
            })}
          </div>
        )}
      </div>

      {/* Order Detail Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex flex-col justify-end sm:justify-center">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-h-[88dvh] flex flex-col overflow-hidden w-full max-w-md mx-auto">
            <div className="bg-[#1B2358] text-white px-5 py-4 flex items-center justify-between">
              <div className="min-w-0 pr-2">
                <h3 className="font-extrabold text-base">{selectedOrder.orderNo}</h3>
                <p className="text-xs text-indigo-200 truncate">{selectedOrder.customer?.name}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {canEdit &&
                  selectedOrder.status !== 'Converted' &&
                  selectedOrder.status !== 'Cancelled' &&
                  onEditOrder && (
                    <button
                      type="button"
                      onClick={() => {
                        const orderToEdit = selectedOrder;
                        setSelectedOrder(null);
                        onEditOrder(orderToEdit);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-900 font-extrabold text-xs flex items-center gap-1 active:scale-95"
                    >
                      <Pencil size={12} /> Edit
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 pb-safe">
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
                  <div key={item.id || idx} className="p-3 flex justify-between items-center gap-2 bg-white">
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-slate-900 truncate">
                        {item.product?.name || `Product #${item.productId}`}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Qty: {Number(item.quantity)} {item.product?.unit?.shortCode || ''} × ₹{' '}
                        {Number(item.rate).toFixed(2)}
                        {Number(item.freeQuantity) > 0 && ` (+${Number(item.freeQuantity)} Free)`}
                      </div>
                    </div>
                    <div className="font-extrabold text-xs text-slate-900 tabular-nums shrink-0">
                      ₹ {Number(item.amount).toFixed(2)}
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-slate-900 text-white rounded-2xl p-4 flex justify-between items-center">
                <span className="text-xs font-bold text-slate-300">Order Grand Total</span>
                <span className="text-lg font-black tabular-nums">
                  ₹ {Number(selectedOrder.grandTotal || 0).toFixed(2)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busyPdfKey !== null}
                  onClick={() =>
                    runPdfAction(`modal-save-${selectedOrder.id}`, () =>
                      downloadOrderCopyPdf(selectedOrder, shopInfo),
                    )
                  }
                  className="w-full bg-[#1B2358] hover:bg-[#242F75] disabled:opacity-60 active:scale-[0.98] text-white py-3 px-2 rounded-2xl font-bold text-xs whitespace-nowrap flex items-center justify-center gap-1.5 shadow"
                >
                  {busyPdfKey === `modal-save-${selectedOrder.id}` ? (
                    <Loader2 size={14} className="shrink-0 animate-spin" />
                  ) : (
                    <Download size={14} className="shrink-0" />
                  )}
                  {busyPdfKey === `modal-save-${selectedOrder.id}` ? 'Preparing...' : 'Order Copy PDF'}
                </button>
                <button
                  type="button"
                  disabled={busyPdfKey !== null}
                  onClick={() =>
                    runPdfAction(`modal-share-${selectedOrder.id}`, () =>
                      shareOrderCopyPdf(selectedOrder, shopInfo),
                    )
                  }
                  className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 active:scale-[0.98] text-white py-3 px-2 rounded-2xl font-bold text-xs whitespace-nowrap flex items-center justify-center gap-1.5 shadow"
                >
                  {busyPdfKey === `modal-share-${selectedOrder.id}` ? (
                    <Loader2 size={14} className="shrink-0 animate-spin" />
                  ) : (
                    <Share2 size={14} className="shrink-0" />
                  )}
                  {busyPdfKey === `modal-share-${selectedOrder.id}` ? 'Sharing...' : 'Share PDF'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
