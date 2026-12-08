import React, { useState, useMemo, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Download,
  Package,
  Calendar,
  Search,
  RefreshCw,
  Filter,
  X,
  ClipboardList,
  RotateCcw,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import ReportTabs from '../../components/ReportTabs';
import { exportToExcel } from '../../utils/exportExcel';
import { exportTableToPdf, type PdfColumn } from '../../utils/exportPdf';
import { useSettings } from '../../contexts/SettingsContext';
import PaginationControls from '../../components/PaginationControls';
import TableLoader from '../../components/TableLoader';
import { getMalaysiaDateStr } from '../../utils/date';

interface OrderStockItem {
  productId: number;
  productName: string;
  productCode: string;
  unit: string;
  currentStock: number;
  totalQuantity: number;
  totalFreeQuantity: number;
  totalOverallQty: number;
  totalAmount: number;
  orderCount: number;
}

interface OrderStockSummary {
  totalOrders: number;
  totalProducts: number;
  totalQuantity: number;
  totalFreeQuantity: number;
  totalOverallQty: number;
  totalAmount: number;
}

function aggregateOrdersLocally(
  orders: any[],
  fromDate: string,
  toDate: string,
  orderType: string,
  statusFilter: string,
  userIdFilter: string,
): { summary: OrderStockSummary; items: OrderStockItem[] } {
  const filteredOrders = orders.filter((o) => {
    if (!o || o.status === 'Cancelled') return false;
    if (orderType !== 'ALL' && o.orderType !== orderType) return false;
    if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
    if (userIdFilter !== 'ALL' && String(o.userId) !== String(userIdFilter)) return false;

    const rawDate = o.date || o.createdAt;
    if ((fromDate || toDate) && rawDate) {
      const dStr = new Date(rawDate).toISOString().split('T')[0];
      if (fromDate && dStr < fromDate) return false;
      if (toDate && dStr > toDate) return false;
    }
    return true;
  });

  const map = new Map<number, OrderStockItem & { orderIds: Set<number> }>();

  for (const order of filteredOrders) {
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
          orderCount: 0,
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

  const items: OrderStockItem[] = Array.from(map.values())
    .map(({ orderIds, ...rest }) => ({
      ...rest,
      orderCount: orderIds.size,
    }))
    .sort((a, b) => b.totalOverallQty - a.totalOverallQty);

  const summary: OrderStockSummary = {
    totalOrders: filteredOrders.length,
    totalProducts: items.length,
    totalQuantity: Number(items.reduce((s, i) => s + i.totalQuantity, 0).toFixed(2)),
    totalFreeQuantity: Number(items.reduce((s, i) => s + i.totalFreeQuantity, 0).toFixed(2)),
    totalOverallQty: Number(items.reduce((s, i) => s + i.totalOverallQty, 0).toFixed(2)),
    totalAmount: Number(
      filteredOrders.reduce((s, o) => s + Number(o.grandTotal || 0), 0).toFixed(2),
    ),
  };

  return { summary, items };
}

const OrderStockReport: React.FC = () => {
  const navigate = useNavigate();
  const { formatCurrency, settings } = useSettings();
  const today = getMalaysiaDateStr();

  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [orderType, setOrderType] = useState<'ALL' | 'SALE' | 'ESTIMATION'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Pending' | 'Converted'>('ALL');
  const [selectedUserId, setSelectedUserId] = useState<string>('ALL');
  const [quickSearch, setQuickSearch] = useState('');

  const { data: usersList = [] } = useQuery({
    queryKey: ['usersList'],
    queryFn: async () => {
      try {
        const { data } = await api.get('/users');
        return Array.isArray(data) ? data : [];
      } catch {
        return [];
      }
    },
  });
  const [entriesPerPage, setEntriesPerPage] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        navigate('/dashboard');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigate]);

  const datePresets = useMemo(() => {
    const todayStr = getMalaysiaDateStr();
    const now = new Date();
    const pad = (n: number) => n.toString().padStart(2, '0');
    const toYMD = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    const yesterdayStr = toYMD(y);

    const w = new Date(now);
    w.setDate(now.getDate() - 6);
    const weekStartStr = toYMD(w);

    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthFirstStr = toYMD(firstDay);

    return {
      today: { from: todayStr, to: todayStr },
      yesterday: { from: yesterdayStr, to: yesterdayStr },
      week: { from: weekStartStr, to: todayStr },
      month: { from: monthFirstStr, to: todayStr },
      all: { from: '', to: '' },
    };
  }, []);

  const isPresetActive = (key: keyof typeof datePresets) =>
    fromDate === datePresets[key].from && toDate === datePresets[key].to;

  const applyPreset = (key: keyof typeof datePresets) => {
    setFromDate(datePresets[key].from);
    setToDate(datePresets[key].to);
    setCurrentPage(1);
  };

  const {
    data: reportData = {
      summary: {
        totalOrders: 0,
        totalProducts: 0,
        totalQuantity: 0,
        totalFreeQuantity: 0,
        totalOverallQty: 0,
        totalAmount: 0,
      },
      items: [] as OrderStockItem[],
    },
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['orderStockReport', fromDate, toDate, orderType, statusFilter, selectedUserId],
    queryFn: async () => {
      try {
        const { data } = await api.get('/orders/report/stock-summary', {
          params: {
            fromDate: fromDate || undefined,
            toDate: toDate || undefined,
            all: !fromDate && !toDate ? 'true' : undefined,
            orderType: orderType !== 'ALL' ? orderType : undefined,
            status: statusFilter !== 'ALL' ? statusFilter : undefined,
            userId: selectedUserId !== 'ALL' ? selectedUserId : undefined,
          },
        });
        if (data && Array.isArray(data.items)) {
          return data;
        }
      } catch (err: any) {
        if (err?.response?.status !== 404) {
          throw err;
        }
      }

      // Fallback when backend has not yet exposed /orders/report/stock-summary
      const { data: allOrders } = await api.get('/orders');
      return aggregateOrdersLocally(
        Array.isArray(allOrders) ? allOrders : [],
        fromDate,
        toDate,
        orderType,
        statusFilter,
        selectedUserId,
      );
    },
  });

  const filteredItems = useMemo(() => {
    const list: OrderStockItem[] = reportData.items || [];
    if (!quickSearch.trim()) return list;
    const q = quickSearch.toLowerCase();
    return list.filter(
      (item) =>
        item.productName.toLowerCase().includes(q) ||
        (item.productCode || '').toLowerCase().includes(q),
    );
  }, [reportData.items, quickSearch]);

  const totals = useMemo(() => {
    const qty = filteredItems.reduce((s, i) => s + (Number(i.totalQuantity) || 0), 0);
    const free = filteredItems.reduce((s, i) => s + (Number(i.totalFreeQuantity) || 0), 0);
    const overall = filteredItems.reduce((s, i) => s + (Number(i.totalOverallQty) || 0), 0);
    const amount = filteredItems.reduce((s, i) => s + (Number(i.totalAmount) || 0), 0);
    return {
      qty: Number(qty.toFixed(2)),
      free: Number(free.toFixed(2)),
      overall: Number(overall.toFixed(2)),
      amount: Number(amount.toFixed(2)),
    };
  }, [filteredItems]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / entriesPerPage));
  const paginatedItems = filteredItems.slice(
    (currentPage - 1) * entriesPerPage,
    currentPage * entriesPerPage,
  );

  const isReset =
    fromDate === today &&
    toDate === today &&
    orderType === 'ALL' &&
    statusFilter === 'ALL' &&
    selectedUserId === 'ALL' &&
    !quickSearch;

  const handleReset = () => {
    setFromDate(today);
    setToDate(today);
    setOrderType('ALL');
    setStatusFilter('ALL');
    setSelectedUserId('ALL');
    setQuickSearch('');
    setCurrentPage(1);
  };

  const selectedVehicleLabel = useMemo(() => {
    if (selectedUserId === 'ALL') return 'All Users';
    const u = usersList.find((x: any) => String(x.id) === String(selectedUserId));
    if (!u) return 'Selected User';
    return u.name || u.username;
  }, [selectedUserId, usersList]);

  const dateRangeLabel =
    fromDate && toDate
      ? fromDate === toDate
        ? fromDate
        : `${fromDate} to ${toDate}`
      : fromDate
        ? `From ${fromDate}`
        : toDate
          ? `Up to ${toDate}`
          : 'All Dates';

  const handleExportExcel = () => {
    if (filteredItems.length === 0) return;
    const rows = filteredItems.map((item, idx) => ({
      'S.No': idx + 1,
      'Item Code': item.productCode || '-',
      'Product Name': item.productName,
      Unit: item.unit,
      Orders: item.orderCount,
      'Order Qty': item.totalQuantity,
      'Free Qty': item.totalFreeQuantity,
      'Overall Qty': item.totalOverallQty,
      'Current Stock': item.currentStock,
      'Order Value': formatCurrency(item.totalAmount),
    }));
    rows.push({
      'S.No': '' as any,
      'Item Code': '',
      'Product Name': 'TOTAL',
      Unit: '',
      Orders: reportData.summary?.totalOrders ?? '',
      'Order Qty': totals.qty,
      'Free Qty': totals.free,
      'Overall Qty': totals.overall,
      'Current Stock': '' as any,
      'Order Value': formatCurrency(totals.amount),
    });

    exportToExcel(rows, `Order_Stock_Report_${dateRangeLabel.replace(/\s+/g, '_')}`, {
      shopName: settings?.shopName || 'MY SHOP',
      title: `Order Stock Report (${dateRangeLabel} | ${orderType} | ${selectedVehicleLabel})`,
      totalCount: filteredItems.length,
    });
  };

  const handleExportPdf = () => {
    if (filteredItems.length === 0) return;
    const cols: PdfColumn[] = [
      { header: 'S.No', dataKey: 'sno' },
      { header: 'Item Code', dataKey: 'productCode' },
      { header: 'Product Name', dataKey: 'productName' },
      { header: 'Unit', dataKey: 'unit' },
      { header: 'Orders', dataKey: 'orderCount' },
      { header: 'Order Qty', dataKey: 'totalQuantity' },
      { header: 'Free Qty', dataKey: 'totalFreeQuantity' },
      { header: 'Overall Qty', dataKey: 'totalOverallQty' },
      { header: 'Curr. Stock', dataKey: 'currentStock' },
      { header: 'Order Value', dataKey: 'formattedValue' },
    ];
    const pdfRows = filteredItems.map((item, idx) => ({
      sno: idx + 1,
      productCode: item.productCode || '-',
      productName: item.productName,
      unit: item.unit,
      orderCount: item.orderCount,
      totalQuantity: item.totalQuantity,
      totalFreeQuantity: item.totalFreeQuantity,
      totalOverallQty: item.totalOverallQty,
      currentStock: item.currentStock,
      formattedValue: formatCurrency(item.totalAmount),
    }));
    pdfRows.push({
      sno: '' as any,
      productCode: '',
      productName: 'TOTAL',
      unit: '',
      orderCount: reportData.summary?.totalOrders ?? '',
      totalQuantity: totals.qty,
      totalFreeQuantity: totals.free,
      totalOverallQty: totals.overall,
      currentStock: '' as any,
      formattedValue: formatCurrency(totals.amount),
    });

    exportTableToPdf(
      cols,
      pdfRows,
      `Order_Stock_Report_${dateRangeLabel.replace(/\s+/g, '_')}`,
      `Order Stock Report (${dateRangeLabel} | ${orderType} | ${selectedVehicleLabel})`,
      settings?.shopName,
      `${filteredItems.length} Products / ${totals.overall} Overall Qty`,
    );
  };

  return (
    <div className="absolute inset-0 bg-[#F8FAFC] flex flex-col font-sans overflow-y-auto lg:overflow-hidden z-10 p-2 sm:p-4">
      <ReportTabs />

      {/* Mobile Quick Bar */}
      <div className="md:hidden space-y-2 mb-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setCurrentPage(1);
            }}
            className="flex-1 min-w-0 px-2 py-1.5 border border-[#CBD5E1] rounded text-[12px] font-bold text-black bg-white"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setCurrentPage(1);
            }}
            className="flex-1 min-w-0 px-2 py-1.5 border border-[#CBD5E1] rounded text-[12px] font-bold text-black bg-white"
          />
          <button
            type="button"
            onClick={() => refetch()}
            className="shrink-0 bg-white border border-[#CBD5E1] text-[#0F172A] p-2 rounded shadow-sm active:scale-95"
            title="Refresh"
          >
            <RefreshCw size={15} className={isFetching ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={() => setIsFilterOpen(true)}
            className="flex items-center gap-1 shrink-0 bg-[#1E3A8A] text-white px-2.5 py-2 rounded text-[12px] font-bold shadow-sm active:scale-95"
          >
            <Filter size={15} />
          </button>
        </div>

        {/* Mobile Quick Presets + User Filter Pills + Search */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 custom-scrollbar">
          {(
            [
              { key: 'today', label: 'Today' },
              { key: 'yesterday', label: 'Yesterday' },
              { key: 'week', label: '7 Days' },
              { key: 'month', label: 'Month' },
              { key: 'all', label: 'All' },
            ] as const
          ).map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => applyPreset(preset.key)}
              className={`shrink-0 px-2.5 py-1 rounded text-[11px] font-bold border transition-colors ${
                isPresetActive(preset.key)
                  ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                  : 'bg-white text-black border-[#CBD5E1]'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {usersList.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 custom-scrollbar">
            <button
              type="button"
              onClick={() => {
                setSelectedUserId('ALL');
                setCurrentPage(1);
              }}
              className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                selectedUserId === 'ALL'
                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                  : 'bg-white text-slate-700 border-[#CBD5E1]'
              }`}
            >
              All Users
            </button>
            {usersList.map((u: any) => (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  setSelectedUserId(String(u.id));
                  setCurrentPage(1);
                }}
                className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                  String(selectedUserId) === String(u.id)
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-700 border-[#CBD5E1]'
                }`}
              >
                {u.name || u.username}
              </button>
            ))}
          </div>
        )}

        <div className="relative">
          <Search size={14} className="text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={quickSearch}
            onChange={(e) => {
              setQuickSearch(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search product name or item code..."
            className="w-full pl-8 pr-8 py-1.5 bg-white border border-[#CBD5E1] rounded text-[12px] font-bold text-black focus:outline-none focus:border-[#3B82F6]"
          />
          {quickSearch && (
            <button
              type="button"
              onClick={() => {
                setQuickSearch('');
                setCurrentPage(1);
              }}
              className="p-1 text-slate-400 absolute right-1 top-1/2 -translate-y-1/2"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Filter Overlay (Mobile Only) */}
      {isFilterOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-[9998] md:hidden"
          onClick={() => setIsFilterOpen(false)}
        />
      )}

      {/* Filter Section */}
      <div
        className={`bg-white border border-[#E2E8F0] shadow-sm rounded-md mb-2 p-3 sm:mb-3 shrink-0 ${
          isFilterOpen
            ? 'fixed inset-y-0 right-0 w-[290px] z-[9999] m-0 rounded-none rounded-l-xl overflow-y-auto shadow-2xl'
            : 'hidden md:block'
        }`}
      >
        <div className="flex justify-between items-center pb-3 border-b border-[#E2E8F0] mb-3 md:hidden">
          <h3 className="font-bold text-[15px] text-[#1E3A8A]">Filter Order Stock</h3>
          <button
            type="button"
            onClick={() => setIsFilterOpen(false)}
            className="p-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-full transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end mb-3">
          <div>
            <label className="flex items-center gap-1 text-[12px] text-black font-bold mb-1">
              <Calendar size={13} /> From Date
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded outline-none text-[13px] text-black font-bold focus:border-[#3B82F6]"
            />
          </div>

          <div>
            <label className="flex items-center gap-1 text-[12px] text-black font-bold mb-1">
              <Calendar size={13} /> To Date
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded outline-none text-[13px] text-black font-bold focus:border-[#3B82F6]"
            />
          </div>

          <div>
            <label className="flex items-center gap-1 text-[12px] text-black font-bold mb-1">
              Order Type
            </label>
            <select
              value={orderType}
              onChange={(e) => {
                setOrderType(e.target.value as any);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded outline-none text-[13px] text-black font-bold bg-white focus:border-[#3B82F6]"
            >
              <option value="ALL">All Orders</option>
              <option value="SALE">Sales Orders</option>
              <option value="ESTIMATION">Estimation Orders</option>
            </select>
          </div>

          <div>
            <label className="flex items-center gap-1 text-[12px] text-black font-bold mb-1">
              Order Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as any);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded outline-none text-[13px] text-black font-bold bg-white focus:border-[#3B82F6]"
            >
              <option value="ALL">All (Excl. Cancelled)</option>
              <option value="Pending">Pending Only</option>
              <option value="Converted">Converted Only</option>
            </select>
          </div>

          <div>
            <label className="flex items-center gap-1 text-[12px] text-black font-bold mb-1">
              Order User
            </label>
            <select
              value={selectedUserId}
              onChange={(e) => {
                setSelectedUserId(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded outline-none text-[13px] text-black font-bold bg-white focus:border-[#3B82F6]"
            >
              <option value="ALL">All Users</option>
              {usersList.map((u: any) => (
                <option key={u.id} value={u.id}>
                  {u.name || u.username}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="flex items-center gap-1 text-[12px] text-black font-bold mb-1">
              <Search size={13} /> Search Product
            </label>
            <input
              type="text"
              value={quickSearch}
              onChange={(e) => {
                setQuickSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Name or item code..."
              className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded outline-none text-[13px] text-black font-bold focus:border-[#3B82F6]"
            />
          </div>

          <div>
            <label className="flex items-center gap-1 text-[12px] text-black font-bold mb-1">
              Show
            </label>
            <select
              value={entriesPerPage}
              onChange={(e) => {
                setEntriesPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="w-full px-3 py-1.5 border border-[#CBD5E1] rounded outline-none text-[13px] text-black font-bold bg-white focus:border-[#3B82F6]"
            >
              <option value={10}>10 Entries</option>
              <option value={25}>25 Entries</option>
              <option value={50}>50 Entries</option>
              <option value={100}>100 Entries</option>
            </select>
          </div>
        </div>

        {/* Quick Presets + Action Controls */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pt-2 border-t border-dashed border-[#E2E8F0] gap-2">
          <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
            {(
              [
                { key: 'today', label: 'Today' },
                { key: 'yesterday', label: 'Yesterday' },
                { key: 'week', label: 'Last 7 Days' },
                { key: 'month', label: 'This Month' },
                { key: 'all', label: 'All Dates' },
              ] as const
            ).map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => applyPreset(preset.key)}
                className={`px-2.5 py-1 rounded text-[12px] font-bold border transition-colors ${
                  isPresetActive(preset.key)
                    ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                    : 'bg-[#F8FAFC] text-black border-[#CBD5E1] hover:bg-slate-100'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => {
                refetch();
                setIsFilterOpen(false);
              }}
              className="flex-1 sm:flex-none bg-[#0F172A] hover:bg-[#1E293B] text-white px-4 py-1.5 rounded-md flex items-center justify-center gap-1.5 text-[12px] font-bold transition-colors"
            >
              <RefreshCw size={13} className={isFetching ? 'animate-spin' : ''} /> Refresh
            </button>
            <button
              type="button"
              onClick={() => {
                handleReset();
                setIsFilterOpen(false);
              }}
              className={`flex-1 sm:flex-none flex items-center justify-center gap-1 px-3 py-1.5 rounded-md text-[12px] font-bold transition-colors shadow-sm border ${
                !isReset
                  ? 'bg-white text-red-600 border-red-200 hover:bg-red-50'
                  : 'bg-white text-black border-[#CBD5E1] hover:bg-gray-100'
              }`}
            >
              <RotateCcw size={13} /> Reset
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 mb-2 sm:mb-3 shrink-0">
        <div className="bg-white border border-[#E2E8F0] rounded-md px-3 py-2 sm:py-2.5 shadow-sm min-w-0">
          <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase truncate">
            Total Orders
          </p>
          <p className="text-base sm:text-xl font-extrabold text-[#0F172A] tabular-nums truncate">
            {reportData.summary?.totalOrders ?? 0}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-md px-3 py-2 sm:py-2.5 shadow-sm min-w-0">
          <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase truncate">
            Ordered Products
          </p>
          <p className="text-base sm:text-xl font-extrabold text-[#1E3A8A] tabular-nums truncate">
            {filteredItems.length}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-md px-3 py-2 sm:py-2.5 shadow-sm min-w-0">
          <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase truncate">
            Overall Ordered Qty
          </p>
          <p className="text-base sm:text-xl font-extrabold text-[#059669] tabular-nums truncate">
            {totals.overall}{' '}
            {totals.free > 0 && (
              <span className="text-[10px] sm:text-[11px] font-bold text-amber-600">
                (+{totals.free} Free)
              </span>
            )}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-md px-3 py-2 sm:py-2.5 shadow-sm min-w-0">
          <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase truncate">
            Total Order Value
          </p>
          <p className="text-base sm:text-xl font-extrabold text-[#2563EB] tabular-nums truncate">
            {formatCurrency(totals.amount)}
          </p>
        </div>
      </div>

      {/* Report Table Section */}
      <div className="bg-white border border-[#E2E8F0] shadow-sm rounded-md overflow-hidden flex flex-col flex-1 min-h-[380px] lg:min-h-0">
        <div className="bg-[#F8FAFC] border-b border-[#E2E8F0] px-3 py-2 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 shrink-0">
          <div className="flex items-center gap-2 text-black font-bold min-w-0">
            <ClipboardList size={16} className="text-[#1E3A8A] shrink-0" />
            <h2 className="font-bold text-[12px] sm:text-[13px] tracking-wide text-black truncate">
              ORDER STOCK REPORT ({dateRangeLabel})
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              disabled={filteredItems.length === 0}
              onClick={handleExportExcel}
              className="bg-[#10B981] hover:bg-[#059669] disabled:opacity-50 text-white px-3 py-1.5 rounded flex items-center justify-center gap-1.5 text-[12px] font-bold whitespace-nowrap transition-colors"
            >
              <Download size={14} className="shrink-0" /> <span>Export Excel</span>
            </button>
            <button
              type="button"
              disabled={filteredItems.length === 0}
              onClick={handleExportPdf}
              className="bg-[#EF4444] hover:bg-[#DC2626] disabled:opacity-50 text-white px-3 py-1.5 rounded flex items-center justify-center gap-1.5 text-[12px] font-bold whitespace-nowrap transition-colors"
            >
              <Download size={14} className="shrink-0" /> <span>Export PDF</span>
            </button>
          </div>
        </div>

        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="flex-1 overflow-auto overflow-x-auto">
            {/* Desktop Table */}
            <table className="hidden md:table w-full text-left text-[12px] whitespace-nowrap">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#0F172A] text-white font-bold">
                  <th className="px-3 py-3 border-r border-[#1E293B] w-12 text-center">S.No</th>
                  <th className="px-3 py-3 border-r border-[#1E293B]">Item Code</th>
                  <th className="px-3 py-3 border-r border-[#1E293B]">Product Name</th>
                  <th className="px-3 py-3 border-r border-[#1E293B] text-center">Unit</th>
                  <th className="px-3 py-3 border-r border-[#1E293B] text-center">Orders</th>
                  <th className="px-3 py-3 border-r border-[#1E293B] text-right">Order Qty</th>
                  <th className="px-3 py-3 border-r border-[#1E293B] text-right">Free Qty</th>
                  <th className="px-3 py-3 border-r border-[#1E293B] text-right bg-[#1E3A8A]">
                    Overall Qty
                  </th>
                  <th className="px-3 py-3 border-r border-[#1E293B] text-right">Curr. Stock</th>
                  <th className="px-3 py-3 text-right">Order Value</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <TableLoader columns={10} />
                ) : filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="text-center p-8 text-slate-500 font-bold">
                      No ordered products found for {dateRangeLabel}.
                    </td>
                  </tr>
                ) : (
                  paginatedItems.map((item, index) => (
                    <tr
                      key={item.productId}
                      className={`border-b border-[#E2E8F0] ${
                        index % 2 === 0 ? 'bg-white' : 'bg-[#F8FAFC]'
                      } hover:bg-[#EFF6FF]`}
                    >
                      <td className="px-3 py-2.5 border-r border-[#E2E8F0] text-center text-black font-bold">
                        {(currentPage - 1) * entriesPerPage + index + 1}
                      </td>
                      <td className="px-3 py-2.5 border-r border-[#E2E8F0] text-slate-600 font-bold">
                        {item.productCode || '-'}
                      </td>
                      <td className="px-3 py-2.5 border-r border-[#E2E8F0] font-bold text-black">
                        {item.productName}
                      </td>
                      <td className="px-3 py-2.5 border-r border-[#E2E8F0] text-center text-slate-700 font-bold">
                        {item.unit}
                      </td>
                      <td className="px-3 py-2.5 border-r border-[#E2E8F0] text-center">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-[#1E3A8A] border border-indigo-200">
                          {item.orderCount}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 border-r border-[#E2E8F0] text-right font-bold text-black">
                        {item.totalQuantity}
                      </td>
                      <td className="px-3 py-2.5 border-r border-[#E2E8F0] text-right font-bold text-amber-600">
                        {item.totalFreeQuantity > 0 ? item.totalFreeQuantity : '-'}
                      </td>
                      <td className="px-3 py-2.5 border-r border-[#E2E8F0] text-right font-extrabold text-[#059669] bg-emerald-50/50">
                        {item.totalOverallQty}
                      </td>
                      <td className="px-3 py-2.5 border-r border-[#E2E8F0] text-right font-bold">
                        <span
                          className={
                            item.currentStock <= 0
                              ? 'text-red-600'
                              : item.currentStock <= 5
                                ? 'text-amber-600'
                                : 'text-slate-700'
                          }
                        >
                          {item.currentStock}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-[#2563EB]">
                        {formatCurrency(item.totalAmount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {!isLoading && filteredItems.length > 0 && (
                <tfoot>
                  <tr className="bg-[#F1F5F9] border-t-2 border-[#CBD5E1] font-extrabold text-[12px] text-[#0F172A]">
                    <td colSpan={4} className="px-3 py-2.5 border-r border-[#CBD5E1] text-right">
                      TOTAL ({filteredItems.length} Products):
                    </td>
                    <td className="px-3 py-2.5 border-r border-[#CBD5E1] text-center">
                      {reportData.summary?.totalOrders ?? 0} Orders
                    </td>
                    <td className="px-3 py-2.5 border-r border-[#CBD5E1] text-right">
                      {totals.qty}
                    </td>
                    <td className="px-3 py-2.5 border-r border-[#CBD5E1] text-right text-amber-700">
                      {totals.free}
                    </td>
                    <td className="px-3 py-2.5 border-r border-[#CBD5E1] text-right text-[#059669]">
                      {totals.overall}
                    </td>
                    <td className="px-3 py-2.5 border-r border-[#CBD5E1]"></td>
                    <td className="px-3 py-2.5 text-right text-[#1E3A8A]">
                      {formatCurrency(totals.amount)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>

            {/* Mobile & Tablet Cards */}
            <div className="md:hidden">
              {isLoading ? (
                <div className="p-6 text-center text-black font-bold">Loading Order Stock...</div>
              ) : filteredItems.length === 0 ? (
                <div className="p-8 text-center text-slate-500 flex flex-col items-center gap-2">
                  <Package size={32} className="text-slate-300" />
                  <p className="font-bold text-xs">
                    No ordered products found for {dateRangeLabel}.
                  </p>
                </div>
              ) : (
                paginatedItems.map((item, index) => (
                  <div
                    key={item.productId}
                    className={`border-b border-[#E2E8F0] p-3 ${
                      index % 2 === 0 ? 'bg-white' : 'bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2 mb-1.5">
                      <div className="min-w-0">
                        <span className="text-[11px] text-slate-500 font-bold">
                          #{(currentPage - 1) * entriesPerPage + index + 1} ·{' '}
                          {item.productCode || 'NO-CODE'} · {item.unit}
                        </span>
                        <p className="font-bold text-[13px] text-black leading-snug">
                          {item.productName}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-extrabold text-[13px] text-[#2563EB] block">
                          {formatCurrency(item.totalAmount)}
                        </span>
                        <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-[#1E3A8A] border border-indigo-200 mt-0.5">
                          {item.orderCount} {item.orderCount === 1 ? 'Order' : 'Orders'}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5 mt-1.5">
                      <div className="bg-[#F1F5F9] rounded px-1.5 py-1 text-center">
                        <p className="text-[9px] text-slate-500 uppercase font-bold">Qty</p>
                        <p className="text-[11px] font-bold text-black">{item.totalQuantity}</p>
                      </div>
                      <div className="bg-[#F1F5F9] rounded px-1.5 py-1 text-center">
                        <p className="text-[9px] text-slate-500 uppercase font-bold">Free</p>
                        <p className="text-[11px] font-bold text-amber-600">
                          {item.totalFreeQuantity}
                        </p>
                      </div>
                      <div className="bg-emerald-50 border border-emerald-200 rounded px-1.5 py-1 text-center">
                        <p className="text-[9px] text-emerald-700 uppercase font-bold">Overall</p>
                        <p className="text-[12px] font-extrabold text-emerald-700">
                          {item.totalOverallQty}
                        </p>
                      </div>
                      <div className="bg-[#F1F5F9] rounded px-1.5 py-1 text-center">
                        <p className="text-[9px] text-slate-500 uppercase font-bold">Stock</p>
                        <p
                          className={`text-[11px] font-bold ${
                            item.currentStock <= 0 ? 'text-red-600' : 'text-slate-800'
                          }`}
                        >
                          {item.currentStock}
                        </p>
                      </div>
                    </div>
                  </div>
                ))
              )}

              {!isLoading && filteredItems.length > 0 && (
                <div className="bg-[#F1F5F9] border-t-2 border-[#CBD5E1] px-3 py-2.5 flex items-center justify-between gap-2 text-xs font-extrabold text-[#0F172A]">
                  <span>
                    TOTAL ({filteredItems.length} Products • {totals.overall} Overall Qty)
                  </span>
                  <span className="text-[#1E3A8A] tabular-nums shrink-0">
                    {formatCurrency(totals.amount)}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {!isLoading && (
          <PaginationControls
            currentPage={currentPage}
            totalPages={totalPages}
            totalEntries={filteredItems.length}
            entriesPerPage={entriesPerPage}
            onPageChange={setCurrentPage}
          />
        )}
      </div>
    </div>
  );
};

export default OrderStockReport;

