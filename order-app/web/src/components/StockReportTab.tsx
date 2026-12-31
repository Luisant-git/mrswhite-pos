import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Calendar, RefreshCw, Download, Share2, Package, Search, X, Loader2 } from 'lucide-react';
import { apiRequest } from '../api';
import { downloadStockReportPdf, shareStockReportPdf } from '../utils/pdf';

interface StockReportTabProps {
  orders?: any[];
  shopInfo?: any;
  currentUser?: any;
  onSessionExpired: () => void;
}

const toLocalYmd = (value: any): string => {
  const d = value ? new Date(value) : new Date();
  if (isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function buildLocalStockReport(
  orders: any[],
  date: string,
  orderType: 'ALL' | 'SALE' | 'ESTIMATION',
  userId?: number,
) {
  const matchingOrders = (orders || []).filter((order) => {
    if (order?.status === 'Cancelled') return false;
    if (orderType !== 'ALL' && order?.orderType !== orderType) return false;
    if (userId && userId > 0 && Number(order?.userId) !== Number(userId)) {
      return false;
    }
    const orderYmd = toLocalYmd(order?.createdAt || order?.date);
    return !date || orderYmd === date;
  });

  const map = new Map<number, any>();
  for (const order of matchingOrders) {
    for (const item of order.items || []) {
      const prodId = Number(item.productId);
      const qty = Number(item.quantity) || 0;
      const freeQty = Number(item.freeQuantity) || 0;
      const amt = Number(item.amount) || 0;

      if (!map.has(prodId)) {
        map.set(prodId, {
          productId: prodId,
          productName: item.product?.name || `Product #${prodId}`,
          productCode: item.product?.code || '',
          unit: item.product?.unit?.shortCode || item.product?.unit?.name || 'Nos',
          currentStock: Number(item.product?.currentStock || 0),
          totalQuantity: 0,
          totalFreeQuantity: 0,
          totalOverallQty: 0,
          totalAmount: 0,
          orderIds: new Set<number>(),
        });
      }
      const entry = map.get(prodId)!;
      entry.totalQuantity = Number((entry.totalQuantity + qty).toFixed(2));
      entry.totalFreeQuantity = Number((entry.totalFreeQuantity + freeQty).toFixed(2));
      entry.totalOverallQty = Number((entry.totalOverallQty + qty + freeQty).toFixed(2));
      entry.totalAmount = Number((entry.totalAmount + amt).toFixed(2));
      entry.orderIds.add(order.id);
    }
  }

  const items = Array.from(map.values())
    .map(({ orderIds, ...rest }) => ({ ...rest, orderCount: orderIds.size }))
    .sort((a, b) => b.totalOverallQty - a.totalOverallQty);

  return {
    summary: {
      date,
      totalOrders: matchingOrders.length,
      totalProducts: items.length,
      totalQuantity: Number(items.reduce((s, i) => s + i.totalQuantity, 0).toFixed(2)),
      totalFreeQuantity: Number(items.reduce((s, i) => s + i.totalFreeQuantity, 0).toFixed(2)),
      totalOverallQty: Number(items.reduce((s, i) => s + i.totalOverallQty, 0).toFixed(2)),
      totalAmount: Number(matchingOrders.reduce((s, o) => s + Number(o.grandTotal || 0), 0).toFixed(2)),
    },
    items,
  };
}

export const StockReportTab: React.FC<StockReportTabProps> = ({
  orders = [],
  shopInfo,
  currentUser,
  onSessionExpired,
}) => {
  const ownUserId = currentUser?.id > 0 ? Number(currentUser.id) : undefined;
  const userLabel = currentUser?.name || currentUser?.username || 'My Orders';

  const [date, setDate] = useState(() => toLocalYmd(new Date()));
  const [orderType, setOrderType] = useState<'ALL' | 'SALE' | 'ESTIMATION'>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyPdfMode, setBusyPdfMode] = useState<'save' | 'share' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(''), 3000);
    return () => clearTimeout(timer);
  }, [error]);
  const [report, setReport] = useState<{ summary: any; items: any[] }>(() =>
    buildLocalStockReport(orders, toLocalYmd(new Date()), 'ALL', ownUserId),
  );

  const handleReportPdf = async (mode: 'save' | 'share') => {
    if (busyPdfMode || report.items.length === 0) return;
    setBusyPdfMode(mode);
    setError('');
    try {
      const label = `${orderType} • ${userLabel}`;
      if (mode === 'share') {
        await shareStockReportPdf(report, label, shopInfo);
      } else {
        await downloadStockReportPdf(report, label, shopInfo);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to generate PDF.');
    } finally {
      setBusyPdfMode(null);
    }
  };

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (date) params.set('date', date);
      if (orderType !== 'ALL') params.set('orderType', orderType);
      if (ownUserId) params.set('userId', String(ownUserId));
      const data = await apiRequest<{ summary: any; items: any[] }>(
        `/orders/report/stock-summary?${params.toString()}`,
      );
      setReport(
        data && Array.isArray(data.items)
          ? data
          : buildLocalStockReport(orders, date, orderType, ownUserId),
      );
    } catch (err: any) {
      if (err?.message === 'SESSION_EXPIRED') {
        onSessionExpired();
      } else {
        // Fallback to aggregating loaded orders if server has not deployed /orders/report/stock-summary yet
        setReport(buildLocalStockReport(orders, date, orderType, ownUserId));
      }
    } finally {
      setLoading(false);
    }
  }, [date, orderType, ownUserId, orders, onSessionExpired]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return report.items;
    return report.items.filter(
      (item) =>
        item.productName?.toLowerCase().includes(q) ||
        item.productCode?.toLowerCase().includes(q),
    );
  }, [report.items, search]);

  return (
    <div className="flex flex-col h-full bg-[#F3F5F9]">
      {/* Top Filters */}
      <div className="bg-white px-3.5 py-3 border-b border-slate-200 space-y-2.5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 min-w-0">
            <Calendar size={14} className="text-[#1B2358] shrink-0" />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-900 focus:outline-none min-w-0"
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={fetchReport}
              className="min-w-[34px] min-h-[34px] p-2 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center active:scale-95"
              title="Refresh Report"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              disabled={report.items.length === 0 || busyPdfMode !== null}
              onClick={() => handleReportPdf('save')}
              className="min-h-[34px] px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-[#1B2358] border border-indigo-200 text-[11px] font-bold whitespace-nowrap flex items-center gap-1 active:scale-95"
            >
              {busyPdfMode === 'save' ? (
                <Loader2 size={13} className="shrink-0 animate-spin" />
              ) : (
                <Download size={13} className="shrink-0" />
              )}
              {busyPdfMode === 'save' ? 'Preparing...' : 'Stock PDF'}
            </button>
            <button
              type="button"
              disabled={report.items.length === 0 || busyPdfMode !== null}
              onClick={() => handleReportPdf('share')}
              className="min-h-[34px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-bold whitespace-nowrap flex items-center gap-1 active:scale-95 shadow-sm"
            >
              {busyPdfMode === 'share' ? (
                <Loader2 size={13} className="shrink-0 animate-spin" />
              ) : (
                <Share2 size={13} className="shrink-0" />
              )}
              {busyPdfMode === 'share' ? 'Sharing...' : 'Share'}
            </button>
          </div>
        </div>

        {/* Order Type Pills */}
        <div className="flex items-center gap-1.5">
          {[
            { id: 'ALL', label: 'All Orders' },
            { id: 'SALE', label: 'Sales' },
            { id: 'ESTIMATION', label: 'Estimation' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setOrderType(tab.id as any)}
              className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${
                orderType === tab.id
                  ? 'bg-[#1B2358] text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search Product inside report */}
        <div className="relative">
          <Search size={15} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product in report..."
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

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-2 px-3.5 pt-3 shrink-0">
        <div className="bg-white rounded-2xl p-2.5 border border-slate-200/80 text-center min-w-0">
          <div className="text-[10px] font-bold text-slate-400 uppercase truncate">Orders</div>
          <div className="text-base font-black text-[#1B2358] tabular-nums truncate">
            {report.summary?.totalOrders || 0}
          </div>
        </div>
        <div className="bg-white rounded-2xl p-2.5 border border-slate-200/80 text-center min-w-0">
          <div className="text-[10px] font-bold text-slate-400 uppercase truncate">Overall Qty</div>
          <div className="text-base font-black text-emerald-600 tabular-nums truncate">
            {report.summary?.totalOverallQty || 0}
          </div>
        </div>
        <div className="bg-white rounded-2xl p-2.5 border border-slate-200/80 text-center min-w-0">
          <div className="text-[10px] font-bold text-slate-400 uppercase truncate">Total Value</div>
          <div className="text-sm font-black text-slate-900 tabular-nums truncate">
            ₹ {Number(report.summary?.totalAmount || 0).toFixed(0)}
          </div>
        </div>
      </div>

      {/* Product Breakdown List */}
      <div className="flex-1 overflow-y-auto px-3 py-2.5 pb-4 space-y-2">
        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl">
            {error}
          </div>
        )}

        {loading && report.items.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-400 font-semibold">
            Loading stock report...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <Package size={36} className="mx-auto text-slate-300" />
            <div className="text-sm font-bold text-slate-500">No ordered products on {date}</div>
            <div className="text-xs text-slate-400">
              Take orders to see overall product quantities aggregated here.
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {filteredItems.map((item) => (
            <div
              key={item.productId}
              className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-sm flex items-center justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="font-extrabold text-sm text-slate-900 truncate">
                  {item.productName}
                </div>
                <div className="text-[11px] text-slate-400 font-medium mt-0.5">
                  {item.productCode || `#${item.productId}`} • {item.unit} • {item.orderCount} order(s)
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                      Number(item.currentStock) <= 0
                        ? 'bg-red-50 text-red-700 border-red-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    Rem. Stock: {item.currentStock}
                  </span>
                  {item.totalFreeQuantity > 0 && (
                    <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                      {item.totalQuantity} + {item.totalFreeQuantity} Free
                    </span>
                  )}
                </div>
              </div>

              <div className="text-right shrink-0 space-y-1">
                <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-indigo-50 border border-indigo-200 text-[#1B2358] font-black text-sm">
                  {item.totalOverallQty} {item.unit}
                </div>
                <div className="text-xs font-bold text-emerald-600">
                  ₹ {Number(item.totalAmount || 0).toFixed(2)}
                </div>
              </div>
            </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

